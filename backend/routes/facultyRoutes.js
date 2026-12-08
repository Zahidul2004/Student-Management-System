const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const authenticateToken = require('../middleware/authMiddleware');
const { requireRoles } = authenticateToken;

router.use(authenticateToken);

// GET /api/faculty - List faculty members (optionally filter by department & search)
router.get('/', async (req, res) => {
  try {
    const { department = '', search = '' } = req.query;
    let sql = 'SELECT * FROM faculty_members WHERE 1=1';
    const params = [];

    if (department.trim()) {
      sql += ' AND department = ?';
      params.push(department.trim());
    }
    if (search.trim()) {
      sql += ' AND (name LIKE ? OR designation LIKE ? OR department LIKE ? OR email LIKE ? OR specialization LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s, s);
    }

    sql += ' ORDER BY department ASC, name ASC';
    const [rows] = await pool.query(sql, params);

    return res.json({ success: true, data: rows });
  } catch (error) {
    console.error('Fetch faculty error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch faculty members.', error: error.message });
  }
});

// POST /api/faculty - Add faculty member (Admin only)
router.post('/', requireRoles('admin'), async (req, res) => {
  try {
    const {
      name,
      designation,
      department,
      email,
      phone = '',
      office_room = '',
      qualification = '',
      specialization = '',
      bio = ''
    } = req.body;

    if (!name || !designation || !department || !email) {
      return res.status(400).json({
        success: false,
        message: 'Name, designation, department, and email are required.'
      });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [dupe] = await pool.query('SELECT id FROM faculty_members WHERE LOWER(email) = ?', [normalizedEmail]);
    if (dupe.length > 0) {
      return res.status(409).json({ success: false, message: 'A faculty member with this email already exists.' });
    }

    const [result] = await pool.query(
      `INSERT INTO faculty_members (name, designation, department, email, phone, office_room, qualification, specialization, bio)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        name.trim(),
        designation.trim(),
        department.trim(),
        normalizedEmail,
        phone ? phone.trim() : null,
        office_room ? office_room.trim() : null,
        qualification ? qualification.trim() : null,
        specialization ? specialization.trim() : null,
        bio ? bio.trim() : null
      ]
    );

    const [created] = await pool.query('SELECT * FROM faculty_members WHERE id = ?', [result.insertId]);
    return res.status(201).json({ success: true, message: 'Faculty member added successfully!', data: created[0] });
  } catch (error) {
    console.error('Create faculty error:', error);
    return res.status(500).json({ success: false, message: 'Failed to add faculty member.', error: error.message });
  }
});

// PUT /api/faculty/:id - Update faculty member (Admin only)
router.put('/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      name,
      designation,
      department,
      email,
      phone,
      office_room,
      qualification,
      specialization,
      bio
    } = req.body;

    const [existing] = await pool.query('SELECT * FROM faculty_members WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Faculty member not found.' });
    }

    if (email) {
      const [dupe] = await pool.query('SELECT id FROM faculty_members WHERE LOWER(email) = ? AND id != ?', [
        email.trim().toLowerCase(),
        id
      ]);
      if (dupe.length > 0) {
        return res.status(409).json({ success: false, message: 'Email is already assigned to another faculty member.' });
      }
    }

    await pool.query(
      `UPDATE faculty_members
       SET name = COALESCE(?, name),
           designation = COALESCE(?, designation),
           department = COALESCE(?, department),
           email = COALESCE(?, email),
           phone = COALESCE(?, phone),
           office_room = COALESCE(?, office_room),
           qualification = COALESCE(?, qualification),
           specialization = COALESCE(?, specialization),
           bio = COALESCE(?, bio)
       WHERE id = ?`,
      [
        name ? name.trim() : null,
        designation ? designation.trim() : null,
        department ? department.trim() : null,
        email ? email.trim().toLowerCase() : null,
        phone !== undefined ? (phone ? phone.trim() : '') : null,
        office_room !== undefined ? (office_room ? office_room.trim() : '') : null,
        qualification !== undefined ? (qualification ? qualification.trim() : '') : null,
        specialization !== undefined ? (specialization ? specialization.trim() : '') : null,
        bio !== undefined ? (bio ? bio.trim() : '') : null,
        id
      ]
    );

    const [updated] = await pool.query('SELECT * FROM faculty_members WHERE id = ?', [id]);
    return res.json({ success: true, message: 'Faculty member updated successfully!', data: updated[0] });
  } catch (error) {
    console.error('Update faculty error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update faculty member.', error: error.message });
  }
});

// DELETE /api/faculty/:id - Remove faculty member (Admin only)
router.delete('/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query('DELETE FROM faculty_members WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Faculty member not found.' });
    }
    return res.json({ success: true, message: 'Faculty member removed.' });
  } catch (error) {
    console.error('Delete faculty error:', error);
    return res.status(500).json({ success: false, message: 'Failed to remove faculty member.', error: error.message });
  }
});

module.exports = router;
