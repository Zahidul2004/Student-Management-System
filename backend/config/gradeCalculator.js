const { pool } = require('./db');

const DEFAULT_SCALE = [
  { grade_letter: 'A+', min_percentage: 80, max_percentage: 100, grade_point: 4.00, remarks: 'Outstanding', is_passing: true },
  { grade_letter: 'A',  min_percentage: 75, max_percentage: 79.99, grade_point: 3.75, remarks: 'Excellent', is_passing: true },
  { grade_letter: 'A-', min_percentage: 70, max_percentage: 74.99, grade_point: 3.50, remarks: 'Very Good', is_passing: true },
  { grade_letter: 'B+', min_percentage: 65, max_percentage: 69.99, grade_point: 3.25, remarks: 'Good', is_passing: true },
  { grade_letter: 'B',  min_percentage: 60, max_percentage: 64.99, grade_point: 3.00, remarks: 'Satisfactory', is_passing: true },
  { grade_letter: 'B-', min_percentage: 55, max_percentage: 59.99, grade_point: 2.75, remarks: 'Above Average', is_passing: true },
  { grade_letter: 'C+', min_percentage: 50, max_percentage: 54.99, grade_point: 2.50, remarks: 'Average', is_passing: true },
  { grade_letter: 'C',  min_percentage: 45, max_percentage: 49.99, grade_point: 2.25, remarks: 'Below Average', is_passing: true },
  { grade_letter: 'D',  min_percentage: 40, max_percentage: 44.99, grade_point: 2.00, remarks: 'Pass', is_passing: true },
  { grade_letter: 'F',  min_percentage: 0,  max_percentage: 39.99, grade_point: 0.00, remarks: 'Fail', is_passing: false }
];

const DEFAULT_POLICIES = {
  university_name: 'Student Management System',
  retake_policy: 'highest', // 'highest' | 'latest' | 'average'
  include_failed_in_cgpa: 'true', // 'true' | 'false'
  incomplete_grade_policy: 'exclude', // 'exclude' | 'zero'
  passing_percentage: '40'
};

/**
 * Pure grading lookup against an array of scale tiers.
 */
function calculateGradeWithScale(marksObtained, totalMarks = 100, scaleRows = DEFAULT_SCALE, isIncomplete = false) {
  if (isIncomplete) {
    return { grade_letter: 'I', grade_point: 0.00, remarks: 'Incomplete', is_passing: false };
  }

  const maxTotal = Number(totalMarks) > 0 ? Number(totalMarks) : 100;
  const obtained = Math.max(0, Number(marksObtained) || 0);
  const percentage = Math.min(100, (obtained / maxTotal) * 100);

  const sorted = [...scaleRows].sort((a, b) => Number(b.min_percentage) - Number(a.min_percentage));
  for (const tier of sorted) {
    if (percentage >= Number(tier.min_percentage)) {
      return {
        grade_letter: tier.grade_letter,
        grade_point: Number(Number(tier.grade_point).toFixed(2)),
        remarks: tier.remarks || '',
        is_passing: Boolean(tier.is_passing)
      };
    }
  }

  const lowest = sorted[sorted.length - 1] || DEFAULT_SCALE[DEFAULT_SCALE.length - 1];
  return {
    grade_letter: lowest.grade_letter,
    grade_point: Number(Number(lowest.grade_point).toFixed(2)),
    remarks: lowest.remarks || 'Fail',
    is_passing: Boolean(lowest.is_passing)
  };
}

// Synchronous fallback export for backward compatibility
function calculateGrade(marksObtained, totalMarks = 100) {
  return calculateGradeWithScale(marksObtained, totalMarks, DEFAULT_SCALE, false);
}

/**
 * Pure SGPA calculator:
 * SGPA = Sum of (Course Credit * Grade Point) / Total Semester Credits
 * Handles Incomplete ('I' / 'IP') and Failed ('F') courses according to policies.
 */
function computeSGPA(courses, policies = DEFAULT_POLICIES) {
  let totalPoints = 0;
  let totalCredits = 0;
  let creditsEarned = 0;
  let creditsAttempted = 0;

  const incompletePolicy = policies.incomplete_grade_policy || 'exclude';
  const includeFailed = String(policies.include_failed_in_cgpa ?? 'true') === 'true';

  for (const c of courses) {
    const credits = Number(c.credits) || 0;
    if (credits <= 0) continue;

    const letter = (c.grade_letter || '').toUpperCase();
    const gp = Number(c.grade_point) || 0;
    const isIncomplete = Boolean(c.is_incomplete) || letter === 'I' || letter === 'IP';
    const isWithdrawn = letter === 'W';

    if (isWithdrawn) continue;

    creditsAttempted += credits;

    if (isIncomplete) {
      if (incompletePolicy === 'zero') {
        totalCredits += credits;
        totalPoints += 0;
      }
      // If 'exclude', skip from SGPA denominator until completed
      continue;
    }

    if (letter === 'F') {
      if (includeFailed) {
        totalCredits += credits;
        totalPoints += 0;
      }
      continue;
    }

    // Passed course
    creditsEarned += credits;
    totalCredits += credits;
    totalPoints += credits * gp;
  }

  const sgpa = totalCredits > 0 ? Number((totalPoints / totalCredits).toFixed(2)) : 0.00;
  return {
    sgpa: sgpa.toFixed(2),
    credits_attempted: creditsAttempted.toFixed(1),
    credits_earned: creditsEarned.toFixed(1),
    applicable_credits: totalCredits.toFixed(1),
    weighted_points: totalPoints
  };
}

/**
 * Pure CGPA calculator across all course attempts with retake/failed/incomplete policies.
 * Each item: { course_code, semester_id, credits, grade_letter, grade_point, is_incomplete, attempt_type }
 */
function computeCGPA(allCourseAttempts, policies = DEFAULT_POLICIES) {
  const retakePolicy = policies.retake_policy || 'highest'; // 'highest' | 'latest' | 'average'
  const incompletePolicy = policies.incomplete_grade_policy || 'exclude';
  const includeFailed = String(policies.include_failed_in_cgpa ?? 'true') === 'true';

  // Group attempts by normalized course_code so retakes/repeated courses are resolved per university policy
  const byCourse = new Map();
  for (const attempt of allCourseAttempts) {
    const code = (attempt.course_code || String(attempt.course_id)).toUpperCase().trim();
    const letter = (attempt.grade_letter || '').toUpperCase();
    if (letter === 'W') continue;

    const isIncomplete = Boolean(attempt.is_incomplete) || letter === 'I' || letter === 'IP';
    if (isIncomplete && incompletePolicy === 'exclude') {
      continue;
    }

    if (!byCourse.has(code)) byCourse.set(code, []);
    byCourse.get(code).push({
      ...attempt,
      isIncomplete,
      gp: isIncomplete ? 0 : (Number(attempt.grade_point) || 0),
      credits: Number(attempt.credits) || 0
    });
  }

  let totalWeightedPoints = 0;
  let totalApplicableCredits = 0;
  let totalCreditsAttempted = 0;
  let totalCreditsEarned = 0;

  for (const attempts of byCourse.values()) {
    if (attempts.length === 0) continue;

    // Total attempted includes all non-withdrawn attempts or unique courses
    const latestAttempt = attempts[attempts.length - 1];
    let resolvedGP = latestAttempt.gp;
    let resolvedLetter = (latestAttempt.grade_letter || '').toUpperCase();
    const credits = latestAttempt.credits;

    if (attempts.length > 1) {
      if (retakePolicy === 'highest') {
        const best = attempts.reduce((prev, cur) => (cur.gp >= prev.gp ? cur : prev), attempts[0]);
        resolvedGP = best.gp;
        resolvedLetter = (best.grade_letter || '').toUpperCase();
      } else if (retakePolicy === 'average') {
        const avg = attempts.reduce((sum, a) => sum + a.gp, 0) / attempts.length;
        resolvedGP = Number(avg.toFixed(2));
        resolvedLetter = resolvedGP > 0 ? 'AVG' : 'F';
      } else {
        // 'latest'
        resolvedGP = latestAttempt.gp;
        resolvedLetter = (latestAttempt.grade_letter || '').toUpperCase();
      }
    }

    if (credits <= 0) continue;
    totalCreditsAttempted += credits;

    if (resolvedLetter === 'F' || resolvedGP === 0) {
      if (resolvedLetter !== 'F' && resolvedGP > 0) {
        totalCreditsEarned += credits;
        totalApplicableCredits += credits;
        totalWeightedPoints += credits * resolvedGP;
      } else if (includeFailed) {
        totalApplicableCredits += credits;
        totalWeightedPoints += 0;
      }
    } else {
      totalCreditsEarned += credits;
      totalApplicableCredits += credits;
      totalWeightedPoints += credits * resolvedGP;
    }
  }

  const cgpa = totalApplicableCredits > 0 ? Number((totalWeightedPoints / totalApplicableCredits).toFixed(2)) : 0.00;
  return {
    cgpa: cgpa.toFixed(2),
    total_credits_attempted: totalCreditsAttempted.toFixed(1),
    total_credits_earned: totalCreditsEarned.toFixed(1),
    total_applicable_credits: totalApplicableCredits.toFixed(1)
  };
}

async function getGradingScaleFromDB() {
  const [rows] = await pool.query('SELECT * FROM grading_scales ORDER BY min_percentage DESC');
  return rows.length > 0 ? rows : DEFAULT_SCALE;
}

async function getAcademicPoliciesFromDB() {
  const [rows] = await pool.query('SELECT policy_key, policy_value FROM academic_policies');
  const map = { ...DEFAULT_POLICIES };
  for (const r of rows) {
    map[r.policy_key] = r.policy_value;
  }
  return map;
}

/**
 * Full database-backed SGPA/CGPA/Transcript computation for a student.
 */
async function calculateStudentAcademicSummary(studentId) {
  const [students] = await pool.query('SELECT * FROM students WHERE id = ?', [studentId]);
  if (students.length === 0) return null;
  const student = students[0];

  const policies = await getAcademicPoliciesFromDB();

  // Semesters where student has enrollments or marks
  const [semesterRecords] = await pool.query(
    `SELECT DISTINCT s.id, s.name, s.academic_year, s.academic_session, s.start_date, s.end_date, s.status
     FROM semesters s
     JOIN student_course_enrollments e ON e.semester_id = s.id AND e.student_id = ?
     ORDER BY s.start_date ASC, s.id ASC`,
    [studentId]
  );

  const semestersData = [];
  const allCourseAttempts = [];

  for (const sem of semesterRecords) {
    const [courses] = await pool.query(
      `SELECT 
         c.id as course_id,
         c.course_code,
         c.course_name,
         c.credits,
         c.course_type,
         c.department,
         c.instructor_name,
         c.assessment_config,
         e.attempt_type,
         e.grade_status,
         m.marks_obtained,
         m.total_marks,
         m.grade_letter,
         m.grade_point,
         m.is_incomplete,
         m.remarks
       FROM courses c
       JOIN student_course_enrollments e ON (e.course_id = c.id AND e.student_id = ? AND e.semester_id = ?)
       LEFT JOIN exam_marks m ON (m.student_id = ? AND m.course_id = c.id AND m.semester_id = ? AND m.exam_type = 'Total')
       WHERE e.status != 'Dropped'
       ORDER BY c.course_code ASC`,
      [studentId, sem.id, studentId, sem.id]
    );

    // Fetch component marks for this student & semester
    const [componentMarks] = await pool.query(
      `SELECT course_id, exam_type, marks_obtained, total_marks
       FROM exam_marks
       WHERE student_id = ? AND semester_id = ? AND exam_type != 'Total'`,
      [studentId, sem.id]
    );

    const componentsByCourse = new Map();
    for (const cm of componentMarks) {
      if (!componentsByCourse.has(cm.course_id)) componentsByCourse.set(cm.course_id, {});
      componentsByCourse.get(cm.course_id)[cm.exam_type] = {
        obtained: Number(cm.marks_obtained),
        total: Number(cm.total_marks)
      };
    }

    const courseList = courses.map((c) => {
      const isIncomplete = Boolean(c.is_incomplete) || c.grade_status === 'Incomplete' || !c.grade_letter;
      const letter = c.grade_status === 'Withdrawn'
        ? 'W'
        : c.grade_status === 'Incomplete' || c.is_incomplete
        ? 'I'
        : c.grade_letter || 'IP';

      const gp = (letter === 'I' || letter === 'IP' || letter === 'W') ? 0.00 : Number(c.grade_point || 0);

      const courseObj = {
        course_id: c.course_id,
        course_code: c.course_code,
        course_name: c.course_name,
        credits: Number(c.credits) || 3.0,
        course_type: c.course_type || 'Core',
        department: c.department,
        instructor_name: c.instructor_name || 'TBA',
        attempt_type: c.attempt_type || 'Regular',
        grade_status: c.grade_status || 'Normal',
        is_incomplete: isIncomplete,
        marks_obtained: c.marks_obtained !== null && c.marks_obtained !== undefined ? Number(c.marks_obtained) : null,
        total_marks: c.total_marks !== null && c.total_marks !== undefined ? Number(c.total_marks) : 100,
        grade_letter: letter,
        grade_point: gp.toFixed(2),
        remarks: c.remarks || '',
        assessments: componentsByCourse.get(c.course_id) || {}
      };

      allCourseAttempts.push({
        ...courseObj,
        semester_id: sem.id
      });

      return courseObj;
    });

    const semSummary = computeSGPA(courseList, policies);

    semestersData.push({
      semester_id: sem.id,
      semester_name: sem.name,
      academic_year: sem.academic_year,
      academic_session: sem.academic_session || sem.academic_year,
      start_date: sem.start_date,
      end_date: sem.end_date,
      status: sem.status,
      credits_attempted: semSummary.credits_attempted,
      credits_earned: semSummary.credits_earned,
      sgpa: semSummary.sgpa,
      courses: courseList
    });
  }

  const cumulative = computeCGPA(allCourseAttempts, policies);
  const cgpaNum = parseFloat(cumulative.cgpa);

  let academicStanding = 'Good Standing';
  if (cgpaNum >= 3.75 && parseFloat(cumulative.total_credits_earned) > 0) {
    academicStanding = "Dean's Honor List";
  } else if (cgpaNum < 2.00 && parseFloat(cumulative.total_credits_attempted) > 0) {
    academicStanding = 'Academic Probation';
  } else if (parseFloat(cumulative.total_credits_attempted) === 0) {
    academicStanding = 'Enrolled';
  }

  // Sync calculated CGPA back to students table if records exist
  if (allCourseAttempts.length > 0) {
    await pool.query('UPDATE students SET cgpa = ? WHERE id = ?', [cumulative.cgpa, studentId]);
  }

  const scaleRows = await getGradingScaleFromDB();

  return {
    student: {
      id: student.id,
      student_id: student.student_id,
      name: `${student.first_name} ${student.last_name}`.trim(),
      first_name: student.first_name,
      last_name: student.last_name,
      email: student.email,
      department: student.department,
      course: student.course,
      program: student.program || student.course,
      batch: student.batch || 'Batch-2026',
      year_of_study: student.year_of_study,
      enrollment_date: student.enrollment_date,
      status: student.status
    },
    transcript_meta: {
      issue_date: new Date().toLocaleDateString('en-US', { year: 'numeric', month: 'long', day: 'numeric' }),
      transcript_id: `TR-${student.student_id}-${new Date().getFullYear()}`,
      institution: policies.university_name || 'Student Management System',
      cumulative_credits_attempted: cumulative.total_credits_attempted,
      cumulative_credits_earned: cumulative.total_credits_earned,
      total_applicable_credits: cumulative.total_applicable_credits,
      cgpa: allCourseAttempts.length > 0 ? cumulative.cgpa : Number(student.cgpa || 0).toFixed(2),
      academic_standing: academicStanding,
      retake_policy: policies.retake_policy,
      include_failed_in_cgpa: policies.include_failed_in_cgpa,
      incomplete_grade_policy: policies.incomplete_grade_policy
    },
    semesters: semestersData,
    grading_scale: scaleRows
  };
}

module.exports = {
  DEFAULT_SCALE,
  DEFAULT_POLICIES,
  calculateGrade,
  calculateGradeWithScale,
  computeSGPA,
  computeCGPA,
  getGradingScaleFromDB,
  getAcademicPoliciesFromDB,
  calculateStudentAcademicSummary
};
