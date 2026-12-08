const mysql = require('mysql2/promise');
const bcrypt = require('bcryptjs');
const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '..', '.env') });

// Create connection pool
const pool = mysql.createPool({
  host: process.env.DB_HOST || '127.0.0.1',
  port: process.env.DB_PORT ? Number(process.env.DB_PORT) : 3306,
  user: process.env.DB_USER || 'root',
  password: process.env.DB_PASSWORD || '',
  database: process.env.DB_NAME || 'student_management',
  waitForConnections: true,
  connectionLimit: 10,
  queueLimit: 0
});

const DEFAULT_ASSESSMENT_CONFIG = JSON.stringify({
  attendance: 10,
  class_test: 10,
  assignment: 10,
  midterm: 20,
  final: 50,
  practical_lab: 0
});

// Helper to safely add a column if missing
async function addColumnIfMissing(tableName, columnName, definition) {
  const [cols] = await pool.query(`DESCRIBE ${tableName}`);
  const existingCols = cols.map((c) => c.Field);
  if (!existingCols.includes(columnName)) {
    await pool.query(`ALTER TABLE ${tableName} ADD COLUMN ${columnName} ${definition}`);
  }
}

// Helper function to test DB connection and auto-initialize tables if needed
async function initializeDatabase() {
  try {
    const testConnection = await pool.getConnection();
    console.log('✅ Connected to MySQL database successfully!');
    testConnection.release();

    // 1. Users Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS users (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        password VARCHAR(255) NOT NULL,
        role VARCHAR(20) DEFAULT 'student',
        linked_student_id INT NULL,
        token_version INT NOT NULL DEFAULT 0,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await addColumnIfMissing('users', 'linked_student_id', 'INT NULL AFTER role');
    await addColumnIfMissing('users', 'token_version', 'INT NOT NULL DEFAULT 0 AFTER linked_student_id');

    await pool.query(`
      CREATE TABLE IF NOT EXISTS password_reset_requests (
        id BIGINT AUTO_INCREMENT PRIMARY KEY,
        user_id INT NOT NULL,
        code_hash VARCHAR(255) NOT NULL,
        attempts TINYINT UNSIGNED NOT NULL DEFAULT 0,
        expires_at DATETIME NOT NULL,
        used_at DATETIME NULL,
        request_ip VARCHAR(45) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        INDEX idx_password_reset_user_created (user_id, created_at),
        CONSTRAINT fk_password_reset_user FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
      )
    `);

    // 2. Students Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS students (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id VARCHAR(50) NOT NULL UNIQUE,
        first_name VARCHAR(100) NOT NULL,
        last_name VARCHAR(100) NOT NULL,
        name VARCHAR(200) DEFAULT '',
        email VARCHAR(150) NOT NULL UNIQUE,
        phone VARCHAR(30),
        department VARCHAR(100) NOT NULL,
        section VARCHAR(50) NOT NULL DEFAULT 'A',
        course VARCHAR(100) NOT NULL,
        program VARCHAR(150) NULL,
        batch VARCHAR(50) DEFAULT 'Batch-2026',
        year_of_study VARCHAR(20) NOT NULL,
        cgpa DECIMAL(3, 2) DEFAULT 0.00,
        address TEXT,
        enrollment_date DATE,
        status ENUM('Active', 'Inactive', 'Graduated', 'Suspended') DEFAULT 'Active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    await addColumnIfMissing('students', 'first_name', "VARCHAR(100) NOT NULL DEFAULT '' AFTER student_id");
    await addColumnIfMissing('students', 'last_name', "VARCHAR(100) NOT NULL DEFAULT '' AFTER first_name");
    await addColumnIfMissing('students', 'name', "VARCHAR(200) DEFAULT '' AFTER last_name");
    await addColumnIfMissing('students', 'section', "VARCHAR(50) NOT NULL DEFAULT 'A' AFTER department");
    await addColumnIfMissing('students', 'course', "VARCHAR(100) NOT NULL DEFAULT 'Computer Science' AFTER section");
    await addColumnIfMissing('students', 'program', 'VARCHAR(150) NULL AFTER course');
    await addColumnIfMissing('students', 'batch', "VARCHAR(50) DEFAULT 'Batch-2026' AFTER program");
    await addColumnIfMissing('students', 'year_of_study', "VARCHAR(20) NOT NULL DEFAULT '1st Year' AFTER batch");
    await addColumnIfMissing('students', 'cgpa', 'DECIMAL(3, 2) DEFAULT 0.00 AFTER year_of_study');
    await addColumnIfMissing('students', 'address', 'TEXT AFTER cgpa');
    await addColumnIfMissing('students', 'enrollment_date', 'DATE AFTER address');
    await addColumnIfMissing('students', 'status', "ENUM('Active', 'Inactive', 'Graduated', 'Suspended') DEFAULT 'Active' AFTER enrollment_date");

    // Backfill program & section if null/empty
    await pool.query("UPDATE students SET program = course WHERE program IS NULL OR program = ''");
    await pool.query("UPDATE students SET section = 'A' WHERE section IS NULL OR section = ''");
    await pool.query("UPDATE students SET name = TRIM(CONCAT(first_name, ' ', last_name)) WHERE name IS NULL OR name = ''");

    // 3. Academic Batches & Sessions Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS academic_batches (
        id INT AUTO_INCREMENT PRIMARY KEY,
        batch_name VARCHAR(100) NOT NULL,
        academic_session VARCHAR(50) NOT NULL,
        department VARCHAR(100) NOT NULL,
        program VARCHAR(150) NOT NULL,
        status ENUM('Active', 'Completed', 'Upcoming') DEFAULT 'Active',
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_batch_session_dept (batch_name, academic_session, department)
      )
    `);

    // 4. Semesters Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS semesters (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(100) NOT NULL,
        academic_year VARCHAR(50) NOT NULL,
        academic_session VARCHAR(50) NULL,
        start_date DATE,
        end_date DATE,
        status ENUM('Upcoming', 'Ongoing', 'Completed') DEFAULT 'Ongoing',
        description VARCHAR(255) NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);
    await addColumnIfMissing('semesters', 'academic_session', 'VARCHAR(50) NULL AFTER academic_year');
    await addColumnIfMissing('semesters', 'description', 'VARCHAR(255) NULL AFTER status');
    await pool.query("UPDATE semesters SET academic_session = academic_year WHERE academic_session IS NULL OR academic_session = ''");

    // 5. Courses Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS courses (
        id INT AUTO_INCREMENT PRIMARY KEY,
        course_code VARCHAR(50) NOT NULL,
        course_name VARCHAR(150) NOT NULL,
        department VARCHAR(100) NOT NULL,
        credits DECIMAL(3, 1) DEFAULT 3.0,
        academic_year VARCHAR(50) NULL,
        course_type ENUM('Core', 'Elective', 'Lab', 'Project', 'General') DEFAULT 'Core',
        semester_id INT,
        instructor_id INT NULL,
        instructor_name VARCHAR(120) NULL,
        session_name VARCHAR(50) NULL,
        batch_name VARCHAR(100) NULL,
        assessment_config JSON NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE SET NULL
      )
    `);
    await addColumnIfMissing('courses', 'academic_year', 'VARCHAR(50) NULL AFTER credits');
    await addColumnIfMissing('courses', 'course_type', "ENUM('Core', 'Elective', 'Lab', 'Project', 'General') DEFAULT 'Core' AFTER academic_year");
    await addColumnIfMissing('courses', 'instructor_id', 'INT NULL AFTER semester_id');
    await addColumnIfMissing('courses', 'instructor_name', 'VARCHAR(120) NULL AFTER instructor_id');
    await addColumnIfMissing('courses', 'session_name', 'VARCHAR(50) NULL AFTER instructor_name');
    await addColumnIfMissing('courses', 'batch_name', 'VARCHAR(100) NULL AFTER session_name');
    await addColumnIfMissing('courses', 'assessment_config', 'JSON NULL AFTER batch_name');
    await pool.query(`
      UPDATE courses c
      LEFT JOIN semesters s ON c.semester_id = s.id
      SET c.academic_year = COALESCE(NULLIF(c.academic_year, ''), NULLIF(c.session_name, ''), s.academic_year, '2025-2026')
      WHERE c.academic_year IS NULL OR c.academic_year = ''
    `);

    // Update courses unique index from global course_code to (course_code, semester_id) if old single-column index exists
    try {
      const [indexes] = await pool.query('SHOW INDEX FROM courses');
      const hasOldUnique = indexes.some((idx) => idx.Key_name === 'course_code' && idx.Non_unique === 0);
      if (hasOldUnique) {
        await pool.query('ALTER TABLE courses DROP INDEX course_code');
      }
      const hasCompositeUnique = indexes.some((idx) => idx.Key_name === 'unique_course_semester');
      if (!hasCompositeUnique) {
        await pool.query('ALTER TABLE courses ADD UNIQUE KEY unique_course_semester (course_code, semester_id)');
      }
    } catch (idxErr) {
      console.warn('Courses index migration note:', idxErr.message);
    }

    // Set default assessment_config where NULL
    await pool.query('UPDATE courses SET assessment_config = ? WHERE assessment_config IS NULL', [DEFAULT_ASSESSMENT_CONFIG]);

    // 6. Student Course Enrollments Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS student_course_enrollments (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        course_id INT NOT NULL,
        semester_id INT NOT NULL,
        status ENUM('Enrolled', 'Dropped', 'Completed') DEFAULT 'Enrolled',
        attempt_type ENUM('Regular', 'Retake', 'Improvement') DEFAULT 'Regular',
        grade_status ENUM('Normal', 'Incomplete', 'Withdrawn') DEFAULT 'Normal',
        enrolled_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        UNIQUE KEY unique_student_course_sem (student_id, course_id, semester_id),
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
        FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE
      )
    `);
    await addColumnIfMissing('student_course_enrollments', 'attempt_type', "ENUM('Regular', 'Retake', 'Improvement') DEFAULT 'Regular' AFTER status");
    await addColumnIfMissing('student_course_enrollments', 'grade_status', "ENUM('Normal', 'Incomplete', 'Withdrawn') DEFAULT 'Normal' AFTER attempt_type");

    // 7. Exam Marks Table (supports multiple assessment types + total)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS exam_marks (
        id INT AUTO_INCREMENT PRIMARY KEY,
        student_id INT NOT NULL,
        course_id INT NOT NULL,
        semester_id INT NOT NULL,
        exam_type ENUM('Attendance', 'Class Test', 'Assignment', 'Midterm', 'Final', 'Practical/Lab', 'Quiz', 'Total') DEFAULT 'Total',
        marks_obtained DECIMAL(5, 2) NOT NULL DEFAULT 0.00,
        total_marks DECIMAL(5, 2) NOT NULL DEFAULT 100.00,
        grade_letter VARCHAR(5) DEFAULT 'F',
        grade_point DECIMAL(3, 2) DEFAULT 0.00,
        is_incomplete BOOLEAN DEFAULT FALSE,
        attempt_type ENUM('Regular', 'Retake', 'Improvement') DEFAULT 'Regular',
        remarks VARCHAR(255),
        updated_by INT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
        UNIQUE KEY unique_student_course_sem_exam (student_id, course_id, semester_id, exam_type),
        FOREIGN KEY (student_id) REFERENCES students(id) ON DELETE CASCADE,
        FOREIGN KEY (course_id) REFERENCES courses(id) ON DELETE CASCADE,
        FOREIGN KEY (semester_id) REFERENCES semesters(id) ON DELETE CASCADE
      )
    `);
    // Ensure exam_type ENUM supports all new assessment types cleanly
    try {
      await pool.query(`
        ALTER TABLE exam_marks 
        MODIFY COLUMN exam_type ENUM('Attendance', 'Class Test', 'Assignment', 'Midterm', 'Final', 'Practical/Lab', 'Quiz', 'Total') DEFAULT 'Total'
      `);
    } catch (enumErr) {
      console.warn('exam_marks enum update note:', enumErr.message);
    }
    await addColumnIfMissing('exam_marks', 'is_incomplete', 'BOOLEAN DEFAULT FALSE AFTER grade_point');
    await addColumnIfMissing('exam_marks', 'attempt_type', "ENUM('Regular', 'Retake', 'Improvement') DEFAULT 'Regular' AFTER is_incomplete");
    await addColumnIfMissing('exam_marks', 'updated_by', 'INT NULL AFTER remarks');

    // 8. Configurable Grading Scales Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS grading_scales (
        id INT AUTO_INCREMENT PRIMARY KEY,
        grade_letter VARCHAR(10) NOT NULL UNIQUE,
        min_percentage DECIMAL(5, 2) NOT NULL,
        max_percentage DECIMAL(5, 2) NOT NULL,
        grade_point DECIMAL(3, 2) NOT NULL,
        remarks VARCHAR(100) DEFAULT '',
        is_passing BOOLEAN DEFAULT TRUE,
        sort_order INT DEFAULT 0
      )
    `);

    const [gsCount] = await pool.query('SELECT COUNT(*) as count FROM grading_scales');
    if (gsCount[0].count === 0) {
      await pool.query(`
        INSERT INTO grading_scales (grade_letter, min_percentage, max_percentage, grade_point, remarks, is_passing, sort_order) VALUES
        ('A+', 80.00, 100.00, 4.00, 'Outstanding', TRUE, 1),
        ('A',  75.00, 79.99,  3.75, 'Excellent', TRUE, 2),
        ('A-', 70.00, 74.99,  3.50, 'Very Good', TRUE, 3),
        ('B+', 65.00, 69.99,  3.25, 'Good', TRUE, 4),
        ('B',  60.00, 64.99,  3.00, 'Satisfactory', TRUE, 5),
        ('B-', 55.00, 59.99,  2.75, 'Above Average', TRUE, 6),
        ('C+', 50.00, 54.99,  2.50, 'Average', TRUE, 7),
        ('C',  45.00, 49.99,  2.25, 'Below Average', TRUE, 8),
        ('D',  40.00, 44.99,  2.00, 'Pass', TRUE, 9),
        ('F',  0.00,  39.99,  0.00, 'Fail', FALSE, 10)
      `);
      console.log('🌱 Seeded default configurable grading scale.');
    }

    // 9. Configurable Academic Policies Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS academic_policies (
        id INT AUTO_INCREMENT PRIMARY KEY,
        policy_key VARCHAR(100) NOT NULL UNIQUE,
        policy_value VARCHAR(255) NOT NULL,
        description VARCHAR(255)
      )
    `);

    const defaultPolicies = [
      ['university_name', 'Student Management System', 'Official system name shown on transcripts and report cards'],
      ['retake_policy', 'highest', 'How repeated/retake courses affect CGPA: highest, latest, or average'],
      ['include_failed_in_cgpa', 'true', 'Whether failed (F) courses are included in CGPA credit denominator (true/false)'],
      ['incomplete_grade_policy', 'exclude', 'How incomplete (I/IP) grades are treated in GPA: exclude or zero'],
      ['passing_percentage', '40', 'Minimum percentage required to pass a course']
    ];
    for (const [k, v, desc] of defaultPolicies) {
      await pool.query(
        'INSERT IGNORE INTO academic_policies (policy_key, policy_value, description) VALUES (?, ?, ?)',
        [k, v, desc]
      );
    }
    await pool.query(
      "UPDATE academic_policies SET policy_value = 'Student Management System' WHERE policy_key = 'university_name' AND policy_value = 'Sylhet University'"
    );

    // 10. Academic Audit Logs & Result History Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS academic_audit_logs (
        id INT AUTO_INCREMENT PRIMARY KEY,
        entity_type VARCHAR(50) NOT NULL,
        entity_id INT NULL,
        student_id INT NULL,
        course_id INT NULL,
        semester_id INT NULL,
        action VARCHAR(50) NOT NULL,
        old_value TEXT NULL,
        new_value TEXT NULL,
        performed_by_id INT NULL,
        performed_by_name VARCHAR(120),
        performed_by_role VARCHAR(30),
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP
      )
    `);

    // 11. Seed the legacy Teacher account if missing
    await pool.query(
      `UPDATE users SET email = 'teacher@sms.edu' WHERE email = 'teacher@sylhetuniversity.edu.bd'`
    );

    const salt = await bcrypt.genSalt(10);
    const teacherPass = await bcrypt.hash('teacher123', salt);

    await pool.query(
      `INSERT IGNORE INTO users (name, email, password, role) VALUES (?, ?, ?, ?)`,
      ['Prof. Dr. Rahman', 'teacher@sms.edu', teacherPass, 'teacher']
    );

    // 11b. Faculty Members Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS faculty_members (
        id INT AUTO_INCREMENT PRIMARY KEY,
        name VARCHAR(150) NOT NULL,
        designation VARCHAR(120) NOT NULL,
        department VARCHAR(100) NOT NULL,
        email VARCHAR(150) NOT NULL UNIQUE,
        phone VARCHAR(50) NULL,
        office_room VARCHAR(100) NULL,
        qualification VARCHAR(200) NULL,
        specialization VARCHAR(255) NULL,
        bio TEXT NULL,
        created_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    const [facultyCount] = await pool.query('SELECT COUNT(*) as count FROM faculty_members');
    if (facultyCount[0].count === 0) {
      await pool.query(`
        INSERT INTO faculty_members (name, designation, department, email, phone, office_room, qualification, specialization, bio) VALUES
        ('Dr. Aminul Islam', 'Professor & Department Chair', 'Computer Science', 'aminul.islam@sms-placeholder.edu', '+000-000-1001', 'Academic Building A, Room 301', 'Ph.D. in Computer Science', 'Artificial Intelligence & Distributed Systems', 'Leads undergraduate and graduate research in scalable machine learning architectures and distributed computing.'),
        ('Ms. Farhana Ahmed', 'Assistant Professor', 'Computer Science', 'farhana.ahmed@sms-placeholder.edu', '+000-000-1002', 'Academic Building A, Room 304', 'M.Sc. in Software Engineering', 'Software Architecture & Databases', 'Specializes in enterprise database systems, software verification, and web application engineering.'),
        ('Dr. Mahmudul Hasan', 'Associate Professor', 'Electrical Engineering', 'mahmudul.hasan@sms-placeholder.edu', '+000-000-2001', 'Engineering Block B, Room 202', 'Ph.D. in Electrical & Electronic Engineering', 'Power Systems & Renewable Energy', 'Focuses on smart grid automation, power electronics, and embedded control systems.'),
        ('Mr. Tariqul Alam', 'Lecturer', 'Electrical Engineering', 'tariqul.alam@sms-placeholder.edu', '+000-000-2002', 'Engineering Block B, Room 208', 'M.Sc. in VLSI & Microelectronics', 'VLSI Design & Signal Processing', 'Teaches digital logic design, microprocessor interfacing, and embedded signal processing.'),
        ('Dr. Nadia Karim', 'Professor', 'Business Administration', 'nadia.karim@sms-placeholder.edu', '+000-000-3001', 'Business Wing C, Room 105', 'Ph.D. in Finance & Economics', 'Corporate Finance & Strategic Management', 'Advises BBA and MBA cohorts on financial risk modeling, corporate governance, and capital markets.'),
        ('Mr. Kamrul Chowdhury', 'Assistant Professor', 'Business Administration', 'kamrul.chowdhury@sms-placeholder.edu', '+000-000-3002', 'Business Wing C, Room 109', 'MBA in Marketing & Analytics', 'Digital Marketing & Operations', 'Focuses on quantitative business analytics, supply chain optimization, and consumer strategy.'),
        ('Dr. Shafiqur Rahman', 'Associate Professor', 'Civil Engineering', 'shafiqur.rahman@sms-placeholder.edu', '+000-000-4001', 'Engineering Block D, Room 112', 'Ph.D. in Structural Engineering', 'Structural Mechanics & Sustainable Materials', 'Conducts structural resilience studies and supervises undergraduate civil infrastructure projects.'),
        ('Dr. Tasnim Sultana', 'Assistant Professor', 'Mathematics & Physics', 'tasnim.sultana@sms-placeholder.edu', '+000-000-5001', 'Science Complex E, Room 402', 'Ph.D. in Applied Mathematics', 'Numerical Analysis & Applied Physics', 'Teaches engineering mathematics, linear algebra, differential equations, and computational modeling.')
      `);
      console.log('🌱 Seeded initial faculty members.');
    }

    // 11c. Programme Fees Table & Fee Guidelines Table
    await pool.query(`
      CREATE TABLE IF NOT EXISTS programme_fees (
        id INT AUTO_INCREMENT PRIMARY KEY,
        programme_name VARCHAR(150) NOT NULL UNIQUE,
        department VARCHAR(100) NOT NULL,
        total_credits DECIMAL(5, 1) NOT NULL DEFAULT 140.0,
        per_credit_fee DECIMAL(10, 2) NOT NULL DEFAULT 2500.00,
        duration_months INT NOT NULL DEFAULT 48,
        admission_fee DECIMAL(10, 2) NOT NULL DEFAULT 15000.00,
        registration_fee DECIMAL(10, 2) NOT NULL DEFAULT 5000.00,
        campus_activities_monthly DECIMAL(10, 2) NOT NULL DEFAULT 500.00,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    const [feeCount] = await pool.query('SELECT COUNT(*) as count FROM programme_fees');
    if (feeCount[0].count === 0) {
      await pool.query(`
        INSERT INTO programme_fees (programme_name, department, total_credits, per_credit_fee, duration_months, admission_fee, registration_fee, campus_activities_monthly) VALUES
        ('B.Sc. in Computer Science & Engineering', 'Computer Science', 144.0, 2800.00, 48, 15000.00, 5000.00, 600.00),
        ('B.Sc. in Electrical & Electronic Engineering', 'Electrical Engineering', 148.0, 2700.00, 48, 15000.00, 5000.00, 600.00),
        ('B.Sc. in Civil Engineering', 'Civil Engineering', 150.0, 2600.00, 48, 14000.00, 5000.00, 550.00),
        ('Bachelor of Business Administration (BBA)', 'Business Administration', 126.0, 2400.00, 48, 12000.00, 4500.00, 500.00),
        ('B.Sc. in Mathematics & Physics', 'Mathematics & Physics', 132.0, 2200.00, 48, 12000.00, 4500.00, 500.00)
      `);
      console.log('🌱 Seeded initial programme fee structures.');
    }

    await pool.query(`
      CREATE TABLE IF NOT EXISTS fee_guidelines (
        id INT AUTO_INCREMENT PRIMARY KEY,
        section_key VARCHAR(50) NOT NULL UNIQUE,
        title VARCHAR(150) NOT NULL,
        content_json JSON NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    const [guidelineCount] = await pool.query('SELECT COUNT(*) as count FROM fee_guidelines');
    if (guidelineCount[0].count === 0) {
      const defaultInstructions = {
        methods: [
          'Online Student Portal Payment (Debit/Credit Card & Net Banking)',
          'Authorized Bank Counter Deposit (Account Payee Slip)',
          'Verified Mobile Financial Services (MFS) Bill Pay'
        ],
        procedure: [
          'Verify your Student ID, Department, and current semester credit load before initiating payment.',
          'Select the fee category (Admission, Registration, Monthly Campus Activities, or Monthly Credit Installment).',
          'Enter your exact Student ID as the payment reference number.',
          'Retain the transaction ID or stamped bank deposit slip and submit receipt details to the Accounts Office if paying offline.'
        ],
        account_details: [
          { label: 'Account Name', value: 'Student Management System — Fee Collection Account (Placeholder)' },
          { label: 'Bank Name', value: '[Designated Partner Bank Placeholder]' },
          { label: 'Account Number', value: 'XXXX-XXXX-XXXX-0000' },
          { label: 'Branch / Routing', value: '[Main Campus Branch • Routing #000000000]' }
        ]
      };
      const defaultPolicy = {
        deadlines: 'Admission and Registration fees must be cleared prior to course enrollment. Monthly campus activity fees and monthly credit fee installments are due by the 10th day of each calendar month.',
        installment_rules: 'Credit fees are calculated strictly on the credit-hour system (Total Programme Credits × Per-Credit Fee) and divided into equal monthly installments across the programme duration. Additional retake or extra credits are billed per credit.',
        late_payment: 'A 7-day grace period applies after the monthly due date. Payments received after the grace period incur a late administrative surcharge as set by the finance office, and unpaid dues may hold exam admit cards or official transcripts.',
        refund_policy: 'One-time Admission and Registration fees are non-refundable after enrollment confirmation. Credit fees for officially dropped courses are eligible for pro-rata adjustment or refund within the designated add/drop window.'
      };
      await pool.query(
        'INSERT INTO fee_guidelines (section_key, title, content_json) VALUES (?, ?, ?), (?, ?, ?)',
        [
          'payment_instructions', 'Payment Instructions', JSON.stringify(defaultInstructions),
          'payment_policy', 'Payment Policy', JSON.stringify(defaultPolicy)
        ]
      );
    }

    // 11d. Contact Info Table (Editable Placeholder Details)
    await pool.query(`
      CREATE TABLE IF NOT EXISTS contact_info (
        id INT AUTO_INCREMENT PRIMARY KEY,
        config_key VARCHAR(50) NOT NULL UNIQUE,
        data_json JSON NOT NULL,
        updated_at TIMESTAMP DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP
      )
    `);

    const [contactCount] = await pool.query('SELECT COUNT(*) as count FROM contact_info');
    if (contactCount[0].count === 0) {
      const defaultContact = {
        intro_text: "We're here to help you with your academic journey.",
        mailing_address: {
          organization: 'Student Management System — Central Academic Office',
          street: '[Campus Road / Academic Building Placeholder, Block A]',
          city_postal: '[City Name, Postal Code 0000, Country]',
          office_hours: 'Sunday – Thursday, 9:00 AM – 5:00 PM'
        },
        admissions_general: {
          admissions_email: 'admissions@sms-placeholder.edu',
          admissions_phone: '+000-000-0100',
          general_email: 'info@sms-placeholder.edu',
          general_phone: '+000-000-0199',
          desk_note: 'Admissions & Student Support Desk (Placeholder — update with official details)'
        },
        departmental_contacts: [
          { department: 'Computer Science', email: 'cse.office@sms-placeholder.edu', phone: '+000-000-1000', office: 'Academic Building A, Floor 3' },
          { department: 'Electrical Engineering', email: 'eee.office@sms-placeholder.edu', phone: '+000-000-2000', office: 'Engineering Block B, Floor 2' },
          { department: 'Business Administration', email: 'bba.office@sms-placeholder.edu', phone: '+000-000-3000', office: 'Business Wing C, Floor 1' },
          { department: 'Civil Engineering', email: 'ce.office@sms-placeholder.edu', phone: '+000-000-4000', office: 'Engineering Block D, Floor 1' },
          { department: 'Mathematics & Physics', email: 'mathphys.office@sms-placeholder.edu', phone: '+000-000-5000', office: 'Science Complex E, Floor 4' },
          { department: 'Arts & Humanities', email: 'arts.office@sms-placeholder.edu', phone: '+000-000-6000', office: 'Humanities Wing F, Floor 2' }
        ]
      };
      await pool.query(
        'INSERT INTO contact_info (config_key, data_json) VALUES (?, ?)',
        ['main', JSON.stringify(defaultContact)]
      );
    }

    // Link existing student users to matching student records by email
    await pool.query(`
      UPDATE users u
      JOIN students s ON LOWER(u.email) = LOWER(s.email)
      SET u.linked_student_id = s.id
      WHERE u.role = 'student' AND u.linked_student_id IS NULL
    `);

    // 12. Seed sample batch if empty
    const [batchRows] = await pool.query('SELECT COUNT(*) as count FROM academic_batches');
    if (batchRows[0].count === 0) {
      await pool.query(`
        INSERT INTO academic_batches (batch_name, academic_session, department, program, status) VALUES
        ('Batch-2026', '2025-2026', 'Computer Science', 'B.Sc. Computer Science', 'Active'),
        ('Batch-2025', '2024-2025', 'Computer Science', 'B.Sc. Computer Science', 'Active'),
        ('Batch-2026', '2025-2026', 'Business Administration', 'BBA Finance', 'Active'),
        ('Batch-2026', '2025-2026', 'Electrical Engineering', 'B.Sc. Electronics', 'Active')
      `);
    }

    // Assign sample teacher to existing courses that have no instructor yet
    const [teacherUsers] = await pool.query("SELECT id, name FROM users WHERE role = 'teacher' LIMIT 1");
    if (teacherUsers.length > 0) {
      await pool.query(
        'UPDATE courses SET instructor_id = ?, instructor_name = ? WHERE instructor_id IS NULL',
        [teacherUsers[0].id, teacherUsers[0].name]
      );
    }

    // Seed sample students if students table is empty
    const [rows] = await pool.query('SELECT COUNT(*) as count FROM students');
    if (rows[0].count === 0) {
      await pool.query(`
        INSERT INTO students (student_id, first_name, last_name, name, email, phone, department, course, program, batch, year_of_study, cgpa, address, enrollment_date, status)
        VALUES 
        ('STU-1001', 'Alex', 'Johnson', 'Alex Johnson', 'alex.j@example.com', '+1-555-0101', 'Computer Science', 'B.Sc. Software Engineering', 'B.Sc. Software Engineering', 'Batch-2026', '3rd Year', 3.85, '123 Campus Way, Tech City', '2023-09-01', 'Active'),
        ('STU-1002', 'Sophia', 'Martinez', 'Sophia Martinez', 'sophia.m@example.com', '+1-555-0102', 'Business Administration', 'BBA Finance', 'BBA Finance', 'Batch-2026', '2nd Year', 3.65, '45 Elm Street, Westville', '2024-09-01', 'Active'),
        ('STU-1003', 'Liam', 'Chen', 'Liam Chen', 'liam.c@example.com', '+1-555-0103', 'Electrical Engineering', 'B.Sc. Electronics', 'B.Sc. Electronics', 'Batch-2025', '4th Year', 3.92, '789 Innovation Ave, North Hall', '2022-09-01', 'Active')
      `);
      console.log('🌱 Seeded sample students into the database.');
    }

    // Seed sample academic semesters & courses if semesters table is empty
    const [semRows] = await pool.query('SELECT COUNT(*) as count FROM semesters');
    if (semRows[0].count === 0) {
      const [sem1Result] = await pool.query(`
        INSERT INTO semesters (name, academic_year, academic_session, start_date, end_date, status)
        VALUES ('Spring Semester', '2025-2026', '2025-2026', '2026-01-01', '2026-06-30', 'Ongoing')
      `);
      const [sem2Result] = await pool.query(`
        INSERT INTO semesters (name, academic_year, academic_session, start_date, end_date, status)
        VALUES ('Summer Semester', '2025-2026', '2025-2026', '2026-07-01', '2026-12-31', 'Upcoming')
      `);

      const sem1Id = sem1Result.insertId;
      const sem2Id = sem2Result.insertId;
      const tId = teacherUsers[0]?.id || null;
      const tName = teacherUsers[0]?.name || 'Prof. Dr. Rahman';

      await pool.query(`
        INSERT INTO courses (course_code, course_name, department, credits, course_type, semester_id, instructor_id, instructor_name, session_name, assessment_config) VALUES
        ('CSE-101', 'Introduction to Programming', 'Computer Science', 3.0, 'Core', ?, ?, ?, '2025-2026', ?),
        ('CSE-102', 'Data Structures & Algorithms', 'Computer Science', 4.0, 'Core', ?, ?, ?, '2025-2026', ?),
        ('MTH-101', 'Engineering Mathematics I', 'Computer Science', 3.0, 'Core', ?, ?, ?, '2025-2026', ?),
        ('ENG-101', 'Technical Writing & Communication', 'Computer Science', 2.0, 'General', ?, ?, ?, '2025-2026', ?),
        ('CSE-201', 'Database Management Systems', 'Computer Science', 3.0, 'Core', ?, ?, ?, '2025-2026', ?),
        ('CSE-202', 'Object Oriented Programming Lab', 'Computer Science', 1.5, 'Lab', ?, ?, ?, '2025-2026', ?)
      `, [
        sem1Id, tId, tName, DEFAULT_ASSESSMENT_CONFIG,
        sem1Id, tId, tName, DEFAULT_ASSESSMENT_CONFIG,
        sem1Id, tId, tName, DEFAULT_ASSESSMENT_CONFIG,
        sem1Id, tId, tName, DEFAULT_ASSESSMENT_CONFIG,
        sem2Id, tId, tName, DEFAULT_ASSESSMENT_CONFIG,
        sem2Id, tId, tName, JSON.stringify({ attendance: 10, class_test: 0, assignment: 20, midterm: 20, final: 20, practical_lab: 30 })
      ]);
      console.log('🌱 Seeded sample academic semesters and courses.');
    }
  } catch (err) {
    console.error('⚠️ MySQL Connection / Init Error:', err.message);
    console.error('👉 Please ensure MySQL is running and your DB_PASSWORD in backend/.env is correct.');
  }
}

module.exports = { pool, initializeDatabase, DEFAULT_ASSESSMENT_CONFIG };
