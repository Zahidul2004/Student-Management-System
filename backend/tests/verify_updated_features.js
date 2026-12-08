const assert = require('assert');
const http = require('http');
const express = require('express');
const jwt = require('jsonwebtoken');
const { initializeDatabase, pool } = require('../config/db');

const authRoutes = require('../routes/authRoutes');
const studentRoutes = require('../routes/studentRoutes');
const academicRoutes = require('../routes/academicRoutes');
const examRoutes = require('../routes/examRoutes');
const facultyRoutes = require('../routes/facultyRoutes');
const feesRoutes = require('../routes/feesRoutes');
const contactRoutes = require('../routes/contactRoutes');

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
        try {
          resolve({ status: res.statusCode, body: JSON.parse(buf.toString()) });
        } catch {
          resolve({ status: res.statusCode, raw: buf.toString() });
        }
      });
    });
    req.on('error', reject);
    if (payload) req.write(payload);
    req.end();
  });
}

async function runTests() {
  await initializeDatabase();

  const app = express();
  app.use(express.json());
  app.use('/api/auth', authRoutes);
  app.use('/api/students', studentRoutes);
  app.use('/api/academics', academicRoutes);
  app.use('/api/exams', examRoutes);
  app.use('/api/faculty', facultyRoutes);
  app.use('/api/fees', feesRoutes);
  app.use('/api/contact', contactRoutes);

  const server = app.listen(0);
  const port = server.address().port;

  let createdStudentDbId = null;
  let createdFacultyId = null;
  let createdFeeId = null;
  let createdCourseId = null;

  try {
    // 1. Admin & Teacher Login
    const adminLogin = await request(port, 'POST', '/api/auth/login', {
      email: 'admin@sms.edu',
      password: 'admin123'
    });
    assert.strictEqual(adminLogin.status, 200);
    const adminToken = adminLogin.body.token;

    // 2. Branding check on policies
    const policiesRes = await request(port, 'GET', '/api/exams/policies', null, adminToken);
    assert.strictEqual(policiesRes.status, 200);
    assert.strictEqual(policiesRes.body.data.university_name, 'Student Management System');

    // 3. Student CRUD with Section + Search by Name, Student ID, Department, Year
    const uniqueCode = `TST-${Date.now().toString().slice(-6)}`;
    const createStu = await request(port, 'POST', '/api/students', {
      student_id: uniqueCode,
      first_name: 'Test',
      last_name: 'Student',
      email: `${uniqueCode.toLowerCase()}@sms-test.edu`,
      department: 'Computer Science',
      section: 'C',
      course: 'B.Sc. Computer Science',
      year_of_study: '2nd Year',
      status: 'Active'
    }, adminToken);
    assert.strictEqual(createStu.status, 201);
    assert.strictEqual(createStu.body.data.section, 'C');
    createdStudentDbId = createStu.body.data.id;

    // Search by Name, Student ID, Department, Year
    const searchRes = await request(
      port,
      'GET',
      `/api/students?search=${encodeURIComponent(uniqueCode)}&department=${encodeURIComponent('Computer Science')}&year=${encodeURIComponent('2nd Year')}`,
      null,
      adminToken
    );
    assert.strictEqual(searchRes.status, 200);
    assert.strictEqual(searchRes.body.data.length, 1);
    assert.strictEqual(searchRes.body.data[0].section, 'C');

    // Update student section
    const updateStu = await request(port, 'PUT', `/api/students/${createdStudentDbId}`, {
      section: 'B',
      year_of_study: '3rd Year'
    }, adminToken);
    assert.strictEqual(updateStu.status, 200);
    assert.strictEqual(updateStu.body.data.section, 'B');
    assert.strictEqual(updateStu.body.data.year_of_study, '3rd Year');

    // 4. Student Privacy & 4-Field Verification Search
    const [zUser] = await pool.query("SELECT id, email FROM users WHERE role = 'student' AND linked_student_id IS NOT NULL LIMIT 1");
    if (zUser.length > 0) {
      const secret = process.env.JWT_SECRET || 'super_secret_jwt_key_student_management_2026';
      const studentToken = jwt.sign({ id: zUser[0].id, email: zUser[0].email, role: 'student' }, secret, { expiresIn: '1h' });

      // Own list only returns 1
      const ownList = await request(port, 'GET', '/api/students', null, studentToken);
      assert.strictEqual(ownList.status, 200);
      assert.strictEqual(ownList.body.data.length, 1);
      const ownStu = ownList.body.data[0];

      // Student verifying own record succeeds
      const ownVerify = await request(port, 'POST', '/api/students/verify-search', {
        name: `${ownStu.first_name} ${ownStu.last_name}`,
        student_id: ownStu.student_id,
        department: ownStu.department,
        year_of_study: ownStu.year_of_study
      }, studentToken);
      assert.strictEqual(ownVerify.status, 200);
      assert.strictEqual(ownVerify.body.data.id, ownStu.id);

      // Student searching for ANOTHER student's record MUST be denied (403)
      const otherVerify = await request(port, 'POST', '/api/students/verify-search', {
        name: 'Test Student',
        student_id: uniqueCode,
        department: 'Computer Science',
        year_of_study: '3rd Year'
      }, studentToken);
      assert.strictEqual(otherVerify.status, 403, 'Student must NOT access another student via verify-search');

      // Missing field returns 400
      const missingVerify = await request(port, 'POST', '/api/students/verify-search', {
        name: ownStu.first_name,
        student_id: ownStu.student_id,
        department: ownStu.department,
        year_of_study: ''
      }, studentToken);
      assert.strictEqual(missingVerify.status, 400);

      // Student cannot modify fees or faculty
      const stuFeeCreate = await request(port, 'POST', '/api/fees/programmes', {
        programme_name: 'Hacked',
        department: 'Computer Science',
        total_credits: 100,
        per_credit_fee: 1000
      }, studentToken);
      assert.strictEqual(stuFeeCreate.status, 403);
    }

    // 5. Faculty Members CRUD & Department filter
    const facRes = await request(port, 'GET', '/api/faculty?department=Computer%20Science', null, adminToken);
    assert.strictEqual(facRes.status, 200);
    assert.ok(facRes.body.data.length > 0, 'Seeded faculty members should exist');

    const facCreate = await request(port, 'POST', '/api/faculty', {
      name: 'Dr. Test Faculty',
      designation: 'Lecturer',
      department: 'Computer Science',
      email: `fac-${Date.now()}@sms-placeholder.edu`,
      qualification: 'Ph.D.'
    }, adminToken);
    assert.strictEqual(facCreate.status, 201);
    createdFacultyId = facCreate.body.data.id;

    // 6. Fees & Credit System Calculation
    const feesRes = await request(port, 'GET', '/api/fees', null, adminToken);
    assert.strictEqual(feesRes.status, 200);
    assert.ok(feesRes.body.data.programmes.length > 0);
    assert.ok(feesRes.body.data.instructions);
    assert.ok(feesRes.body.data.policy);

    const feeCreate = await request(port, 'POST', '/api/fees/programmes', {
      programme_name: `Test Programme ${Date.now()}`,
      department: 'Computer Science',
      total_credits: 120,
      per_credit_fee: 2000,
      duration_months: 48,
      admission_fee: 10000,
      registration_fee: 4000,
      campus_activities_monthly: 500
    }, adminToken);
    assert.strictEqual(feeCreate.status, 201);
    createdFeeId = feeCreate.body.data.id;
    // (120 * 2000) / 48 = 5000
    assert.strictEqual(feeCreate.body.data.total_credit_fee, 240000);
    assert.strictEqual(feeCreate.body.data.monthly_credit_installment, 5000);

    // 7. Contact Info
    const contactRes = await request(port, 'GET', '/api/contact', null, adminToken);
    assert.strictEqual(contactRes.status, 200);
    assert.strictEqual(contactRes.body.data.intro_text, "We're here to help you with your academic journey.");
    assert.ok(Array.isArray(contactRes.body.data.departmental_contacts));

    // 8. Department-based Course Management with Academic Year
    const [semRows] = await pool.query('SELECT id FROM semesters LIMIT 1');
    if (semRows.length > 0) {
      const cCreate = await request(port, 'POST', '/api/academics/courses', {
        course_code: `TST-${Date.now().toString().slice(-4)}`,
        course_name: 'Departmental Software Testing',
        department: 'Computer Science',
        credits: 3.0,
        academic_year: '2026-2027',
        semester_id: semRows[0].id
      }, adminToken);
      assert.strictEqual(cCreate.status, 201);
      createdCourseId = cCreate.body.data.id;
      assert.strictEqual(cCreate.body.data.academic_year, '2026-2027');
    }

    console.log('✅ All new feature, security, faculty, fees, contact, and department course tests passed!');
  } finally {
    if (createdStudentDbId) await request(port, 'DELETE', `/api/students/${createdStudentDbId}`, null, (await request(port, 'POST', '/api/auth/login', { email: 'admin@sms.edu', password: 'admin123' })).body.token);
    if (createdFacultyId) await pool.query('DELETE FROM faculty_members WHERE id = ?', [createdFacultyId]);
    if (createdFeeId) await pool.query('DELETE FROM programme_fees WHERE id = ?', [createdFeeId]);
    if (createdCourseId) await pool.query('DELETE FROM courses WHERE id = ?', [createdCourseId]);
    server.close();
    await pool.end();
  }
}

runTests().catch((err) => {
  console.error('❌ Test failed:', err);
  process.exit(1);
});
