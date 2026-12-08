const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const authenticateToken = require('../middleware/authMiddleware');
const { requireRoles, resolveStudentIdForUser } = authenticateToken;

// Protect all student routes
router.use(authenticateToken);

// 1. GET /api/students - Get all students (RBAC: students only see their own record)
router.get('/', async (req, res) => {
  try {
    const { search = '', department = '', year = '', section = '', status = '', batch = '', sortBy = 'id', order = 'DESC' } = req.query;

    // Student role restriction: only allow seeing own record
    if (req.user.role === 'student') {
      const ownStudentId = await resolveStudentIdForUser(req.user);
      if (!ownStudentId) {
        return res.json({ success: true, count: 0, data: [] });
      }
      let ownQuery = 'SELECT * FROM students WHERE id = ?';
      const ownParams = [ownStudentId];
      if (search.trim()) {
        ownQuery += ' AND (first_name LIKE ? OR last_name LIKE ? OR name LIKE ? OR student_id LIKE ? OR department LIKE ? OR section LIKE ? OR year_of_study LIKE ?)';
        const s = `%${search.trim()}%`;
        ownParams.push(s, s, s, s, s, s, s);
      }
      if (department.trim()) {
        ownQuery += ' AND department = ?';
        ownParams.push(department.trim());
      }
      if (year.trim()) {
        ownQuery += ' AND year_of_study = ?';
        ownParams.push(year.trim());
      }
      const [ownRows] = await pool.query(ownQuery, ownParams);
      return res.json({ success: true, count: ownRows.length, data: ownRows });
    }

    let query = 'SELECT * FROM students WHERE 1=1';
    const params = [];

    if (search.trim()) {
      query += ' AND (first_name LIKE ? OR last_name LIKE ? OR name LIKE ? OR student_id LIKE ? OR department LIKE ? OR section LIKE ? OR year_of_study LIKE ? OR email LIKE ? OR course LIKE ? OR batch LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s, s, s, s, s, s, s);
    }

    if (department.trim()) {
      query += ' AND department = ?';
      params.push(department.trim());
    }

    if (year.trim()) {
      query += ' AND year_of_study = ?';
      params.push(year.trim());
    }

    if (section.trim()) {
      query += ' AND section = ?';
      params.push(section.trim());
    }

    if (status.trim()) {
      query += ' AND status = ?';
      params.push(status.trim());
    }

    if (batch.trim()) {
      query += ' AND batch = ?';
      params.push(batch.trim());
    }

    const validSortCols = ['id', 'student_id', 'first_name', 'last_name', 'department', 'section', 'batch', 'cgpa', 'year_of_study', 'created_at'];
    const sortColumn = validSortCols.includes(sortBy) ? sortBy : 'id';
    const sortOrder = order.toUpperCase() === 'ASC' ? 'ASC' : 'DESC';

    query += ` ORDER BY ${sortColumn} ${sortOrder}`;

    const [students] = await pool.query(query, params);

    return res.json({
      success: true,
      count: students.length,
      data: students
    });
  } catch (error) {
    console.error('Fetch students error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch students.', error: error.message });
  }
});

// 1b. POST /api/students/verify-search - Secure student verification & self-lookup
// Requires Name, Student ID, Department, and Year. Strictly prevents accessing other students' records.
router.post('/verify-search', async (req, res) => {
  try {
    const { name = '', student_id = '', department = '', year_of_study = '' } = req.body;

    if (!name.trim() || !student_id.trim() || !department.trim() || !year_of_study.trim()) {
      return res.status(400).json({
        success: false,
        message: 'All four verification fields are required: Name, Student ID, Department, and Year.'
      });
    }

    const normName = name.trim().replace(/\s+/g, ' ').toLowerCase();
    const normId = student_id.trim().toLowerCase();
    const normDept = department.trim().toLowerCase();
    const normYear = year_of_study.trim().toLowerCase();

    let sql = `
      SELECT * FROM students
      WHERE (
        LOWER(TRIM(CONCAT(first_name, ' ', last_name))) = ?
        OR LOWER(TRIM(name)) = ?
      )
      AND LOWER(TRIM(student_id)) = ?
      AND LOWER(TRIM(department)) = ?
      AND LOWER(TRIM(year_of_study)) = ?
    `;
    const params = [normName, normName, normId, normDept, normYear];

    if (req.user.role === 'student') {
      const ownId = await resolveStudentIdForUser(req.user);
      if (ownId) {
        sql += ' AND id = ?';
        params.push(ownId);
      }
      const [matches] = await pool.query(sql, params);
      if (matches.length === 0) {
        return res.status(ownId ? 403 : 404).json({
          success: false,
          message: ownId
            ? 'Access denied. Entered details do not match your verified student record.'
            : 'No matching student record found. Please verify your Name, Student ID, Department, and Year.'
        });
      }

      const matched = matches[0];
      if (!ownId) {
        // Ensure this student record isn't already owned by another user account
        const [otherOwners] = await pool.query(
          'SELECT id FROM users WHERE linked_student_id = ? AND id != ? LIMIT 1',
          [matched.id, req.user.id]
        );
        if (otherOwners.length > 0) {
          return res.status(403).json({
            success: false,
            message: 'Access denied. This student record is already linked to another user account.'
          });
        }
        await pool.query('UPDATE users SET linked_student_id = ? WHERE id = ?', [matched.id, req.user.id]);
      }

      return res.json({
        success: true,
        message: 'Student identity verified.',
        data: matched
      });
    }

    // Admin / Teacher lookup
    const [matches] = await pool.query(sql, params);
    if (matches.length === 0) {
      return res.status(404).json({
        success: false,
        message: 'No student record matched all four search criteria.'
      });
    }

    return res.json({
      success: true,
      message: 'Matching student record found.',
      data: matches[0]
    });
  } catch (error) {
    console.error('Verify search error:', error);
    return res.status(500).json({ success: false, message: 'Verification search failed.', error: error.message });
  }
});

// 2. GET /api/students/stats/overview - Overview statistics for Dashboard
router.get('/stats/overview', async (req, res) => {
  try {
    if (req.user.role === 'student') {
      const ownId = await resolveStudentIdForUser(req.user);
      const [own] = ownId ? await pool.query('SELECT * FROM students WHERE id = ?', [ownId]) : [[]];
      return res.json({
        success: true,
        data: {
          totalStudents: own.length,
          activeStudents: own.filter((s) => s.status === 'Active').length,
          departmentCounts: own.length ? [{ department: own[0].department, count: 1 }] : [],
          statusCounts: own.length ? [{ status: own[0].status, count: 1 }] : []
        }
      });
    }

    const [totalRes] = await pool.query('SELECT COUNT(*) as total FROM students');
    const [activeRes] = await pool.query("SELECT COUNT(*) as active FROM students WHERE status = 'Active'");
    const [deptRes] = await pool.query('SELECT department, COUNT(*) as count FROM students GROUP BY department');
    const [statusRes] = await pool.query('SELECT status, COUNT(*) as count FROM students GROUP BY status');

    return res.json({
      success: true,
      data: {
        totalStudents: Number(totalRes[0]?.total || 0),
        activeStudents: Number(activeRes[0]?.active || 0),
        departmentCounts: deptRes,
        statusCounts: statusRes
      }
    });
  } catch (error) {
    console.error('Stats error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch dashboard stats.', error: error.message });
  }
});

// 3. GET /api/students/:id - View single student details (RBAC enforced)
router.get('/:id', async (req, res) => {
  try {
    const { id } = req.params;

    if (req.user.role === 'student') {
      const ownId = await resolveStudentIdForUser(req.user);
      if (!ownId || Number(ownId) !== Number(id)) {
        return res.status(403).json({ success: false, message: 'Access denied. You can only view your own record.' });
      }
    }

    const [students] = await pool.query('SELECT * FROM students WHERE id = ?', [id]);
    if (students.length === 0) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    return res.json({ success: true, data: students[0] });
  } catch (error) {
    console.error('Fetch student details error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch student details.', error: error.message });
  }
});

// 4. POST /api/students - Add new student (Admin only)
router.post('/', requireRoles('admin'), async (req, res) => {
  try {
    const {
      student_id,
      first_name,
      last_name,
      email,
      phone,
      department,
      section = 'A',
      course,
      program,
      batch = 'Batch-2026',
      year_of_study,
      cgpa,
      address,
      enrollment_date,
      status = 'Active'
    } = req.body;

    if (!student_id || !first_name || !last_name || !email || !department || !String(section).trim() || !course || !year_of_study) {
      return res.status(400).json({
        success: false,
        message: 'Please fill in all required fields (Student ID, First Name, Last Name, Email, Department, Section, Program, Year).'
      });
    }

    const [duplicates] = await pool.query(
      'SELECT id, student_id, email FROM students WHERE student_id = ? OR email = ?',
      [student_id.trim(), email.trim()]
    );

    if (duplicates.length > 0) {
      const match = duplicates[0];
      if (match.student_id === student_id.trim()) {
        return res.status(409).json({ success: false, message: 'A student with this Student ID already exists.' });
      }
      if (match.email === email.trim()) {
        return res.status(409).json({ success: false, message: 'A student with this Email already exists.' });
      }
    }

    const fullName = `${first_name.trim()} ${last_name.trim()}`.trim();
    const resolvedProgram = (program || course).trim();

    const insertSql = `
      INSERT INTO students 
      (student_id, first_name, last_name, name, email, phone, department, section, course, program, batch, year_of_study, cgpa, address, enrollment_date, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
    `;

    const parsedCgpa = cgpa !== undefined && cgpa !== '' ? parseFloat(cgpa) : 0.00;
    const parsedDate = enrollment_date || new Date().toISOString().slice(0, 10);

    const [result] = await pool.query(insertSql, [
      student_id.trim(),
      first_name.trim(),
      last_name.trim(),
      fullName,
      email.trim(),
      phone ? phone.trim() : null,
      department.trim(),
      String(section).trim(),
      course.trim(),
      resolvedProgram,
      (batch || 'Batch-2026').trim(),
      year_of_study.trim(),
      parsedCgpa,
      address ? address.trim() : null,
      parsedDate,
      status
    ]);

    const [createdStudent] = await pool.query('SELECT * FROM students WHERE id = ?', [result.insertId]);

    return res.status(201).json({
      success: true,
      message: 'Student record added successfully!',
      data: createdStudent[0]
    });
  } catch (error) {
    console.error('Add student error:', error);
    return res.status(500).json({ success: false, message: 'Failed to add student record.', error: error.message });
  }
});

// 5. PUT /api/students/:id - Edit / Update student (Admin only)
router.put('/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      student_id,
      first_name,
      last_name,
      email,
      phone,
      department,
      section,
      course,
      program,
      batch,
      year_of_study,
      cgpa,
      address,
      enrollment_date,
      status
    } = req.body;

    const [existing] = await pool.query('SELECT id FROM students WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Student record not found.' });
    }

    if (student_id || email) {
      const [dupes] = await pool.query(
        'SELECT id, student_id, email FROM students WHERE (student_id = ? OR email = ?) AND id != ?',
        [student_id || '', email || '', id]
      );
      if (dupes.length > 0) {
        return res.status(409).json({ success: false, message: 'Student ID or Email is already taken by another record.' });
      }
    }

    const fullName = (first_name || last_name) ? `${(first_name || '').trim()} ${(last_name || '').trim()}`.trim() : null;

    const updateSql = `
      UPDATE students 
      SET 
        student_id = COALESCE(?, student_id),
        first_name = COALESCE(?, first_name),
        last_name = COALESCE(?, last_name),
        name = COALESCE(?, name),
        email = COALESCE(?, email),
        phone = COALESCE(?, phone),
        department = COALESCE(?, department),
        section = COALESCE(?, section),
        course = COALESCE(?, course),
        program = COALESCE(?, program),
        batch = COALESCE(?, batch),
        year_of_study = COALESCE(?, year_of_study),
        cgpa = COALESCE(?, cgpa),
        address = COALESCE(?, address),
        enrollment_date = COALESCE(?, enrollment_date),
        status = COALESCE(?, status)
      WHERE id = ?
    `;

    const parsedCgpa = cgpa !== undefined && cgpa !== '' ? parseFloat(cgpa) : undefined;

    await pool.query(updateSql, [
      student_id ? student_id.trim() : null,
      first_name ? first_name.trim() : null,
      last_name ? last_name.trim() : null,
      fullName,
      email ? email.trim() : null,
      phone !== undefined ? (phone ? phone.trim() : '') : null,
      department ? department.trim() : null,
      section !== undefined && String(section).trim() ? String(section).trim() : null,
      course ? course.trim() : null,
      program ? program.trim() : (course ? course.trim() : null),
      batch ? batch.trim() : null,
      year_of_study ? year_of_study.trim() : null,
      parsedCgpa,
      address !== undefined ? (address ? address.trim() : '') : null,
      enrollment_date || null,
      status || null,
      id
    ]);

    const [updated] = await pool.query('SELECT * FROM students WHERE id = ?', [id]);

    return res.json({
      success: true,
      message: 'Student record updated successfully!',
      data: updated[0]
    });
  } catch (error) {
    console.error('Update student error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update student record.', error: error.message });
  }
});

// 6. DELETE /api/students/:id - Delete student (Admin only)
router.delete('/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query('DELETE FROM students WHERE id = ?', [id]);

    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Student not found or already deleted.' });
    }

    return res.json({
      success: true,
      message: 'Student record deleted successfully!'
    });
  } catch (error) {
    console.error('Delete student error:', error);
    return res.status(500).json({ success: false, message: 'Failed to delete student record.', error: error.message });
  }
});

module.exports = router;
