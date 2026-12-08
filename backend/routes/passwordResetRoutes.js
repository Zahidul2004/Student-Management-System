const express = require('express');
const bcrypt = require('bcryptjs');
const { randomInt } = require('crypto');
const rateLimit = require('express-rate-limit');
const { pool } = require('../config/db');
const emailService = require('../services/emailService');

const router = express.Router();
const resetMessage = 'If an account exists for that email, a reset code will be sent.';

const requestLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many reset requests. Try again later.' }
});

const verifyLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many reset attempts. Try again later.' }
});

router.post('/forgot-password', requestLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  if (!email || email.length > 150 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({ success: false, message: 'Enter a valid email address.' });
  }
  if (!emailService.isEmailConfigured()) {
    return res.status(503).json({ success: false, message: 'Password reset email is not configured. Contact the system administrator.' });
  }

  try {
    const [users] = await pool.query(
      'SELECT id, email FROM users WHERE LOWER(email) = ? LIMIT 1',
      [email]
    );
    if (users.length === 0) {
      return res.json({ success: true, message: resetMessage });
    }

    const user = users[0];
    const [recentRequests] = await pool.query(
      `SELECT COUNT(*) AS request_count
       FROM password_reset_requests
       WHERE user_id = ? AND created_at >= DATE_SUB(NOW(), INTERVAL 15 MINUTE)`,
      [user.id]
    );
    if (Number(recentRequests[0].request_count) >= 3) {
      return res.json({ success: true, message: resetMessage });
    }

    await pool.query(
      'UPDATE password_reset_requests SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
      [user.id]
    );
    const code = String(randomInt(100000, 1000000));
    const codeHash = await bcrypt.hash(code, 10);
    const requestIp = typeof req.ip === 'string' ? req.ip.slice(0, 45) : null;
    const [insert] = await pool.query(
      `INSERT INTO password_reset_requests (user_id, code_hash, expires_at, request_ip)
       VALUES (?, ?, DATE_ADD(NOW(), INTERVAL 10 MINUTE), ?)`,
      [user.id, codeHash, requestIp]
    );

    try {
      await emailService.sendPasswordResetCode(user.email, code);
    } catch (error) {
      await pool.query('UPDATE password_reset_requests SET used_at = NOW() WHERE id = ?', [insert.insertId]);
      console.error('Password reset email delivery failed:', error.message);
      return res.status(503).json({ success: false, message: 'Password reset email could not be sent. Try again later.' });
    }

    return res.json({ success: true, message: resetMessage });
  } catch (error) {
    console.error('Password reset request failed:', error.message);
    return res.status(500).json({ success: false, message: 'Password reset request could not be processed.' });
  }
});

router.post('/reset-password', verifyLimiter, async (req, res) => {
  const email = typeof req.body?.email === 'string' ? req.body.email.trim().toLowerCase() : '';
  const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
  const newPassword = req.body?.newPassword;
  if (!email || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || !/^\d{6}$/.test(code)) {
    return res.status(400).json({ success: false, message: 'Email or reset code is invalid or expired.' });
  }
  if (typeof newPassword !== 'string' || Array.from(newPassword).length < 16 || Buffer.byteLength(newPassword, 'utf8') > 72) {
    return res.status(400).json({ success: false, message: 'New password must be at least 16 characters and no more than 72 bytes.' });
  }

  let connection;
  try {
    connection = await pool.getConnection();
    await connection.beginTransaction();
    const [users] = await connection.query(
      'SELECT id FROM users WHERE LOWER(email) = ? LIMIT 1',
      [email]
    );
    if (users.length === 0) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Email or reset code is invalid or expired.' });
    }

    const userId = users[0].id;
    const [requests] = await connection.query(
      `SELECT id, code_hash, attempts
       FROM password_reset_requests
       WHERE user_id = ? AND used_at IS NULL AND expires_at > NOW()
       ORDER BY id DESC LIMIT 1 FOR UPDATE`,
      [userId]
    );
    if (requests.length === 0) {
      await connection.rollback();
      return res.status(400).json({ success: false, message: 'Email or reset code is invalid or expired.' });
    }

    const resetRequest = requests[0];
    if (resetRequest.attempts >= 5) {
      await connection.query('UPDATE password_reset_requests SET used_at = NOW() WHERE id = ?', [resetRequest.id]);
      await connection.commit();
      return res.status(400).json({ success: false, message: 'Email or reset code is invalid or expired.' });
    }

    if (!(await bcrypt.compare(code, resetRequest.code_hash))) {
      await connection.query(
        `UPDATE password_reset_requests
         SET attempts = attempts + 1,
             used_at = CASE WHEN attempts + 1 >= 5 THEN NOW() ELSE used_at END
         WHERE id = ?`,
        [resetRequest.id]
      );
      await connection.commit();
      return res.status(400).json({ success: false, message: 'Email or reset code is invalid or expired.' });
    }

    const passwordHash = await bcrypt.hash(newPassword, 12);
    await connection.query(
      'UPDATE users SET password = ?, token_version = token_version + 1 WHERE id = ?',
      [passwordHash, userId]
    );
    await connection.query(
      'UPDATE password_reset_requests SET used_at = NOW() WHERE user_id = ? AND used_at IS NULL',
      [userId]
    );
    await connection.commit();
    return res.json({ success: true, message: 'Password reset successfully. Sign in with your new password.' });
  } catch (error) {
    if (connection) await connection.rollback();
    console.error('Password reset failed:', error.message);
    return res.status(500).json({ success: false, message: 'Password could not be reset.' });
  } finally {
    if (connection) connection.release();
  }
});

module.exports = router;
