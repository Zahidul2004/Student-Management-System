const express = require('express');
const router = express.Router();
const bcrypt = require('bcryptjs');
const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');
const authenticateToken = require('../middleware/authMiddleware');
const passwordResetRoutes = require('./passwordResetRoutes');
const { requireRoles, resolveStudentIdForUser } = authenticateToken;

function getJwtSecret() {
  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error('JWT_SECRET must be configured with at least 32 characters.');
  }
  return secret;
}

// POST /api/auth/register
router.post('/register', async (req, res) => {
  try {
    const { name, email, password } = req.body;

    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'All fields (name, email, password) are required.' });
    }

    if (password.length < 6) {
      return res.status(400).json({ success: false, message: 'Password must be at least 6 characters long.' });
    }

    const normalizedEmail = email.trim().toLowerCase();
    const [existing] = await pool.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (existing.length > 0) {
      return res.status(409).json({ success: false, message: 'An account with this email already exists.' });
    }

    // Check if there is a matching student record by email
    const [matchedStudents] = await pool.query('SELECT id FROM students WHERE LOWER(email) = ? LIMIT 1', [normalizedEmail]);
    const linkedStudentId = matchedStudents.length > 0 ? matchedStudents[0].id : null;

    const salt = await bcrypt.genSalt(10);
    const hashedPassword = await bcrypt.hash(password, salt);

    const [result] = await pool.query(
      'INSERT INTO users (name, email, password, role, linked_student_id) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), normalizedEmail, hashedPassword, 'student', linkedStudentId]
    );

    const secret = getJwtSecret();
    const token = jwt.sign(
      {
        id: result.insertId,
        email: normalizedEmail,
        name: name.trim(),
        role: 'student',
        linked_student_id: linkedStudentId,
        token_version: 0
      },
      secret,
      { expiresIn: '7d' }
    );

    return res.status(201).json({
      success: true,
      message: 'Account registered successfully!',
      token,
      user: {
        id: result.insertId,
        name: name.trim(),
        email: normalizedEmail,
        role: 'student',
        linked_student_id: linkedStudentId
      }
    });
  } catch (error) {
    console.error('Registration error:', error);
    return res.status(500).json({ success: false, message: 'Server error during registration.', error: error.message });
  }
});

// POST /api/auth/login
router.post('/login', async (req, res) => {
  try {
    const { email, password } = req.body;

    if (!email || !password) {
      return res.status(400).json({ success: false, message: 'Email and password are required.' });
    }

    const [users] = await pool.query('SELECT * FROM users WHERE email = ?', [email.trim().toLowerCase()]);
    if (users.length === 0) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const user = users[0];
    const isMatch = await bcrypt.compare(password, user.password);
    if (!isMatch) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }

    const role = (user.role || 'student').toLowerCase();
    if (!['admin', 'teacher', 'student'].includes(role)) {
      return res.status(401).json({ success: false, message: 'Invalid email or password.' });
    }
    let linkedStudentId = user.linked_student_id || null;
    if (role === 'student' && !linkedStudentId) {
      linkedStudentId = await resolveStudentIdForUser(user);
    }

    const secret = getJwtSecret();
    const token = jwt.sign(
      {
        id: user.id,
        email: user.email,
        name: user.name,
        role,
        linked_student_id: linkedStudentId,
        token_version: Number(user.token_version || 0)
      },
      secret,
      { expiresIn: '7d' }
    );

    return res.json({
      success: true,
      message: 'Login successful!',
      token,
      user: {
        id: user.id,
        name: user.name,
        email: user.email,
        role,
        linked_student_id: linkedStudentId
      }
    });
  } catch (error) {
    console.error('Login error:', error);
    return res.status(500).json({ success: false, message: 'Server error during login.', error: error.message });
  }
});

// POST /api/auth/change-password - Authenticated user changes their own password
router.post('/change-password', authenticateToken, async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  if (typeof currentPassword !== 'string' || typeof newPassword !== 'string' || !currentPassword || !newPassword) {
    return res.status(400).json({ success: false, message: 'Current and new passwords are required.' });
  }
  if (Array.from(newPassword).length < 16 || Buffer.byteLength(newPassword, 'utf8') > 72) {
    return res.status(400).json({ success: false, message: 'New password must be at least 16 characters and no more than 72 bytes.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [users] = await connection.query('SELECT password FROM users WHERE id = ? FOR UPDATE', [req.user.id]);
    if (users.length === 0) {
      await connection.rollback();
      return res.status(401).json({ success: false, message: 'User account no longer exists.' });
    }
    if (!(await bcrypt.compare(currentPassword, users[0].password))) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Current password is incorrect.' });
    }
    if (await bcrypt.compare(newPassword, users[0].password)) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Choose a different new password.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    const [result] = await connection.query(
      'UPDATE users SET password = ?, token_version = token_version + 1 WHERE id = ?',
      [passwordHash, req.user.id]
    );
    if (result.affectedRows !== 1) {
      await connection.rollback();
      return res.status(500).json({ success: false, message: 'Password could not be changed.' });
    }
    await connection.commit();
    return res.json({ success: true, message: 'Password changed. Please sign in again.' });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('Password change failed:', error.message);
    return res.status(500).json({ success: false, message: 'Password could not be changed.' });
  } finally {
    if (connection) connection.release();
  }
});

router.use(passwordResetRoutes);

// GET /api/auth/me (Get logged in user info)
router.get('/me', authenticateToken, async (req, res) => {
  try {
    let linkedStudentId = req.user.linked_student_id;
    if (req.user.role === 'student' && !linkedStudentId) {
      linkedStudentId = await resolveStudentIdForUser(req.user);
    }
    return res.json({
      success: true,
      user: {
        ...req.user,
        linked_student_id: linkedStudentId
      }
    });
  } catch (err) {
    return res.status(500).json({ success: false, message: 'Failed to retrieve profile.' });
  }
});

// GET /api/auth/teachers - List teachers/instructors (Admin & Teacher)
router.get('/teachers', authenticateToken, requireRoles('admin', 'teacher'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      "SELECT id, name, email, role FROM users WHERE role IN ('teacher', 'admin') ORDER BY name ASC"
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch instructors.' });
  }
});

// GET /api/auth/users - List all users (Admin only)
router.get('/users', authenticateToken, requireRoles('admin'), async (req, res) => {
  try {
    const [rows] = await pool.query(
      `SELECT u.id, u.name, u.email, u.role, u.linked_student_id, u.created_at,
        s.student_id as linked_student_code
       FROM users u
       LEFT JOIN students s ON u.linked_student_id = s.id
       ORDER BY u.id DESC`
    );
    return res.json({ success: true, data: rows });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to fetch users.' });
  }
});

// POST /api/auth/users - Admin creates user with specific role
router.post('/users', authenticateToken, requireRoles('admin'), async (req, res) => {
  try {
    const { name, email, password, role = 'teacher', linked_student_id = null } = req.body;
    if (!name || !email || !password) {
      return res.status(400).json({ success: false, message: 'Name, email, and password are required.' });
    }
    const allowedRoles = ['admin', 'teacher', 'student'];
    if (!allowedRoles.includes(role.toLowerCase())) {
      return res.status(400).json({ success: false, message: 'Role must be admin, teacher, or student.' });
    }
    const normalizedEmail = email.trim().toLowerCase();
    const [dupe] = await pool.query('SELECT id FROM users WHERE email = ?', [normalizedEmail]);
    if (dupe.length > 0) {
      return res.status(409).json({ success: false, message: 'Email already exists.' });
    }
    const salt = await bcrypt.genSalt(10);
    const hashed = await bcrypt.hash(password, salt);
    const [result] = await pool.query(
      'INSERT INTO users (name, email, password, role, linked_student_id) VALUES (?, ?, ?, ?, ?)',
      [name.trim(), normalizedEmail, hashed, role.toLowerCase(), linked_student_id || null]
    );
    const [created] = await pool.query('SELECT id, name, email, role, linked_student_id FROM users WHERE id = ?', [result.insertId]);
    return res.status(201).json({ success: true, message: 'User created successfully!', data: created[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to create user.', error: error.message });
  }
});

// PUT /api/auth/users/:id/role - Admin updates user role or linked student
router.put('/users/:id/role', authenticateToken, requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { role, linked_student_id } = req.body;
    const allowedRoles = ['admin', 'teacher', 'student'];
    if (role && !allowedRoles.includes(role.toLowerCase())) {
      return res.status(400).json({ success: false, message: 'Invalid role.' });
    }

    await pool.query(
      'UPDATE users SET role = COALESCE(?, role), linked_student_id = ? WHERE id = ?',
      [role ? role.toLowerCase() : null, linked_student_id !== undefined ? (linked_student_id || null) : null, id]
    );
    const [updated] = await pool.query('SELECT id, name, email, role, linked_student_id FROM users WHERE id = ?', [id]);
    return res.json({ success: true, message: 'User role updated.', data: updated[0] });
  } catch (error) {
    return res.status(500).json({ success: false, message: 'Failed to update user role.', error: error.message });
  }
});

module.exports = router;
