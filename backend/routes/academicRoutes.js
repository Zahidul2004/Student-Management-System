const express = require('express');
const router = express.Router();
const { pool, DEFAULT_ASSESSMENT_CONFIG } = require('../config/db');
const authenticateToken = require('../middleware/authMiddleware');
const { requireRoles, resolveStudentIdForUser } = authenticateToken;
const { logAcademicAudit } = require('../services/auditLogger');
const { calculateStudentAcademicSummary } = require('../config/gradeCalculator');

router.use(authenticateToken);

function parseAssessmentConfig(raw) {
  const fallback = JSON.parse(DEFAULT_ASSESSMENT_CONFIG);
  if (!raw) return fallback;
  if (typeof raw === 'object') return { ...fallback, ...raw };
  try {
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

// ==========================================
// 1. SEMESTERS MANAGEMENT
// ==========================================

// GET /api/academics/semesters
router.get('/semesters', async (req, res) => {
  try {
    const [semesters] = await pool.query(
      `SELECT s.*, 
        COUNT(DISTINCT c.id) as course_count,
        COUNT(DISTINCT e.student_id) as enrolled_student_count
       FROM semesters s
       LEFT JOIN courses c ON c.semester_id = s.id
       LEFT JOIN student_course_enrollments e ON e.semester_id = s.id
       GROUP BY s.id
       ORDER BY s.start_date DESC, s.id DESC`
    );
    res.json({ success: true, data: semesters });
  } catch (error) {
    console.error('Fetch semesters error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch semesters', error: error.message });
  }
});

// POST /api/academics/semesters (Admin only)
router.post('/semesters', requireRoles('admin'), async (req, res) => {
  try {
    const { name, academic_year, academic_session, start_date, end_date, status = 'Ongoing', description = '' } = req.body;
    if (!name || !academic_year) {
      return res.status(400).json({ success: false, message: 'Semester name and academic year are required.' });
    }

    // Prevent duplicate semester in same academic year
    const [dupe] = await pool.query(
      'SELECT id FROM semesters WHERE LOWER(name) = LOWER(?) AND academic_year = ?',
      [name.trim(), academic_year.trim()]
    );
    if (dupe.length > 0) {
      return res.status(409).json({
        success: false,
        message: `"${name.trim()}" already exists for Academic Year ${academic_year.trim()}.`
      });
    }

    const sessionVal = (academic_session || academic_year).trim();
    const [result] = await pool.query(
      `INSERT INTO semesters (name, academic_year, academic_session, start_date, end_date, status, description)
       VALUES (?, ?, ?, ?, ?, ?, ?)`,
      [name.trim(), academic_year.trim(), sessionVal, start_date || null, end_date || null, status, description || null]
    );

    const [created] = await pool.query('SELECT * FROM semesters WHERE id = ?', [result.insertId]);
    await logAcademicAudit({
      entity_type: 'semester',
      entity_id: result.insertId,
      semester_id: result.insertId,
      action: 'CREATE',
      new_value: created[0],
      user: req.user
    });

    res.status(201).json({ success: true, message: 'Semester created successfully!', data: created[0] });
  } catch (error) {
    console.error('Create semester error:', error);
    res.status(500).json({ success: false, message: 'Failed to create semester', error: error.message });
  }
});

// PUT /api/academics/semesters/:id (Admin only)
router.put('/semesters/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { name, academic_year, academic_session, start_date, end_date, status, description } = req.body;

    const [existingRows] = await pool.query('SELECT * FROM semesters WHERE id = ?', [id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Semester not found.' });
    }
    const oldSem = existingRows[0];

    const nextName = name ? name.trim() : oldSem.name;
    const nextYear = academic_year ? academic_year.trim() : oldSem.academic_year;

    const [dupe] = await pool.query(
      'SELECT id FROM semesters WHERE LOWER(name) = LOWER(?) AND academic_year = ? AND id != ?',
      [nextName, nextYear, id]
    );
    if (dupe.length > 0) {
      return res.status(409).json({
        success: false,
        message: `"${nextName}" already exists for Academic Year ${nextYear}.`
      });
    }

    await pool.query(
      `UPDATE semesters
       SET name = ?,
           academic_year = ?,
           academic_session = ?,
           start_date = ?,
           end_date = ?,
           status = ?,
           description = ?
       WHERE id = ?`,
      [
        nextName,
        nextYear,
        academic_session ? academic_session.trim() : nextYear,
        start_date !== undefined ? (start_date || null) : oldSem.start_date,
        end_date !== undefined ? (end_date || null) : oldSem.end_date,
        status || oldSem.status,
        description !== undefined ? description : oldSem.description,
        id
      ]
    );

    const [updated] = await pool.query('SELECT * FROM semesters WHERE id = ?', [id]);
    await logAcademicAudit({
      entity_type: 'semester',
      entity_id: Number(id),
      semester_id: Number(id),
      action: 'UPDATE',
      old_value: oldSem,
      new_value: updated[0],
      user: req.user
    });

    res.json({ success: true, message: 'Semester updated successfully!', data: updated[0] });
  } catch (error) {
    console.error('Update semester error:', error);
    res.status(500).json({ success: false, message: 'Failed to update semester', error: error.message });
  }
});

// DELETE /api/academics/semesters/:id (Admin only)
router.delete('/semesters/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const [existingRows] = await pool.query('SELECT * FROM semesters WHERE id = ?', [id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Semester not found.' });
    }

    await pool.query('DELETE FROM semesters WHERE id = ?', [id]);
    await logAcademicAudit({
      entity_type: 'semester',
      entity_id: Number(id),
      action: 'DELETE',
      old_value: existingRows[0],
      user: req.user
    });

    res.json({ success: true, message: 'Semester deleted successfully!' });
  } catch (error) {
    console.error('Delete semester error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete semester', error: error.message });
  }
});

// ==========================================
// 2. ACADEMIC BATCHES & SESSIONS
// ==========================================

router.get('/batches', async (req, res) => {
  try {
    const [batches] = await pool.query(
      `SELECT b.*, COUNT(DISTINCT s.id) as student_count
       FROM academic_batches b
       LEFT JOIN students s ON s.batch = b.batch_name AND s.department = b.department
       GROUP BY b.id
       ORDER BY b.academic_session DESC, b.batch_name DESC`
    );
    res.json({ success: true, data: batches });
  } catch (error) {
    console.error('Fetch batches error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch academic batches', error: error.message });
  }
});

router.post('/batches', requireRoles('admin'), async (req, res) => {
  try {
    const { batch_name, academic_session, department, program, status = 'Active' } = req.body;
    if (!batch_name || !academic_session || !department || !program) {
      return res.status(400).json({ success: false, message: 'Batch name, academic session, department, and program are required.' });
    }

    const [dupe] = await pool.query(
      'SELECT id FROM academic_batches WHERE LOWER(batch_name) = LOWER(?) AND academic_session = ? AND department = ?',
      [batch_name.trim(), academic_session.trim(), department.trim()]
    );
    if (dupe.length > 0) {
      return res.status(409).json({ success: false, message: 'This batch already exists for the selected session and department.' });
    }

    const [result] = await pool.query(
      `INSERT INTO academic_batches (batch_name, academic_session, department, program, status)
       VALUES (?, ?, ?, ?, ?)`,
      [batch_name.trim(), academic_session.trim(), department.trim(), program.trim(), status]
    );
    const [created] = await pool.query('SELECT * FROM academic_batches WHERE id = ?', [result.insertId]);
    res.status(201).json({ success: true, message: 'Academic batch created successfully!', data: created[0] });
  } catch (error) {
    console.error('Create batch error:', error);
    res.status(500).json({ success: false, message: 'Failed to create batch', error: error.message });
  }
});

router.put('/batches/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { batch_name, academic_session, department, program, status } = req.body;
    await pool.query(
      `UPDATE academic_batches
       SET batch_name = COALESCE(?, batch_name),
           academic_session = COALESCE(?, academic_session),
           department = COALESCE(?, department),
           program = COALESCE(?, program),
           status = COALESCE(?, status)
       WHERE id = ?`,
      [batch_name, academic_session, department, program, status, id]
    );
    const [updated] = await pool.query('SELECT * FROM academic_batches WHERE id = ?', [id]);
    res.json({ success: true, message: 'Academic batch updated!', data: updated[0] });
  } catch (error) {
    console.error('Update batch error:', error);
    res.status(500).json({ success: false, message: 'Failed to update batch', error: error.message });
  }
});

router.delete('/batches/:id', requireRoles('admin'), async (req, res) => {
  try {
    await pool.query('DELETE FROM academic_batches WHERE id = ?', [req.params.id]);
    res.json({ success: true, message: 'Academic batch deleted!' });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete batch', error: error.message });
  }
});

// ==========================================
// 3. COURSES / SUBJECTS MANAGEMENT
// ==========================================

// GET /api/academics/courses
router.get('/courses', async (req, res) => {
  try {
    const { semester_id, department, course_type, instructor_id, search, assignedOnly } = req.query;
    let query = `
      SELECT c.*, s.name as semester_name,
        COALESCE(NULLIF(c.academic_year, ''), s.academic_year, c.session_name) as academic_year,
        s.academic_session,
        u.name as assigned_instructor_name, u.email as assigned_instructor_email,
        COUNT(DISTINCT e.student_id) as enrolled_count
      FROM courses c
      LEFT JOIN semesters s ON c.semester_id = s.id
      LEFT JOIN users u ON c.instructor_id = u.id
      LEFT JOIN student_course_enrollments e ON e.course_id = c.id
      WHERE 1=1
    `;
    const params = [];

    if (semester_id) {
      query += ' AND c.semester_id = ?';
      params.push(semester_id);
    }
    if (department) {
      query += ' AND c.department = ?';
      params.push(department);
    }
    if (course_type) {
      query += ' AND c.course_type = ?';
      params.push(course_type);
    }
    if (instructor_id) {
      query += ' AND c.instructor_id = ?';
      params.push(instructor_id);
    }
    if (assignedOnly === 'true' && req.user.role === 'teacher') {
      query += ' AND c.instructor_id = ?';
      params.push(req.user.id);
    }
    if (search) {
      query += ' AND (c.course_code LIKE ? OR c.course_name LIKE ? OR c.instructor_name LIKE ?)';
      params.push(`%${search}%`, `%${search}%`, `%${search}%`);
    }

    query += ' GROUP BY c.id ORDER BY c.course_code ASC';

    const [courses] = await pool.query(query, params);
    const formatted = courses.map((c) => ({
      ...c,
      instructor_name: c.assigned_instructor_name || c.instructor_name || 'Unassigned',
      assessment_config: parseAssessmentConfig(c.assessment_config)
    }));
    res.json({ success: true, data: formatted });
  } catch (error) {
    console.error('Fetch courses error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch courses', error: error.message });
  }
});

// POST /api/academics/courses (Admin only)
router.post('/courses', requireRoles('admin'), async (req, res) => {
  try {
    const {
      course_code,
      course_name,
      department,
      credits = 3.0,
      academic_year = null,
      course_type = 'Core',
      semester_id,
      instructor_id = null,
      instructor_name = null,
      session_name = null,
      batch_name = null,
      assessment_config = null
    } = req.body;

    if (!course_code || !course_name || !department) {
      return res.status(400).json({ success: false, message: 'Course Code, Course Title, and Department are required.' });
    }

    const normalizedCode = course_code.trim().toUpperCase();
    const semId = semester_id ? Number(semester_id) : null;

    // Prevent duplicate course assignments in the same semester
    if (semId) {
      const [existing] = await pool.query(
        'SELECT id FROM courses WHERE course_code = ? AND semester_id = ?',
        [normalizedCode, semId]
      );
      if (existing.length > 0) {
        return res.status(409).json({
          success: false,
          message: `Duplicate prevented: Course "${normalizedCode}" is already assigned to this semester.`
        });
      }
    } else {
      const [existing] = await pool.query(
        'SELECT id FROM courses WHERE course_code = ? AND semester_id IS NULL',
        [normalizedCode]
      );
      if (existing.length > 0) {
        return res.status(409).json({ success: false, message: `Course "${normalizedCode}" already exists.` });
      }
    }

    let resolvedInstructorName = instructor_name;
    if (instructor_id) {
      const [inst] = await pool.query('SELECT name FROM users WHERE id = ?', [instructor_id]);
      if (inst.length > 0) resolvedInstructorName = inst[0].name;
    }

    const configObj = parseAssessmentConfig(assessment_config);
    const totalWeight = Object.values(configObj).reduce((s, v) => s + (Number(v) || 0), 0);
    if (totalWeight <= 0) {
      return res.status(400).json({ success: false, message: 'Assessment weight total must be greater than 0.' });
    }

    let resolvedAcademicYear = academic_year || session_name || null;
    if (!resolvedAcademicYear && semId) {
      const [semRows] = await pool.query('SELECT academic_year FROM semesters WHERE id = ?', [semId]);
      if (semRows.length > 0) resolvedAcademicYear = semRows[0].academic_year;
    }

    const [result] = await pool.query(
      `INSERT INTO courses 
       (course_code, course_name, department, credits, academic_year, course_type, semester_id, instructor_id, instructor_name, session_name, batch_name, assessment_config)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        normalizedCode,
        course_name.trim(),
        department.trim(),
        Number(credits) || 3.0,
        resolvedAcademicYear || '2025-2026',
        course_type,
        semId,
        instructor_id ? Number(instructor_id) : null,
        resolvedInstructorName || null,
        session_name || resolvedAcademicYear || null,
        batch_name || null,
        JSON.stringify(configObj)
      ]
    );

    const [created] = await pool.query('SELECT * FROM courses WHERE id = ?', [result.insertId]);
    await logAcademicAudit({
      entity_type: 'course',
      entity_id: result.insertId,
      course_id: result.insertId,
      semester_id: semId,
      action: 'CREATE',
      new_value: created[0],
      user: req.user
    });

    res.status(201).json({
      success: true,
      message: 'Course created successfully!',
      data: { ...created[0], assessment_config: configObj }
    });
  } catch (error) {
    console.error('Create course error:', error);
    res.status(500).json({ success: false, message: 'Failed to create course', error: error.message });
  }
});

// PUT /api/academics/courses/:id (Admin only)
router.put('/courses/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      course_code,
      course_name,
      department,
      credits,
      academic_year,
      course_type,
      semester_id,
      instructor_id,
      instructor_name,
      session_name,
      batch_name,
      assessment_config
    } = req.body;

    const [existingRows] = await pool.query('SELECT * FROM courses WHERE id = ?', [id]);
    if (existingRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }
    const oldCourse = existingRows[0];

    const nextCode = course_code ? course_code.trim().toUpperCase() : oldCourse.course_code;
    const nextSemId = semester_id !== undefined ? (semester_id ? Number(semester_id) : null) : oldCourse.semester_id;

    if (nextSemId) {
      const [dupe] = await pool.query(
        'SELECT id FROM courses WHERE course_code = ? AND semester_id = ? AND id != ?',
        [nextCode, nextSemId, id]
      );
      if (dupe.length > 0) {
        return res.status(409).json({
          success: false,
          message: `Duplicate prevented: "${nextCode}" is already assigned to this semester.`
        });
      }
    }

    let resolvedInstructorId = instructor_id !== undefined ? (instructor_id ? Number(instructor_id) : null) : oldCourse.instructor_id;
    let resolvedInstructorName = instructor_name !== undefined ? instructor_name : oldCourse.instructor_name;
    if (instructor_id !== undefined && instructor_id) {
      const [inst] = await pool.query('SELECT name FROM users WHERE id = ?', [instructor_id]);
      if (inst.length > 0) resolvedInstructorName = inst[0].name;
    } else if (instructor_id === '' || instructor_id === null) {
      resolvedInstructorName = instructor_name || null;
    }

    const nextConfig = assessment_config !== undefined ? parseAssessmentConfig(assessment_config) : parseAssessmentConfig(oldCourse.assessment_config);

    await pool.query(
      `UPDATE courses
       SET course_code = ?,
           course_name = ?,
           department = ?,
           credits = ?,
           academic_year = ?,
           course_type = ?,
           semester_id = ?,
           instructor_id = ?,
           instructor_name = ?,
           session_name = ?,
           batch_name = ?,
           assessment_config = ?
       WHERE id = ?`,
      [
        nextCode,
        course_name ? course_name.trim() : oldCourse.course_name,
        department ? department.trim() : oldCourse.department,
        credits !== undefined ? Number(credits) : oldCourse.credits,
        academic_year !== undefined ? (academic_year || oldCourse.academic_year) : oldCourse.academic_year,
        course_type || oldCourse.course_type,
        nextSemId,
        resolvedInstructorId,
        resolvedInstructorName,
        session_name !== undefined ? (session_name || null) : (academic_year || oldCourse.session_name),
        batch_name !== undefined ? (batch_name || null) : oldCourse.batch_name,
        JSON.stringify(nextConfig),
        id
      ]
    );

    const [updated] = await pool.query('SELECT * FROM courses WHERE id = ?', [id]);
    await logAcademicAudit({
      entity_type: 'course',
      entity_id: Number(id),
      course_id: Number(id),
      semester_id: nextSemId,
      action: 'UPDATE',
      old_value: oldCourse,
      new_value: updated[0],
      user: req.user
    });

    res.json({
      success: true,
      message: 'Course updated successfully!',
      data: { ...updated[0], assessment_config: nextConfig }
    });
  } catch (error) {
    console.error('Update course error:', error);
    res.status(500).json({ success: false, message: 'Failed to update course', error: error.message });
  }
});

// DELETE /api/academics/courses/:id (Admin only)
router.delete('/courses/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const [existing] = await pool.query('SELECT * FROM courses WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }
    await pool.query('DELETE FROM courses WHERE id = ?', [id]);
    await logAcademicAudit({
      entity_type: 'course',
      entity_id: Number(id),
      action: 'DELETE',
      old_value: existing[0],
      user: req.user
    });
    res.json({ success: true, message: 'Course deleted successfully!' });
  } catch (error) {
    console.error('Delete course error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete course', error: error.message });
  }
});

// ==========================================
// 4. STUDENT COURSE ENROLLMENTS & MAPPING
// ==========================================

// GET /api/academics/enrollments
router.get('/enrollments', async (req, res) => {
  try {
    const { course_id, student_id, semester_id } = req.query;

    let filterStudentId = student_id;
    if (req.user.role === 'student') {
      const ownId = await resolveStudentIdForUser(req.user);
      if (!ownId) return res.json({ success: true, data: [] });
      if (student_id && Number(student_id) !== Number(ownId)) {
        return res.status(403).json({ success: false, message: 'Access denied. You can only view your own enrollments.' });
      }
      filterStudentId = ownId;
    }

    let query = `
      SELECT e.*, 
        s.student_id as student_code, s.first_name, s.last_name, s.department as student_dept, s.batch as student_batch,
        c.course_code, c.course_name, c.credits, c.course_type,
        sem.name as semester_name, sem.academic_year
      FROM student_course_enrollments e
      JOIN students s ON e.student_id = s.id
      JOIN courses c ON e.course_id = c.id
      JOIN semesters sem ON e.semester_id = sem.id
      WHERE 1=1
    `;
    const params = [];

    if (course_id) {
      query += ' AND e.course_id = ?';
      params.push(course_id);
    }
    if (filterStudentId) {
      query += ' AND e.student_id = ?';
      params.push(filterStudentId);
    }
    if (semester_id) {
      query += ' AND e.semester_id = ?';
      params.push(semester_id);
    }

    query += ' ORDER BY s.student_id ASC';

    const [enrollments] = await pool.query(query, params);
    res.json({ success: true, data: enrollments });
  } catch (error) {
    console.error('Fetch enrollments error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch enrollments', error: error.message });
  }
});

// POST /api/academics/enrollments/batch (Admin or assigned Teacher)
router.post('/enrollments/batch', requireRoles('admin', 'teacher'), async (req, res) => {
  try {
    const { course_id, semester_id, student_ids, attempt_type = 'Regular' } = req.body;
    if (!course_id || !semester_id || !Array.isArray(student_ids) || student_ids.length === 0) {
      return res.status(400).json({ success: false, message: 'course_id, semester_id, and an array of student_ids are required.' });
    }

    // Teacher check: only assigned instructor
    if (req.user.role === 'teacher') {
      const [cRows] = await pool.query('SELECT instructor_id FROM courses WHERE id = ?', [course_id]);
      if (!cRows.length || Number(cRows[0].instructor_id) !== Number(req.user.id)) {
        return res.status(403).json({ success: false, message: 'Access denied. You are not the assigned instructor for this course.' });
      }
    }

    let enrolledCount = 0;
    for (const sid of student_ids) {
      const [result] = await pool.query(
        `INSERT INTO student_course_enrollments (student_id, course_id, semester_id, status, attempt_type)
         VALUES (?, ?, ?, 'Enrolled', ?)
         ON DUPLICATE KEY UPDATE status = 'Enrolled', attempt_type = VALUES(attempt_type)`,
        [sid, course_id, semester_id, attempt_type]
      );
      if (result.affectedRows > 0) enrolledCount++;
    }

    await logAcademicAudit({
      entity_type: 'enrollment',
      course_id: Number(course_id),
      semester_id: Number(semester_id),
      action: 'BATCH_ENROLL',
      new_value: { student_ids, attempt_type },
      user: req.user
    });

    res.json({
      success: true,
      message: `Mapped ${enrolledCount} student enrollment(s) successfully!`
    });
  } catch (error) {
    console.error('Batch enroll error:', error);
    res.status(500).json({ success: false, message: 'Failed to enroll students', error: error.message });
  }
});

// PUT /api/academics/enrollments/:id (Update attempt_type / grade_status / status)
router.put('/enrollments/:id', requireRoles('admin', 'teacher'), async (req, res) => {
  try {
    const { id } = req.params;
    const { status, attempt_type, grade_status } = req.body;

    const [rows] = await pool.query('SELECT * FROM student_course_enrollments WHERE id = ?', [id]);
    if (rows.length === 0) {
      return res.status(404).json({ success: false, message: 'Enrollment not found.' });
    }
    const oldEnr = rows[0];

    await pool.query(
      `UPDATE student_course_enrollments
       SET status = COALESCE(?, status),
           attempt_type = COALESCE(?, attempt_type),
           grade_status = COALESCE(?, grade_status)
       WHERE id = ?`,
      [status || null, attempt_type || null, grade_status || null, id]
    );

    // Sync attempt_type & incomplete flag to exam_marks if exists
    if (attempt_type || grade_status) {
      await pool.query(
        `UPDATE exam_marks
         SET attempt_type = COALESCE(?, attempt_type),
             is_incomplete = ?
         WHERE student_id = ? AND course_id = ? AND semester_id = ?`,
        [
          attempt_type || oldEnr.attempt_type,
          (grade_status || oldEnr.grade_status) === 'Incomplete',
          oldEnr.student_id,
          oldEnr.course_id,
          oldEnr.semester_id
        ]
      );
    }

    await calculateStudentAcademicSummary(oldEnr.student_id);

    const [updated] = await pool.query('SELECT * FROM student_course_enrollments WHERE id = ?', [id]);
    res.json({ success: true, message: 'Enrollment updated!', data: updated[0] });
  } catch (error) {
    console.error('Update enrollment error:', error);
    res.status(500).json({ success: false, message: 'Failed to update enrollment', error: error.message });
  }
});

// DELETE /api/academics/enrollments/:id (Admin only)
router.delete('/enrollments/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const [existing] = await pool.query('SELECT * FROM student_course_enrollments WHERE id = ?', [id]);
    await pool.query('DELETE FROM student_course_enrollments WHERE id = ?', [id]);
    if (existing[0]) {
      await calculateStudentAcademicSummary(existing[0].student_id);
    }
    res.json({ success: true, message: 'Student removed from course enrollment.' });
  } catch (error) {
    console.error('Delete enrollment error:', error);
    res.status(500).json({ success: false, message: 'Failed to delete enrollment', error: error.message });
  }
});

module.exports = router;
