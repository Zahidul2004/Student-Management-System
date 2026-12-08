const { pool } = require('../config/db');

/**
 * Records an audit entry for academic/exam changes.
 */
async function logAcademicAudit({
  entity_type,
  entity_id = null,
  student_id = null,
  course_id = null,
  semester_id = null,
  action,
  old_value = null,
  new_value = null,
  user = null
}) {
  try {
    await pool.query(
      `INSERT INTO academic_audit_logs
       (entity_type, entity_id, student_id, course_id, semester_id, action, old_value, new_value, performed_by_id, performed_by_name, performed_by_role)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`,
      [
        entity_type,
        entity_id,
        student_id,
        course_id,
        semester_id,
        action,
        old_value !== null ? (typeof old_value === 'string' ? old_value : JSON.stringify(old_value)) : null,
        new_value !== null ? (typeof new_value === 'string' ? new_value : JSON.stringify(new_value)) : null,
        user?.id || null,
        user?.name || 'System',
        user?.role || 'system'
      ]
    );
  } catch (err) {
    console.error('Audit log error:', err.message);
  }
}

module.exports = { logAcademicAudit };
