const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const authenticateToken = require('../middleware/authMiddleware');
const { requireRoles } = authenticateToken;

router.use(authenticateToken);

function parseJsonSafe(raw) {
  if (!raw) return null;
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return null;
  }
}

// GET /api/contact - Fetch Connect Info details
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query("SELECT data_json FROM contact_info WHERE config_key = 'main' LIMIT 1");
    const data = rows.length > 0 ? parseJsonSafe(rows[0].data_json) : null;
    return res.json({ success: true, data });
  } catch (error) {
    console.error('Fetch contact info error:', error);
    return res.status(500).json({ success: false, message: 'Failed to fetch contact info.', error: error.message });
  }
});

// PUT /api/contact - Update Connect Info details (Admin only)
router.put('/', requireRoles('admin'), async (req, res) => {
  try {
    const payload = req.body;
    if (!payload || typeof payload !== 'object') {
      return res.status(400).json({ success: false, message: 'Invalid contact info payload.' });
    }

    await pool.query(
      `INSERT INTO contact_info (config_key, data_json)
       VALUES ('main', ?)
       ON DUPLICATE KEY UPDATE data_json = VALUES(data_json)`,
      [JSON.stringify(payload)]
    );

    return res.json({ success: true, message: 'Contact information updated!', data: payload });
  } catch (error) {
    console.error('Update contact info error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update contact info.', error: error.message });
  }
});

module.exports = router;
