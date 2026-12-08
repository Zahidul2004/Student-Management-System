const express = require('express');
const router = express.Router();
const { pool } = require('../config/db');
const authenticateToken = require('../middleware/authMiddleware');
const { requireRoles } = authenticateToken;

router.use(authenticateToken);

function computeCreditFees(row) {
  const totalCredits = Number(row.total_credits) || 0;
  const perCreditFee = Number(row.per_credit_fee) || 0;
  const durationMonths = Math.max(1, Number(row.duration_months) || 48);
  const totalCreditFee = Number((totalCredits * perCreditFee).toFixed(2));
  const monthlyCreditInstallment = Number((totalCreditFee / durationMonths).toFixed(2));
  return {
    ...row,
    total_credits: totalCredits,
    per_credit_fee: perCreditFee,
    duration_months: durationMonths,
    admission_fee: Number(row.admission_fee) || 0,
    registration_fee: Number(row.registration_fee) || 0,
    campus_activities_monthly: Number(row.campus_activities_monthly) || 0,
    total_credit_fee: totalCreditFee,
    monthly_credit_installment: monthlyCreditInstallment
  };
}

function parseJsonSafe(raw) {
  if (!raw) return {};
  if (typeof raw === 'object') return raw;
  try {
    return JSON.parse(raw);
  } catch {
    return {};
  }
}

// GET /api/fees - Retrieve programme fee structure + instructions + policy
router.get('/', async (req, res) => {
  try {
    const [rows] = await pool.query('SELECT * FROM programme_fees ORDER BY id ASC');
    const programmes = rows.map(computeCreditFees);

    const [guidelineRows] = await pool.query('SELECT * FROM fee_guidelines');
    const guidelines = {};
    for (const g of guidelineRows) {
      guidelines[g.section_key] = {
        title: g.title,
        content: parseJsonSafe(g.content_json)
      };
    }

    return res.json({
      success: true,
      data: {
        programmes,
        instructions: guidelines.payment_instructions || null,
        policy: guidelines.payment_policy || null
      }
    });
  } catch (error) {
    console.error('Fetch fees error:', error);
    return res.status(500).json({ success: false, message: 'Failed to load fee structure.', error: error.message });
  }
});

// POST /api/fees/programmes - Add new programme fee entry (Admin only)
router.post('/programmes', requireRoles('admin'), async (req, res) => {
  try {
    const {
      programme_name,
      department,
      total_credits,
      per_credit_fee,
      duration_months = 48,
      admission_fee,
      registration_fee,
      campus_activities_monthly
    } = req.body;

    if (!programme_name || !department || total_credits === undefined || per_credit_fee === undefined) {
      return res.status(400).json({
        success: false,
        message: 'Programme name, department, total credits, and per-credit fee are required.'
      });
    }

    const totalCr = Number(total_credits);
    const perCr = Number(per_credit_fee);
    const months = Number(duration_months);
    const admFee = Number(admission_fee ?? 0);
    const regFee = Number(registration_fee ?? 0);
    const actFee = Number(campus_activities_monthly ?? 0);

    if ([totalCr, perCr, months, admFee, regFee, actFee].some((v) => isNaN(v) || v < 0) || totalCr <= 0 || months <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Numeric fee values must be valid non-negative numbers, with credits and duration > 0.'
      });
    }

    const [result] = await pool.query(
      `INSERT INTO programme_fees
       (programme_name, department, total_credits, per_credit_fee, duration_months, admission_fee, registration_fee, campus_activities_monthly)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?)`,
      [programme_name.trim(), department.trim(), totalCr, perCr, months, admFee, regFee, actFee]
    );

    const [created] = await pool.query('SELECT * FROM programme_fees WHERE id = ?', [result.insertId]);
    return res.status(201).json({
      success: true,
      message: 'Programme fee structure added!',
      data: computeCreditFees(created[0])
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'A fee structure for this programme already exists.' });
    }
    console.error('Create programme fee error:', error);
    return res.status(500).json({ success: false, message: 'Failed to create programme fee.', error: error.message });
  }
});

// PUT /api/fees/programmes/:id - Update programme fee entry (Admin only)
router.put('/programmes/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const {
      programme_name,
      department,
      total_credits,
      per_credit_fee,
      duration_months,
      admission_fee,
      registration_fee,
      campus_activities_monthly
    } = req.body;

    const [existing] = await pool.query('SELECT * FROM programme_fees WHERE id = ?', [id]);
    if (existing.length === 0) {
      return res.status(404).json({ success: false, message: 'Programme fee record not found.' });
    }

    const cur = existing[0];
    const totalCr = total_credits !== undefined ? Number(total_credits) : Number(cur.total_credits);
    const perCr = per_credit_fee !== undefined ? Number(per_credit_fee) : Number(cur.per_credit_fee);
    const months = duration_months !== undefined ? Number(duration_months) : Number(cur.duration_months);
    const admFee = admission_fee !== undefined ? Number(admission_fee) : Number(cur.admission_fee);
    const regFee = registration_fee !== undefined ? Number(registration_fee) : Number(cur.registration_fee);
    const actFee = campus_activities_monthly !== undefined ? Number(campus_activities_monthly) : Number(cur.campus_activities_monthly);

    if ([totalCr, perCr, months, admFee, regFee, actFee].some((v) => isNaN(v) || v < 0) || totalCr <= 0 || months <= 0) {
      return res.status(400).json({
        success: false,
        message: 'Numeric fee values must be valid non-negative numbers, with credits and duration > 0.'
      });
    }

    await pool.query(
      `UPDATE programme_fees
       SET programme_name = ?,
           department = ?,
           total_credits = ?,
           per_credit_fee = ?,
           duration_months = ?,
           admission_fee = ?,
           registration_fee = ?,
           campus_activities_monthly = ?
       WHERE id = ?`,
      [
        programme_name ? programme_name.trim() : cur.programme_name,
        department ? department.trim() : cur.department,
        totalCr,
        perCr,
        months,
        admFee,
        regFee,
        actFee,
        id
      ]
    );

    const [updated] = await pool.query('SELECT * FROM programme_fees WHERE id = ?', [id]);
    return res.json({
      success: true,
      message: 'Programme fee updated!',
      data: computeCreditFees(updated[0])
    });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Another programme already uses this name.' });
    }
    console.error('Update programme fee error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update programme fee.', error: error.message });
  }
});

// DELETE /api/fees/programmes/:id - Delete programme fee entry (Admin only)
router.delete('/programmes/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const [result] = await pool.query('DELETE FROM programme_fees WHERE id = ?', [id]);
    if (result.affectedRows === 0) {
      return res.status(404).json({ success: false, message: 'Programme fee record not found.' });
    }
    return res.json({ success: true, message: 'Programme fee entry removed.' });
  } catch (error) {
    console.error('Delete programme fee error:', error);
    return res.status(500).json({ success: false, message: 'Failed to remove programme fee.', error: error.message });
  }
});

// PUT /api/fees/guidelines/:sectionKey - Update payment instructions or policy (Admin only)
router.put('/guidelines/:sectionKey', requireRoles('admin'), async (req, res) => {
  try {
    const { sectionKey } = req.params;
    if (!['payment_instructions', 'payment_policy'].includes(sectionKey)) {
      return res.status(400).json({ success: false, message: 'Invalid guideline section key.' });
    }
    const { title, content } = req.body;
    if (!content || typeof content !== 'object') {
      return res.status(400).json({ success: false, message: 'Valid content object is required.' });
    }

    await pool.query(
      `INSERT INTO fee_guidelines (section_key, title, content_json)
       VALUES (?, ?, ?)
       ON DUPLICATE KEY UPDATE title = VALUES(title), content_json = VALUES(content_json)`,
      [sectionKey, title || (sectionKey === 'payment_instructions' ? 'Payment Instructions' : 'Payment Policy'), JSON.stringify(content)]
    );

    return res.json({ success: true, message: 'Payment guidelines updated successfully!' });
  } catch (error) {
    console.error('Update guidelines error:', error);
    return res.status(500).json({ success: false, message: 'Failed to update payment guidelines.', error: error.message });
  }
});

module.exports = router;
