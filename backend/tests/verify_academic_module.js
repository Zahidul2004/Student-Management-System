const assert = require('assert');
const http = require('http');
const express = require('express');
const { initializeDatabase, pool } = require('../config/db');
const {
  calculateGradeWithScale,
  computeSGPA,
  computeCGPA,
  DEFAULT_SCALE
} = require('../config/gradeCalculator');

const authRoutes = require('../routes/authRoutes');
const studentRoutes = require('../routes/studentRoutes');
const academicRoutes = require('../routes/academicRoutes');
const examRoutes = require('../routes/examRoutes');

function request(port, method, path, body = null, token = null) {
  return new Promise((resolve, reject) => {
    const payload = body ? JSON.stringify(body) : null;
    const headers = {
      ...(payload ? { 'Content-Type': 'application/json', 'Content-Length': Buffer.byteLength(payload) } : {}),
      ...(token ? { Authorization: `Bearer ${token}` } : {})
    };
    const req = http.request({ hostname: '127.0.0.1', port, path, method, headers }, (res) => {
      const chunks = [];
      res.on('data', (c) => chunks.push(c));
      res.on('end', () => {
        const buf = Buffer.concat(chunks);
        const ct = res.headers['content-type'] || '';
        if (ct.includes('application/pdf')) {
          resolve({ status: res.statusCode, headers: res.headers, buffer: buf });
        } else {
          try {
            resolve({ status: res.statusCode, headers: res.headers, body: JSON.parse(buf.toString()) });
          } catch {
            resolve({ status: res.statusCode, headers: res.headers, raw: buf.toString() });
          }
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runUnitTests() {
  console.log('--- 1. Running SGPA, CGPA & Grading Unit Tests ---');

  // Grade scale lookup
  assert.strictEqual(calculateGradeWithScale(85, 100, DEFAULT_SCALE).grade_letter, 'A+');
  assert.strictEqual(calculateGradeWithScale(85, 100, DEFAULT_SCALE).grade_point, 4.00);
  assert.strictEqual(calculateGradeWithScale(76, 100, DEFAULT_SCALE).grade_letter, 'A');
  assert.strictEqual(calculateGradeWithScale(35, 100, DEFAULT_SCALE).grade_letter, 'F');
  assert.strictEqual(calculateGradeWithScale(0, 100, DEFAULT_SCALE, true).grade_letter, 'I');

  // Regular SGPA calculation: (3 * 4.00 + 4 * 3.50 + 3 * 3.00) / (3 + 4 + 3) = (12 + 14 + 9) / 10 = 3.50
  const semCourses = [
    { credits: 3, grade_letter: 'A+', grade_point: 4.00 },
    { credits: 4, grade_letter: 'A-', grade_point: 3.50 },
    { credits: 3, grade_letter: 'B',  grade_point: 3.00 }
  ];
  const sgpaRes = computeSGPA(semCourses);
  assert.strictEqual(sgpaRes.sgpa, '3.50');
  assert.strictEqual(sgpaRes.credits_earned, '10.0');

  // Incomplete grade policy: exclude vs zero
  const withIncomplete = [
    ...semCourses,
    { credits: 3, grade_letter: 'I', grade_point: 0.00, is_incomplete: true }
  ];
  assert.strictEqual(computeSGPA(withIncomplete, { incomplete_grade_policy: 'exclude', include_failed_in_cgpa: 'true' }).sgpa, '3.50');
  // (35) / (10 + 3) = 2.69
  assert.strictEqual(computeSGPA(withIncomplete, { incomplete_grade_policy: 'zero', include_failed_in_cgpa: 'true' }).sgpa, '2.69');

  // Failed course policy: include vs exclude
  const withFail = [
    { credits: 3, grade_letter: 'A+', grade_point: 4.00 },
    { credits: 3, grade_letter: 'F', grade_point: 0.00 }
  ];
  assert.strictEqual(computeSGPA(withFail, { include_failed_in_cgpa: 'true' }).sgpa, '2.00');
  assert.strictEqual(computeSGPA(withFail, { include_failed_in_cgpa: 'false' }).sgpa, '4.00');

  // CGPA with Retake / Repeated Course policies
  const attempts = [
    { course_code: 'CSE-101', semester_id: 1, credits: 3, grade_letter: 'F', grade_point: 0.00, attempt_type: 'Regular' },
    { course_code: 'CSE-101', semester_id: 2, credits: 3, grade_letter: 'A', grade_point: 3.75, attempt_type: 'Retake' },
    { course_code: 'MTH-101', semester_id: 1, credits: 3, grade_letter: 'B', grade_point: 3.00, attempt_type: 'Regular' }
  ];
  // highest: (3*3.75 + 3*3.00)/6 = 3.38 (3.375 -> 3.38)
  assert.strictEqual(computeCGPA(attempts, { retake_policy: 'highest', include_failed_in_cgpa: 'true' }).cgpa, '3.38');
  // average on CSE-101: (0 + 3.75)/2 = 1.88, then (3*1.88 + 3*3.00)/6 = 2.44
  assert.strictEqual(computeCGPA(attempts, { retake_policy: 'average', include_failed_in_cgpa: 'true' }).cgpa, '2.44');
  // latest: if student scored lower on retake (say 2.50 after 3.00)
  const lowerRetake = [
    { course_code: 'CSE-101', semester_id: 1, credits: 3, grade_letter: 'B', grade_point: 3.00 },
    { course_code: 'CSE-101', semester_id: 2, credits: 3, grade_letter: 'C+', grade_point: 2.50 }
  ];
  assert.strictEqual(computeCGPA(lowerRetake, { retake_policy: 'highest' }).cgpa, '3.00');
  assert.strictEqual(computeCGPA(lowerRetake, { retake_policy: 'latest' }).cgpa, '2.50');

  console.log('✅ All SGPA, CGPA, Retake, Failed, and Incomplete unit tests passed!');
}

async function runIntegrationTests() {
  console.log('--- 2. Running Live API, RBAC, Validation & PDF Integration Tests ---');
  await initializeDatabase();

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/academics', academicRoutes);
  app.use('/api/exams', examRoutes);

  const server = app.listen(0);
  const port = server.address().port;

  try {
    // Login as Admin, Teacher, and existing Student (Zahidul, linked to student id 2)
    const adminLogin = await request(port, 'POST', '/api/auth/login', {
      email: 'admin@sms.edu',
      password: 'admin123'
    });
    assert.strictEqual(adminLogin.status, 200);
    const adminToken = adminLogin.body.token;
    assert.strictEqual(adminLogin.body.user.role, 'admin');

    const teacherLogin = await request(port, 'POST', '/api/auth/login', {
      email: 'teacher@sms.edu',
      password: 'teacher123'
    });
    assert.strictEqual(teacherLogin.status, 200);
    const teacherToken = teacherLogin.body.token;
    assert.strictEqual(teacherLogin.body.user.role, 'teacher');

    // Register a fresh test student linked to student id 31 or check Zahidul
    const [zUser] = await pool.query("SELECT id, email FROM users WHERE email = 'zahidul2004isl@gmail.com'");
    let studentToken = null;
    let linkedStuId = 2;
    if (zUser.length > 0) {
      // Sign JWT directly for testing student RBAC without changing Zahidul's password
      const jwt = require('jsonwebtoken');
      const secret = process.env.JWT_SECRET || 'super_secret_jwt_key_student_management_2026';
      studentToken = jwt.sign({ id: zUser[0].id, email: zUser[0].email, role: 'student' }, secret, { expiresIn: '1h' });
    }

    // RBAC Check 1: Student cannot access another student's transcript or students/:id
    if (studentToken) {
      const otherTranscript = await request(port, 'GET', '/api/exams/transcript/31', null, studentToken);
      assert.strictEqual(otherTranscript.status, 403, 'Student must get 403 when requesting another student transcript');

      const otherStudent = await request(port, 'GET', '/api/students/31', null, studentToken);
      assert.strictEqual(otherStudent.status, 403, 'Student must get 403 when requesting another student profile');

      const ownTranscript = await request(port, 'GET', `/api/exams/transcript/${linkedStuId}`, null, studentToken);
      assert.strictEqual(ownTranscript.status, 200, 'Student must be able to view own transcript');

      const studentMarksPost = await request(port, 'POST', '/api/exams/marks/batch', { semester_id: 1, course_id: 1, marks_data: [] }, studentToken);
      assert.strictEqual(studentMarksPost.status, 403, 'Student must be blocked from entering marks');
    }

    // RBAC Check 2: Teacher cannot alter grading scale
    const teacherScale = await request(port, 'POST', '/api/exams/grading-scale', { grade_letter: 'X', min_percentage: 10, max_percentage: 20, grade_point: 1 }, teacherToken);
    assert.strictEqual(teacherScale.status, 403, 'Teacher must not be able to modify grading scale');

    // Duplicate Course Assignment Check
    const [existingCourses] = await pool.query('SELECT * FROM courses WHERE semester_id IS NOT NULL LIMIT 1');
    if (existingCourses.length > 0) {
      const c = existingCourses[0];
      const dupeRes = await request(port, 'POST', '/api/academics/courses', {
        course_code: c.course_code,
        course_name: 'Duplicate Test',
        department: c.department,
        credits: 3,
        semester_id: c.semester_id
      }, adminToken);
      assert.strictEqual(dupeRes.status, 409, 'Duplicate course assignment to same semester must return 409');
    }

    // Multi-assessment validation check (invalid > max)
    const invalidMarks = await request(port, 'POST', '/api/exams/marks/batch', {
      semester_id: 1,
      course_id: 1,
      marks_data: [{ student_id: 2, assessments: { attendance: 99, class_test: 5, assignment: 5, midterm: 15, final: 40, practical_lab: 0 } }]
    }, teacherToken);
    assert.strictEqual(invalidMarks.status, 400, 'Server must reject assessment marks exceeding max weight');

    // Valid multi-assessment save + audit log verification
    const validMarks = await request(port, 'POST', '/api/exams/marks/batch', {
      semester_id: 1,
      course_id: 1,
      marks_data: [{
        student_id: 2,
        assessments: { attendance: 9, class_test: 8, assignment: 9, midterm: 18, final: 42, practical_lab: 0 },
        attempt_type: 'Regular',
        remarks: 'Verified multi-assessment'
      }]
    }, teacherToken);
    assert.strictEqual(validMarks.status, 200, 'Teacher should save valid marks for assigned course');
    // Total = 9+8+9+18+42 = 86 -> A+ (4.00)
    const [savedRow] = await pool.query(
      "SELECT marks_obtained, grade_letter, grade_point FROM exam_marks WHERE student_id = 2 AND course_id = 1 AND semester_id = 1 AND exam_type = 'Total'"
    );
    assert.strictEqual(Number(savedRow[0].marks_obtained), 86);
    assert.strictEqual(savedRow[0].grade_letter, 'A+');
    assert.strictEqual(Number(savedRow[0].grade_point), 4.00);

    // Verify audit log created
    const auditRes = await request(port, 'GET', '/api/exams/audit-logs?entity_type=marks&limit=5', null, adminToken);
    assert.strictEqual(auditRes.status, 200);
    assert.ok(auditRes.body.data.length > 0, 'Audit log must record marks updates');

    // PDF Generation Checks (Transcript, Report Card, Batch)
    const pdfTranscript = await request(port, 'GET', '/api/exams/transcript/2/pdf', null, adminToken);
    assert.strictEqual(pdfTranscript.status, 200);
    assert.ok(pdfTranscript.buffer.slice(0, 5).toString() === '%PDF-', 'Transcript PDF must start with %PDF- signature');

    const pdfReportCard = await request(port, 'GET', '/api/exams/report-card/2/pdf?semester_id=1', null, adminToken);
    assert.strictEqual(pdfReportCard.status, 200);
    assert.ok(pdfReportCard.buffer.slice(0, 5).toString() === '%PDF-', 'Report Card PDF must start with %PDF- signature');

    const pdfBatch = await request(port, 'GET', '/api/exams/batch-reports/pdf?mode=report_card&semester_id=1', null, adminToken);
    assert.strictEqual(pdfBatch.status, 200);
    assert.ok(pdfBatch.buffer.slice(0, 5).toString() === '%PDF-', 'Batch Report Cards PDF must start with %PDF- signature');

    console.log('✅ All Live API, RBAC, Multi-Assessment Validation, Audit Log, and PDF generation tests passed!');
  } finally {
    server.close();
    await pool.end();
  }
}

(async () => {
  await runUnitTests();
  await runIntegrationTests();
})();
