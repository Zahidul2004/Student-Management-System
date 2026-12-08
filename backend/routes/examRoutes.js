const express = require('express');
const router = express.Router();
const { pool, DEFAULT_ASSESSMENT_CONFIG } = require('../config/db');
const authenticateToken = require('../middleware/authMiddleware');
const { requireRoles, resolveStudentIdForUser } = authenticateToken;
const {
  DEFAULT_SCALE,
  calculateGradeWithScale,
  getGradingScaleFromDB,
  getAcademicPoliciesFromDB,
  calculateStudentAcademicSummary
} = require('../config/gradeCalculator');
const { logAcademicAudit } = require('../services/auditLogger');
const { generateAcademicPDFBuffer } = require('../services/pdfGenerator');

router.use(authenticateToken);

const ASSESSMENT_MAP = [
  { key: 'attendance', examType: 'Attendance', label: 'Attendance' },
  { key: 'class_test', examType: 'Class Test', label: 'Class Test' },
  { key: 'assignment', examType: 'Assignment', label: 'Assignment' },
  { key: 'midterm', examType: 'Midterm', label: 'Midterm Exam' },
  { key: 'final', examType: 'Final', label: 'Final Exam' },
  { key: 'practical_lab', examType: 'Practical/Lab', label: 'Practical/Lab' }
];

function parseCourseConfig(raw) {
  const fallback = JSON.parse(DEFAULT_ASSESSMENT_CONFIG);
  if (!raw) return fallback;
  if (typeof raw === 'object') return { ...fallback, ...raw };
  try {
    return { ...fallback, ...JSON.parse(raw) };
  } catch {
    return fallback;
  }
}

async function recalculateAllStudentsCGPA() {
  const [students] = await pool.query('SELECT DISTINCT student_id FROM student_course_enrollments');
  for (const row of students) {
    await calculateStudentAcademicSummary(row.student_id);
  }
}

// ==========================================
// 1. CONFIGURABLE GRADING SCALE (Admin CRUD)
// ==========================================

router.get('/grading-scale', async (req, res) => {
  try {
    const scale = await getGradingScaleFromDB();
    res.json({ success: true, data: scale });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to load grading scale', error: error.message });
  }
});

router.post('/grading-scale', requireRoles('admin'), async (req, res) => {
  try {
    const { grade_letter, min_percentage, max_percentage, grade_point, remarks = '', is_passing = true } = req.body;
    if (!grade_letter || min_percentage === undefined || max_percentage === undefined || grade_point === undefined) {
      return res.status(400).json({ success: false, message: 'Grade letter, min %, max %, and grade point are required.' });
    }
    const minP = Number(min_percentage);
    const maxP = Number(max_percentage);
    const gp = Number(grade_point);
    if (isNaN(minP) || isNaN(maxP) || isNaN(gp) || minP < 0 || maxP > 100 || minP > maxP || gp < 0 || gp > 4) {
      return res.status(400).json({ success: false, message: 'Invalid percentage range (0-100) or grade point (0.00-4.00).' });
    }

    const [result] = await pool.query(
      `INSERT INTO grading_scales (grade_letter, min_percentage, max_percentage, grade_point, remarks, is_passing)
       VALUES (?, ?, ?, ?, ?, ?)`,
      [grade_letter.trim().toUpperCase(), minP, maxP, gp, remarks, Boolean(is_passing)]
    );

    await logAcademicAudit({
      entity_type: 'grading_scale',
      entity_id: result.insertId,
      action: 'CREATE',
      new_value: req.body,
      user: req.user
    });

    const scale = await getGradingScaleFromDB();
    res.status(201).json({ success: true, message: 'Grade tier added!', data: scale });
  } catch (error) {
    if (error.code === 'ER_DUP_ENTRY') {
      return res.status(409).json({ success: false, message: 'Grade letter already exists.' });
    }
    res.status(500).json({ success: false, message: 'Failed to add grade tier', error: error.message });
  }
});

router.put('/grading-scale/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    const { grade_letter, min_percentage, max_percentage, grade_point, remarks, is_passing } = req.body;

    const [oldRows] = await pool.query('SELECT * FROM grading_scales WHERE id = ?', [id]);
    if (oldRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Grading tier not found.' });
    }

    const minP = min_percentage !== undefined ? Number(min_percentage) : Number(oldRows[0].min_percentage);
    const maxP = max_percentage !== undefined ? Number(max_percentage) : Number(oldRows[0].max_percentage);
    const gp = grade_point !== undefined ? Number(grade_point) : Number(oldRows[0].grade_point);

    if (minP < 0 || maxP > 100 || minP > maxP || gp < 0 || gp > 4) {
      return res.status(400).json({ success: false, message: 'Invalid percentage range or grade point.' });
    }

    await pool.query(
      `UPDATE grading_scales
       SET grade_letter = COALESCE(?, grade_letter),
           min_percentage = ?,
           max_percentage = ?,
           grade_point = ?,
           remarks = COALESCE(?, remarks),
           is_passing = COALESCE(?, is_passing)
       WHERE id = ?`,
      [
        grade_letter ? grade_letter.trim().toUpperCase() : null,
        minP,
        maxP,
        gp,
        remarks !== undefined ? remarks : null,
        is_passing !== undefined ? Boolean(is_passing) : null,
        id
      ]
    );

    await logAcademicAudit({
      entity_type: 'grading_scale',
      entity_id: Number(id),
      action: 'UPDATE',
      old_value: oldRows[0],
      new_value: req.body,
      user: req.user
    });

    const scale = await getGradingScaleFromDB();
    res.json({ success: true, message: 'Grading tier updated!', data: scale });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update grading tier', error: error.message });
  }
});

router.delete('/grading-scale/:id', requireRoles('admin'), async (req, res) => {
  try {
    const { id } = req.params;
    await pool.query('DELETE FROM grading_scales WHERE id = ?', [id]);
    const scale = await getGradingScaleFromDB();
    res.json({ success: true, message: 'Grading tier deleted.', data: scale });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to delete grading tier', error: error.message });
  }
});

router.post('/grading-scale/reset', requireRoles('admin'), async (req, res) => {
  try {
    await pool.query('DELETE FROM grading_scales');
    for (let i = 0; i < DEFAULT_SCALE.length; i++) {
      const g = DEFAULT_SCALE[i];
      await pool.query(
        `INSERT INTO grading_scales (grade_letter, min_percentage, max_percentage, grade_point, remarks, is_passing, sort_order)
         VALUES (?, ?, ?, ?, ?, ?, ?)`,
        [g.grade_letter, g.min_percentage, g.max_percentage, g.grade_point, g.remarks, g.is_passing, i + 1]
      );
    }
    await logAcademicAudit({ entity_type: 'grading_scale', action: 'RESET_DEFAULT', user: req.user });
    const scale = await getGradingScaleFromDB();
    res.json({ success: true, message: 'Grading scale reset to Student Management System defaults.', data: scale });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to reset grading scale', error: error.message });
  }
});

// ==========================================
// 2. UNIVERSITY ACADEMIC POLICIES (Admin)
// ==========================================

router.get('/policies', async (req, res) => {
  try {
    const policies = await getAcademicPoliciesFromDB();
    res.json({ success: true, data: policies });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch academic policies', error: error.message });
  }
});

router.put('/policies', requireRoles('admin'), async (req, res) => {
  try {
    const oldPolicies = await getAcademicPoliciesFromDB();
    const allowedKeys = ['university_name', 'retake_policy', 'include_failed_in_cgpa', 'incomplete_grade_policy', 'passing_percentage'];

    for (const key of allowedKeys) {
      if (req.body[key] !== undefined) {
        await pool.query(
          `INSERT INTO academic_policies (policy_key, policy_value)
           VALUES (?, ?)
           ON DUPLICATE KEY UPDATE policy_value = VALUES(policy_value)`,
          [key, String(req.body[key])]
        );
      }
    }

    await recalculateAllStudentsCGPA();
    const newPolicies = await getAcademicPoliciesFromDB();

    await logAcademicAudit({
      entity_type: 'policy',
      action: 'UPDATE',
      old_value: oldPolicies,
      new_value: newPolicies,
      user: req.user
    });

    res.json({ success: true, message: 'Academic policies updated & CGPA recalculated!', data: newPolicies });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to update policies', error: error.message });
  }
});

// ==========================================
// 3. MULTI-ASSESSMENT MARKS ENTRY & VALIDATION
// ==========================================

// GET /api/exams/marks?semester_id=&course_id=
router.get('/marks', requireRoles('admin', 'teacher'), async (req, res) => {
  try {
    const { semester_id, course_id } = req.query;
    if (!semester_id || !course_id) {
      return res.status(400).json({ success: false, message: 'semester_id and course_id are required' });
    }

    const [courseRows] = await pool.query('SELECT * FROM courses WHERE id = ?', [course_id]);
    if (courseRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }
    const course = courseRows[0];

    // Teacher RBAC check: only view/edit marks for assigned courses
    if (req.user.role === 'teacher' && Number(course.instructor_id) !== Number(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You can only manage marks for courses assigned to you.'
      });
    }

    const assessmentConfig = parseCourseConfig(course.assessment_config);

    // Fetch enrolled students + Total row
    const [enrolledStudents] = await pool.query(
      `SELECT 
        e.id as enrollment_id,
        e.attempt_type,
        e.grade_status,
        s.id as student_id,
        s.student_id as student_code,
        s.first_name,
        s.last_name,
        s.department,
        s.batch,
        m.id as mark_id,
        m.marks_obtained,
        m.total_marks,
        m.grade_letter,
        m.grade_point,
        m.is_incomplete,
        m.remarks,
        m.updated_at
       FROM student_course_enrollments e
       JOIN students s ON e.student_id = s.id
       LEFT JOIN exam_marks m ON (m.student_id = s.id AND m.course_id = e.course_id AND m.semester_id = e.semester_id AND m.exam_type = 'Total')
       WHERE e.course_id = ? AND e.semester_id = ? AND e.status != 'Dropped'
       ORDER BY s.student_id ASC`,
      [course_id, semester_id]
    );

    // Fetch all component marks for this course & semester
    const [componentRows] = await pool.query(
      `SELECT student_id, exam_type, marks_obtained
       FROM exam_marks
       WHERE course_id = ? AND semester_id = ? AND exam_type != 'Total'`,
      [course_id, semester_id]
    );

    const compByStudent = new Map();
    for (const r of componentRows) {
      if (!compByStudent.has(r.student_id)) compByStudent.set(r.student_id, {});
      compByStudent.get(r.student_id)[r.exam_type] = Number(r.marks_obtained);
    }

    const enriched = enrolledStudents.map((stu) => {
      const comps = compByStudent.get(stu.student_id) || {};
      const assessments = {};
      for (const item of ASSESSMENT_MAP) {
        assessments[item.key] = comps[item.examType] !== undefined ? comps[item.examType] : '';
      }
      return {
        ...stu,
        assessments
      };
    });

    res.json({
      success: true,
      course: { ...course, assessment_config: assessmentConfig },
      data: enriched
    });
  } catch (error) {
    console.error('Fetch marks error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch marks', error: error.message });
  }
});

// POST /api/exams/marks/batch - Multi-assessment server-validated save
router.post('/marks/batch', requireRoles('admin', 'teacher'), async (req, res) => {
  try {
    const { semester_id, course_id, assessment_config, marks_data } = req.body;

    if (!semester_id || !course_id || !Array.isArray(marks_data)) {
      return res.status(400).json({ success: false, message: 'semester_id, course_id, and marks_data array are required.' });
    }

    const [courseRows] = await pool.query('SELECT * FROM courses WHERE id = ?', [course_id]);
    if (courseRows.length === 0) {
      return res.status(404).json({ success: false, message: 'Course not found.' });
    }
    const course = courseRows[0];

    // Teacher RBAC check
    if (req.user.role === 'teacher' && Number(course.instructor_id) !== Number(req.user.id)) {
      return res.status(403).json({
        success: false,
        message: 'Access denied. You are not assigned as instructor for this course.'
      });
    }

    // Update course assessment_config if Admin provided updated weights
    let activeConfig = parseCourseConfig(course.assessment_config);
    if (assessment_config && req.user.role === 'admin') {
      activeConfig = parseCourseConfig(assessment_config);
      await pool.query('UPDATE courses SET assessment_config = ? WHERE id = ?', [JSON.stringify(activeConfig), course_id]);
    }

    const totalPossible = Object.values(activeConfig).reduce((sum, val) => sum + (Number(val) || 0), 0);
    if (totalPossible <= 0) {
      return res.status(400).json({ success: false, message: 'Total configured assessment marks must be > 0.' });
    }

    const scaleRows = await getGradingScaleFromDB();
    const affectedStudentIds = new Set();

    // Validate all rows first before committing
    for (const item of marks_data) {
      const assessments = item.assessments || {};
      for (const comp of ASSESSMENT_MAP) {
        const rawVal = assessments[comp.key];
        if (rawVal === '' || rawVal === null || rawVal === undefined) continue;
        const num = Number(rawVal);
        const maxAllowed = Number(activeConfig[comp.key]) || 0;
        if (isNaN(num) || num < 0 || num > maxAllowed) {
          return res.status(400).json({
            success: false,
            message: `Invalid ${comp.label} marks (${rawVal}) for student ID ${item.student_id}. Must be between 0 and ${maxAllowed}.`
          });
        }
      }
      if (item.marks_obtained !== undefined && item.marks_obtained !== '' && !item.assessments) {
        const num = Number(item.marks_obtained);
        if (isNaN(num) || num < 0 || num > totalPossible) {
          return res.status(400).json({
            success: false,
            message: `Total marks (${item.marks_obtained}) must be between 0 and ${totalPossible}.`
          });
        }
      }
    }

    for (const item of marks_data) {
      const student_id = item.student_id;
      const isIncomplete = Boolean(item.is_incomplete) || item.grade_status === 'Incomplete';
      const attemptType = item.attempt_type || 'Regular';
      const gradeStatus = isIncomplete ? 'Incomplete' : (item.grade_status || 'Normal');
      const remarks = item.remarks || null;

      // Snapshot previous total mark for audit trail
      const [prevRows] = await pool.query(
        `SELECT marks_obtained, grade_letter, grade_point, is_incomplete, attempt_type
         FROM exam_marks
         WHERE student_id = ? AND course_id = ? AND semester_id = ? AND exam_type = 'Total'`,
        [student_id, course_id, semester_id]
      );
      const oldSnapshot = prevRows[0] || null;

      // Save each assessment component and compute total server-side
      let computedTotal = 0;
      let hasAnyComponent = false;
      const compSnapshot = {};

      if (item.assessments && typeof item.assessments === 'object') {
        for (const comp of ASSESSMENT_MAP) {
          const rawVal = item.assessments[comp.key];
          const maxForComp = Number(activeConfig[comp.key]) || 0;
          if (rawVal !== '' && rawVal !== null && rawVal !== undefined) {
            const valNum = Number(rawVal);
            hasAnyComponent = true;
            computedTotal += valNum;
            compSnapshot[comp.key] = valNum;

            await pool.query(
              `INSERT INTO exam_marks 
               (student_id, course_id, semester_id, exam_type, marks_obtained, total_marks, grade_letter, grade_point, is_incomplete, attempt_type, remarks, updated_by)
               VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
               ON DUPLICATE KEY UPDATE
                 marks_obtained = VALUES(marks_obtained),
                 total_marks = VALUES(total_marks),
                 is_incomplete = VALUES(is_incomplete),
                 attempt_type = VALUES(attempt_type),
                 updated_by = VALUES(updated_by)`,
              [student_id, course_id, semester_id, comp.examType, valNum, maxForComp || 100, '-', 0, isIncomplete, attemptType, null, req.user.id]
            );
          }
        }
      }

      const finalMarksObtained = hasAnyComponent
        ? Number(computedTotal.toFixed(2))
        : Number(item.marks_obtained || 0);

      const gradeInfo = calculateGradeWithScale(finalMarksObtained, totalPossible, scaleRows, isIncomplete);

      // Update enrollment attempt_type & grade_status
      await pool.query(
        `UPDATE student_course_enrollments
         SET attempt_type = ?, grade_status = ?, status = ?
         WHERE student_id = ? AND course_id = ? AND semester_id = ?`,
        [attemptType, gradeStatus, isIncomplete ? 'Enrolled' : 'Completed', student_id, course_id, semester_id]
      );

      // Upsert Total row
      await pool.query(
        `INSERT INTO exam_marks 
         (student_id, course_id, semester_id, exam_type, marks_obtained, total_marks, grade_letter, grade_point, is_incomplete, attempt_type, remarks, updated_by)
         VALUES (?, ?, ?, 'Total', ?, ?, ?, ?, ?, ?, ?, ?)
         ON DUPLICATE KEY UPDATE
           marks_obtained = VALUES(marks_obtained),
           total_marks = VALUES(total_marks),
           grade_letter = VALUES(grade_letter),
           grade_point = VALUES(grade_point),
           is_incomplete = VALUES(is_incomplete),
           attempt_type = VALUES(attempt_type),
           remarks = VALUES(remarks),
           updated_by = VALUES(updated_by)`,
        [
          student_id,
          course_id,
          semester_id,
          finalMarksObtained,
          totalPossible,
          gradeInfo.grade_letter,
          gradeInfo.grade_point,
          isIncomplete,
          attemptType,
          remarks || gradeInfo.remarks,
          req.user.id
        ]
      );

      // Audit log if created or changed
      const newSnapshot = {
        marks_obtained: finalMarksObtained,
        total_marks: totalPossible,
        grade_letter: gradeInfo.grade_letter,
        grade_point: gradeInfo.grade_point,
        is_incomplete: isIncomplete,
        attempt_type: attemptType,
        components: compSnapshot
      };
      if (!oldSnapshot || Number(oldSnapshot.marks_obtained) !== finalMarksObtained || oldSnapshot.grade_letter !== gradeInfo.grade_letter || Boolean(oldSnapshot.is_incomplete) !== isIncomplete) {
        await logAcademicAudit({
          entity_type: 'marks',
          student_id,
          course_id: Number(course_id),
          semester_id: Number(semester_id),
          action: oldSnapshot ? (attemptType === 'Retake' ? 'RETAKE_UPDATE' : 'UPDATE') : 'CREATE',
          old_value: oldSnapshot,
          new_value: newSnapshot,
          user: req.user
        });
      }

      affectedStudentIds.add(student_id);
    }

    // Recalculate SGPA & CGPA for all affected students
    for (const sid of affectedStudentIds) {
      await calculateStudentAcademicSummary(sid);
    }

    res.json({ success: true, message: 'Marks validated, grades calculated, and CGPA synced successfully!' });
  } catch (error) {
    console.error('Save batch marks error:', error);
    res.status(500).json({ success: false, message: 'Failed to save marks', error: error.message });
  }
});

// ==========================================
// 4. SGPA, CGPA & PERFORMANCE ANALYTICS
// ==========================================

// GET /api/exams/sgpa-cgpa-overview
router.get('/sgpa-cgpa-overview', async (req, res) => {
  try {
    const { search = '', department = '', batch = '', semester_id = '' } = req.query;

    // Student role restriction
    let studentQuery = 'SELECT * FROM students WHERE 1=1';
    const params = [];

    if (req.user.role === 'student') {
      const ownId = await resolveStudentIdForUser(req.user);
      if (!ownId) return res.json({ success: true, data: [], gradeDistribution: [] });
      studentQuery += ' AND id = ?';
      params.push(ownId);
    } else {
      if (search.trim()) {
        studentQuery += ' AND (first_name LIKE ? OR last_name LIKE ? OR student_id LIKE ? OR batch LIKE ?)';
        const s = `%${search.trim()}%`;
        params.push(s, s, s, s);
      }
      if (department.trim()) {
        studentQuery += ' AND department = ?';
        params.push(department.trim());
      }
      if (batch.trim()) {
        studentQuery += ' AND batch = ?';
        params.push(batch.trim());
      }
    }

    studentQuery += ' ORDER BY student_id ASC';
    const [students] = await pool.query(studentQuery, params);

    const summaries = [];
    for (const stu of students) {
      const fullSummary = await calculateStudentAcademicSummary(stu.id);
      if (!fullSummary) continue;

      const selectedSem = semester_id
        ? fullSummary.semesters.find((s) => String(s.semester_id) === String(semester_id))
        : null;

      summaries.push({
        id: stu.id,
        student_id: stu.student_id,
        name: fullSummary.student.name,
        department: stu.department,
        program: fullSummary.student.program,
        batch: fullSummary.student.batch,
        cgpa: fullSummary.transcript_meta.cgpa,
        credits_attempted: fullSummary.transcript_meta.cumulative_credits_attempted,
        credits_earned: fullSummary.transcript_meta.cumulative_credits_earned,
        academic_standing: fullSummary.transcript_meta.academic_standing,
        semester_sgpa: selectedSem ? selectedSem.sgpa : (fullSummary.semesters[fullSummary.semesters.length - 1]?.sgpa || '0.00'),
        semesters: fullSummary.semesters.map((s) => ({
          semester_id: s.semester_id,
          semester_name: s.semester_name,
          academic_year: s.academic_year,
          sgpa: s.sgpa,
          credits_attempted: s.credits_attempted,
          credits_earned: s.credits_earned
        }))
      });
    }

    // Grade distribution chart data
    let distQuery = `SELECT grade_letter, COUNT(*) as count FROM exam_marks WHERE exam_type = 'Total'`;
    const distParams = [];
    if (req.user.role === 'student') {
      const ownId = await resolveStudentIdForUser(req.user);
      distQuery += ' AND student_id = ?';
      distParams.push(ownId || -1);
    } else if (semester_id) {
      distQuery += ' AND semester_id = ?';
      distParams.push(semester_id);
    }
    distQuery += ' GROUP BY grade_letter';
    const [gradeDistribution] = await pool.query(distQuery, distParams);

    res.json({ success: true, data: summaries, gradeDistribution });
  } catch (error) {
    console.error('SGPA/CGPA overview error:', error);
    res.status(500).json({ success: false, message: 'Failed to load SGPA/CGPA overview', error: error.message });
  }
});

// ==========================================
// 5. TRANSCRIPT & REPORT CARD (JSON + PDF)
// ==========================================

async function checkStudentAccessPermission(req, targetStudentId) {
  if (req.user.role === 'student') {
    const ownId = await resolveStudentIdForUser(req.user);
    if (!ownId || Number(ownId) !== Number(targetStudentId)) {
      return false;
    }
  }
  return true;
}

// GET /api/exams/transcript/:studentId
router.get('/transcript/:studentId', async (req, res) => {
  try {
    const { studentId } = req.params;
    const allowed = await checkStudentAccessPermission(req, studentId);
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Access denied. Students can only view their own academic transcript.' });
    }

    const data = await calculateStudentAcademicSummary(studentId);
    if (!data) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    res.json({ success: true, data });
  } catch (error) {
    console.error('Fetch transcript error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate academic transcript', error: error.message });
  }
});

// GET /api/exams/transcript/:studentId/pdf - Downloadable Official Transcript PDF
router.get('/transcript/:studentId/pdf', async (req, res) => {
  try {
    const { studentId } = req.params;
    const allowed = await checkStudentAccessPermission(req, studentId);
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const data = await calculateStudentAcademicSummary(studentId);
    if (!data) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const pdfBuffer = await generateAcademicPDFBuffer([data], { mode: 'transcript' });
    const safeId = data.student.student_id.replace(/[^a-zA-Z0-9_-]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Transcript_${safeId}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Transcript PDF error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate PDF transcript', error: error.message });
  }
});

// GET /api/exams/report-card/:studentId/pdf?semester_id=
router.get('/report-card/:studentId/pdf', async (req, res) => {
  try {
    const { studentId } = req.params;
    const { semester_id } = req.query;

    const allowed = await checkStudentAccessPermission(req, studentId);
    if (!allowed) {
      return res.status(403).json({ success: false, message: 'Access denied.' });
    }

    const data = await calculateStudentAcademicSummary(studentId);
    if (!data) {
      return res.status(404).json({ success: false, message: 'Student not found.' });
    }

    const targetSemId = semester_id || data.semesters[data.semesters.length - 1]?.semester_id || null;
    const pdfBuffer = await generateAcademicPDFBuffer([data], { mode: 'report_card', semesterId: targetSemId });
    const safeId = data.student.student_id.replace(/[^a-zA-Z0-9_-]/g, '_');

    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="ReportCard_${safeId}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Report Card PDF error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate PDF report card', error: error.message });
  }
});

// GET /api/exams/batch-reports/pdf?batch=&department=&semester_id=&mode=report_card|transcript
router.get('/batch-reports/pdf', requireRoles('admin', 'teacher'), async (req, res) => {
  try {
    const { batch = '', department = '', semester_id = '', mode = 'report_card' } = req.query;

    let query = 'SELECT id FROM students WHERE 1=1';
    const params = [];
    if (batch.trim()) {
      query += ' AND batch = ?';
      params.push(batch.trim());
    }
    if (department.trim()) {
      query += ' AND department = ?';
      params.push(department.trim());
    }
    query += ' ORDER BY student_id ASC';

    const [students] = await pool.query(query, params);
    if (students.length === 0) {
      return res.status(404).json({ success: false, message: 'No students matched the selected batch/department filter.' });
    }

    const summaries = [];
    for (const s of students) {
      const summary = await calculateStudentAcademicSummary(s.id);
      if (summary) summaries.push(summary);
    }

    const pdfBuffer = await generateAcademicPDFBuffer(summaries, {
      mode: mode === 'transcript' ? 'transcript' : 'report_card',
      semesterId: semester_id || null
    });

    const label = (batch || department || 'All_Students').replace(/[^a-zA-Z0-9_-]/g, '_');
    res.setHeader('Content-Type', 'application/pdf');
    res.setHeader('Content-Disposition', `attachment; filename="Batch_${mode}_${label}.pdf"`);
    res.send(pdfBuffer);
  } catch (error) {
    console.error('Batch PDF error:', error);
    res.status(500).json({ success: false, message: 'Failed to generate batch PDF', error: error.message });
  }
});

// ==========================================
// 6. AUDIT LOGS & STATS
// ==========================================

router.get('/audit-logs', requireRoles('admin', 'teacher'), async (req, res) => {
  try {
    const { entity_type = '', search = '', limit = 50 } = req.query;
    let query = `
      SELECT a.*,
        s.student_id as student_code, s.first_name, s.last_name,
        c.course_code, c.course_name,
        sem.name as semester_name
      FROM academic_audit_logs a
      LEFT JOIN students s ON a.student_id = s.id
      LEFT JOIN courses c ON a.course_id = c.id
      LEFT JOIN semesters sem ON a.semester_id = sem.id
      WHERE 1=1
    `;
    const params = [];
    if (entity_type) {
      query += ' AND a.entity_type = ?';
      params.push(entity_type);
    }
    if (search.trim()) {
      query += ' AND (a.performed_by_name LIKE ? OR s.student_id LIKE ? OR c.course_code LIKE ? OR a.action LIKE ?)';
      const s = `%${search.trim()}%`;
      params.push(s, s, s, s);
    }
    query += ' ORDER BY a.id DESC LIMIT ?';
    params.push(Math.min(200, Number(limit) || 50));

    const [logs] = await pool.query(query, params);
    res.json({ success: true, data: logs });
  } catch (error) {
    res.status(500).json({ success: false, message: 'Failed to fetch audit logs', error: error.message });
  }
});

router.get('/stats', async (req, res) => {
  try {
    const [totalCourses] = await pool.query('SELECT COUNT(*) as total FROM courses');
    const [totalSemesters] = await pool.query('SELECT COUNT(*) as total FROM semesters');
    const [totalGrades] = await pool.query('SELECT COUNT(*) as total FROM exam_marks WHERE exam_type = "Total"');
    const [avgCgpa] = await pool.query('SELECT AVG(cgpa) as avg_cgpa FROM students WHERE cgpa > 0');

    res.json({
      success: true,
      data: {
        totalCourses: totalCourses[0]?.total || 0,
        totalSemesters: totalSemesters[0]?.total || 0,
        totalGradesRecorded: totalGrades[0]?.total || 0,
        averageCGPA: avgCgpa[0]?.avg_cgpa ? Number(avgCgpa[0].avg_cgpa).toFixed(2) : '0.00'
      }
    });
  } catch (error) {
    console.error('Fetch exam stats error:', error);
    res.status(500).json({ success: false, message: 'Failed to fetch exam stats', error: error.message });
  }
});

module.exports = router;
