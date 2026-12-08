const assert = require('assert');
const http = require('http');
const crypto = require('crypto');
const express = require('express');
const bcrypt = require('bcryptjs');
const { initializeDatabase, pool } = require('../config/db');
const emailService = require('../services/emailService');
const authRoutes = require('../routes/authRoutes');

function request(port, path, { method = 'GET', body, token } = {}) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {
      ...(payload ? {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(payload)
      } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
    const req = http.request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (chunk) => chunks.push(chunk));
      res.on('end', () => {
        try {
          resolve({ status: res.statusCode, body: JSON.parse(Buffer.concat(chunks).toString()) });
        } catch (error) {
          reject(error);
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function run() {
  let server;
  let userId;
  let sentCode;
  const originalIsConfigured = emailService.isEmailConfigured;
  const originalSendResetCode = emailService.sendPasswordResetCode;

  try {
    await initializeDatabase();
    const email = `password-test-${crypto.randomBytes(8).toString('hex')}@example.invalid`;
    const currentPassword = crypto.randomBytes(18).toString('base64url');
    const resetPassword = crypto.randomBytes(24).toString('base64url');
    const changedPassword = crypto.randomBytes(24).toString('base64url');
    const passwordHash = await bcrypt.hash(currentPassword, 10);
    const [insert] = await pool.query(
      'INSERT INTO users (name, email, password, role) VALUES (?, ?, ?, ?)',
      ['Password Flow Test Admin', email, passwordHash, 'admin']
    );
    userId = insert.insertId;

    emailService.isEmailConfigured = () => true;
    emailService.sendPasswordResetCode = async (recipient, code) => {
      assert.strictEqual(recipient, email);
      sentCode = code;
    };

    const app = express();
    app.use(express.json());
    app.use('/api/auth', authRoutes);
    await new Promise((resolve) => { server = app.listen(0, resolve); });
    const port = server.address().port;

    const resetRequest = await request(port, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email }
    });
    assert.strictEqual(resetRequest.status, 200);
    assert.ok(sentCode && /^\d{6}$/.test(sentCode));
    assert.ok(!JSON.stringify(resetRequest.body).includes(sentCode), 'Reset code must not appear in the API response.');
    const [storedReset] = await pool.query(
      'SELECT code_hash FROM password_reset_requests WHERE user_id = ? ORDER BY id DESC LIMIT 1',
      [userId]
    );
    assert.ok(storedReset.length > 0);
    assert.notStrictEqual(storedReset[0].code_hash, sentCode, 'Reset codes must not be stored in plain text.');

    const wrongCode = sentCode === '000000' ? '000001' : '000000';
    const rejectedCode = await request(port, '/api/auth/reset-password', {
      method: 'POST',
      body: { email, code: wrongCode, newPassword: resetPassword }
    });
    assert.strictEqual(rejectedCode.status, 400);

    const reset = await request(port, '/api/auth/reset-password', {
      method: 'POST',
      body: { email, code: sentCode, newPassword: resetPassword }
    });
    assert.strictEqual(reset.status, 200);

    const expiredRequest = await request(port, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email }
    });
    assert.strictEqual(expiredRequest.status, 200);
    const expiredCode = sentCode;
    await pool.query(
      'UPDATE password_reset_requests SET expires_at = DATE_SUB(NOW(), INTERVAL 1 MINUTE) WHERE user_id = ? AND used_at IS NULL',
      [userId]
    );
    const expiredCodeResult = await request(port, '/api/auth/reset-password', {
      method: 'POST',
      body: { email, code: expiredCode, newPassword: resetPassword }
    });
    assert.strictEqual(expiredCodeResult.status, 400, 'Expired reset codes must be rejected.');

    const limitedRequest = await request(port, '/api/auth/forgot-password', {
      method: 'POST',
      body: { email }
    });
    assert.strictEqual(limitedRequest.status, 200);
    const finalCode = sentCode;
    const invalidCode = finalCode === '111111' ? '222222' : '111111';
    for (let attempt = 0; attempt < 5; attempt += 1) {
      const invalidAttempt = await request(port, '/api/auth/reset-password', {
        method: 'POST',
        body: { email, code: invalidCode, newPassword: resetPassword }
      });
      assert.strictEqual(invalidAttempt.status, 400);
    }
    const overAttemptedCode = await request(port, '/api/auth/reset-password', {
      method: 'POST',
      body: { email, code: finalCode, newPassword: resetPassword }
    });
    assert.strictEqual(overAttemptedCode.status, 400, 'Reset codes must be invalidated after five failed attempts.');

    const oldLogin = await request(port, '/api/auth/login', {
      method: 'POST',
      body: { email, password: currentPassword }
    });
    assert.strictEqual(oldLogin.status, 401);

    const resetLogin = await request(port, '/api/auth/login', {
      method: 'POST',
      body: { email, password: resetPassword }
    });
    assert.strictEqual(resetLogin.status, 200);

    const staleResetSession = await request(port, '/api/auth/me', { token: resetLogin.body.token });
    const weakChange = await request(port, '/api/auth/change-password', {
      method: 'POST',
      token: resetLogin.body.token,
      body: { currentPassword: resetPassword, newPassword: 'short' }
    });
    assert.strictEqual(weakChange.status, 400);

    const wrongCurrent = await request(port, '/api/auth/change-password', {
      method: 'POST',
      token: resetLogin.body.token,
      body: { currentPassword, newPassword: changedPassword }
    });
    assert.strictEqual(wrongCurrent.status, 400);

    const changed = await request(port, '/api/auth/change-password', {
      method: 'POST',
      token: resetLogin.body.token,
      body: { currentPassword: resetPassword, newPassword: changedPassword }
    });
    assert.strictEqual(changed.status, 200);

    const staleChangeSession = await request(port, '/api/auth/me', { token: resetLogin.body.token });
    assert.strictEqual(staleChangeSession.status, 401, 'Password changes must invalidate existing sessions.');
    assert.notStrictEqual(staleResetSession.status, 401);

    const finalLogin = await request(port, '/api/auth/login', {
      method: 'POST',
      body: { email, password: changedPassword }
    });
    assert.strictEqual(finalLogin.status, 200);
    console.log('Forgot Password OTP and Change Password flows passed.');
  } finally {
    emailService.isEmailConfigured = originalIsConfigured;
    emailService.sendPasswordResetCode = originalSendResetCode;
    if (server) await new Promise((resolve) => server.close(resolve));
    if (userId) {
      await pool.query('DELETE FROM password_reset_requests WHERE user_id = ?', [userId]);
      await pool.query('DELETE FROM users WHERE id = ?', [userId]);
    }
    await pool.end();
  }
}

run().catch((error) => {
  console.error(error);
  process.exitCode = 1;
});
