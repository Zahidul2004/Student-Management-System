const jwt = require('jsonwebtoken');
const { pool } = require('../config/db');

function authenticateToken(req, res, next) {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) {
    return res.status(401).json({ success: false, message: 'Access denied. No authentication token provided.' });
  }

  const secret = process.env.JWT_SECRET;
  if (!secret || secret.length < 32) {
    return res.status(503).json({ success: false, message: 'Authentication is not configured.' });
  }

  jwt.verify(token, secret, async (err, decoded) => {
    if (err) {
      return res.status(403).json({ success: false, message: 'Invalid or expired token. Please log in again.' });
    }

    try {
      // Refresh user role and linked_student_id from DB so role changes/links take effect immediately
      const [rows] = await pool.query(
        'SELECT id, name, email, role, linked_student_id, token_version FROM users WHERE id = ?',
        [decoded.id]
      );
      if (rows.length === 0) {
        return res.status(401).json({ success: false, message: 'User account no longer exists.' });
      }
      const dbUser = rows[0];
      const role = (dbUser.role || 'student').toLowerCase();
      if (!['admin', 'teacher', 'student'].includes(role)) {
        return res.status(403).json({ success: false, message: 'This account is disabled.' });
      }
      if (Number(decoded.token_version || 0) !== Number(dbUser.token_version || 0)) {
        return res.status(401).json({ success: false, message: 'Session expired. Please sign in again.' });
      }
      req.user = {
        id: dbUser.id,
        name: dbUser.name,
        email: dbUser.email,
        role,
        linked_student_id: dbUser.linked_student_id || null
      };
      next();
    } catch (dbErr) {
      console.error('Authentication database lookup failed:', dbErr.message);
      return res.status(503).json({ success: false, message: 'Authentication is temporarily unavailable.' });
    }
  });
}

/**
 * Role-based authorization middleware
 */
function requireRoles(...allowedRoles) {
  const normalized = allowedRoles.map((r) => r.toLowerCase());
  return (req, res, next) => {
    const userRole = (req.user?.role || 'student').toLowerCase();
    if (!normalized.includes(userRole)) {
      return res.status(403).json({
        success: false,
        message: `Access denied. Requires one of roles: ${normalized.join(', ')}.`
      });
    }
    next();
  };
}

/**
 * Resolves the student row ID linked to a logged-in student user.
 * Matches linked_student_id first, then falls back to matching email.
 */
async function resolveStudentIdForUser(user) {
  if (!user) return null;
  if (user.linked_student_id) return Number(user.linked_student_id);
  if (!user.email) return null;

  const [rows] = await pool.query('SELECT id FROM students WHERE LOWER(email) = LOWER(?) LIMIT 1', [user.email]);
  if (rows.length > 0) {
    // Persist link for faster lookups
    await pool.query('UPDATE users SET linked_student_id = ? WHERE id = ?', [rows[0].id, user.id]);
    return Number(rows[0].id);
  }
  return null;
}

authenticateToken.requireRoles = requireRoles;
authenticateToken.resolveStudentIdForUser = resolveStudentIdForUser;

module.exports = authenticateToken;
