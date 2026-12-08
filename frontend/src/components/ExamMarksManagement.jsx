import React, { useState, useEffect, useCallback } from 'react';
import { 
  Award, 
  Save, 
  FileText, 
  Layers, 
  HelpCircle, 
  TrendingUp, 
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { examAPI, academicAPI } from '../services/api';

export default function ExamMarksManagement({ showNotification, onOpenTranscriptModal }) {
  const [semesters, setSemesters] = useState([]);
  const [courses, setCourses] = useState([]);
  const [selectedSemester, setSelectedSemester] = useState('');
  const [selectedCourse, setSelectedCourse] = useState('');
  const [examType, setExamType] = useState('Total');

  // Marks data sheet
  const [marksSheet, setMarksSheet] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);

  // Statistics
  const [classStats, setClassStats] = useState({
    highest: 0,
    lowest: 0,
    average: 0,
    passRate: 0
  });

  // Fetch initial semesters
  useEffect(() => {
    async function loadSemesters() {
      try {
        const res = await academicAPI.getSemesters();
        setSemesters(res.data || []);
        if (res.data?.length > 0) {
          setSelectedSemester(String(res.data[0].id));
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadSemesters();
  }, []);

  // Fetch courses when selectedSemester changes
  useEffect(() => {
    async function loadCourses() {
      if (!selectedSemester) return;
      try {
        const res = await academicAPI.getCourses({ semester_id: selectedSemester });
        setCourses(res.data || []);
        if (res.data?.length > 0) {
          setSelectedCourse(String(res.data[0].id));
        } else {
          setSelectedCourse('');
          setMarksSheet([]);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadCourses();
  }, [selectedSemester]);

  // Calculate realtime Grade Letter and Point based on percentage
  const getGradeInfo = (obtained, total = 100) => {
    const p = (parseFloat(obtained) / parseFloat(total)) * 100;
    if (isNaN(p)) return { letter: '-', point: '0.00' };
    if (p >= 80) return { letter: 'A+', point: '4.00' };
    if (p >= 75) return { letter: 'A', point: '3.75' };
    if (p >= 70) return { letter: 'A-', point: '3.50' };
    if (p >= 65) return { letter: 'B+', point: '3.25' };
    if (p >= 60) return { letter: 'B', point: '3.00' };
    if (p >= 55) return { letter: 'B-', point: '2.75' };
    if (p >= 50) return { letter: 'C+', point: '2.50' };
    if (p >= 40) return { letter: 'D', point: '2.00' };
    return { letter: 'F', point: '0.00' };
  };

  // Fetch Marks sheet
  const fetchMarks = useCallback(async () => {
    if (!selectedSemester || !selectedCourse) return;
    setLoading(true);
    try {
      const res = await examAPI.getMarks({
        semester_id: selectedSemester,
        course_id: selectedCourse,
        exam_type: examType
      });

      const formatted = (res.data || []).map((row) => ({
        ...row,
        marks_obtained: row.marks_obtained !== null ? row.marks_obtained : '',
        total_marks: row.total_marks || 100,
        grade_letter: row.grade_letter || '-',
        grade_point: row.grade_point || '0.00'
      }));

      setMarksSheet(formatted);
      computeStats(formatted);
    } catch (err) {
      console.error(err);
      showNotification('Failed to fetch marks sheet', 'error');
    } finally {
      setLoading(false);
    }
  }, [selectedSemester, selectedCourse, examType, showNotification]);

  useEffect(() => {
    fetchMarks();
  }, [fetchMarks]);

  // Compute Class Stats
  const computeStats = (data) => {
    const scores = data
      .map((d) => parseFloat(d.marks_obtained))
      .filter((n) => !isNaN(n) && n >= 0);

    if (scores.length === 0) {
      setClassStats({ highest: 0, lowest: 0, average: 0, passRate: 0 });
      return;
    }

    const highest = Math.max(...scores);
    const lowest = Math.min(...scores);
    const sum = scores.reduce((a, b) => a + b, 0);
    const avg = (sum / scores.length).toFixed(1);
    const passed = scores.filter((s) => s >= 40).length;
    const passRate = ((passed / scores.length) * 100).toFixed(0);

    setClassStats({
      highest,
      lowest,
      average: avg,
      passRate: `${passRate}%`
    });
  };

  // Handle Input change in marks cell
  const handleMarkChange = (index, value) => {
    const updated = [...marksSheet];
    const val = value === '' ? '' : Math.min(100, Math.max(0, parseFloat(value) || 0));
    updated[index].marks_obtained = val;

    const { letter, point } = getGradeInfo(val, updated[index].total_marks);
    updated[index].grade_letter = letter;
    updated[index].grade_point = point;

    setMarksSheet(updated);
    computeStats(updated);
  };

  // Handle remarks change
  const handleRemarksChange = (index, value) => {
    const updated = [...marksSheet];
    updated[index].remarks = value;
    setMarksSheet(updated);
  };

  // Save all marks batch
  const handleSaveMarks = async () => {
    setSaving(true);
    try {
      const payload = {
        semester_id: selectedSemester,
        course_id: selectedCourse,
        exam_type: examType,
        total_marks: 100,
        marks_data: marksSheet.map((m) => ({
          student_id: m.student_id,
          marks_obtained: m.marks_obtained !== '' ? parseFloat(m.marks_obtained) : 0,
          remarks: m.remarks || ''
        }))
      };

      await examAPI.saveMarksBatch(payload);
      showNotification('Grades and marks saved & CGPA updated successfully!');
      fetchMarks();
    } catch (err) {
      showNotification(err.message || 'Failed to save marks', 'error');
    } finally {
      setSaving(false);
    }
  };

  const currentCourseObj = courses.find((c) => String(c.id) === String(selectedCourse));

  return (
    <div className="exam-management-container">
      {/* Top Banner */}
      <div className="welcome-banner">
        <div className="banner-text">
          <h2>Student Management System — Marks & Grading Management</h2>
          <p>
            Record and edit evaluation marks, calculate standard letter grades (A+ to F), and update official student transcripts.
          </p>
        </div>
        <div className="banner-actions">
          <button
            className="btn btn-primary"
            onClick={handleSaveMarks}
            disabled={saving || marksSheet.length === 0}
          >
            <Save size={18} />
            <span>{saving ? 'Saving...' : 'Save & Update All Grades'}</span>
          </button>
        </div>
      </div>

      {/* Course / Semester Selector Card */}
      <div className="exam-filter-card">
        <div className="form-row">
          <div className="form-group">
            <label className="form-label">Active Semester & Academic Year</label>
            <select
              className="form-control"
              value={selectedSemester}
              onChange={(e) => setSelectedSemester(e.target.value)}
            >
              {semesters.map((sem) => (
                <option key={sem.id} value={sem.id}>
                  {sem.name} • Academic Year: {sem.academic_year} ({sem.status})
                </option>
              ))}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Select Subject / Course</label>
            <select
              className="form-control"
              value={selectedCourse}
              onChange={(e) => setSelectedCourse(e.target.value)}
            >
              {courses.length === 0 ? (
                <option value="">No courses assigned to this semester</option>
              ) : (
                courses.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.course_code} - {c.course_name} ({Number(c.credits).toFixed(1)} Credits)
                  </option>
                ))
              )}
            </select>
          </div>

          <div className="form-group">
            <label className="form-label">Assessment Type</label>
            <select
              className="form-control"
              value={examType}
              onChange={(e) => setExamType(e.target.value)}
            >
              <option value="Total">Semester Total (Final Grade / 100)</option>
              <option value="Midterm">Midterm Exam</option>
              <option value="Final">Final Exam</option>
              <option value="Quiz">Quiz / Assignment</option>
            </select>
          </div>
        </div>
      </div>

      {/* KPI Overview for this course */}
      {marksSheet.length > 0 && (
        <div className="metrics-grid" style={{ marginBottom: '1.5rem' }}>
          <div className="metric-card card-purple">
            <div className="metric-icon">
              <TrendingUp size={24} />
            </div>
            <div className="metric-info">
              <span className="metric-label">Class Average</span>
              <h3 className="metric-value">{classStats.average}</h3>
              <span className="metric-sub">Out of 100</span>
            </div>
          </div>

          <div className="metric-card card-green">
            <div className="metric-icon">
              <Award size={24} />
            </div>
            <div className="metric-info">
              <span className="metric-label">Highest Score</span>
              <h3 className="metric-value">{classStats.highest}</h3>
              <span className="metric-sub">Top scorer</span>
            </div>
          </div>

          <div className="metric-card card-orange">
            <div className="metric-icon">
              <Layers size={24} />
            </div>
            <div className="metric-info">
              <span className="metric-label">Pass Rate</span>
              <h3 className="metric-value">{classStats.passRate}</h3>
              <span className="metric-sub">&ge; 40% threshold</span>
            </div>
          </div>

          <div className="metric-card card-blue">
            <div className="metric-icon">
              <FileText size={24} />
            </div>
            <div className="metric-info">
              <span className="metric-label">Enrolled Students</span>
              <h3 className="metric-value">{marksSheet.length}</h3>
              <span className="metric-sub">{currentCourseObj?.course_code || 'Subject'}</span>
            </div>
          </div>
        </div>
      )}

      {/* Marks Spreadsheet Table */}
      <div className="table-card">
        <div className="table-wrapper">
          <table className="custom-table">
            <thead>
              <tr>
                <th style={{ width: '130px' }}>Student ID</th>
                <th>Student Name</th>
                <th>Department</th>
                <th style={{ width: '160px' }}>Marks Obtained (/100)</th>
                <th style={{ width: '110px' }}>Grade Letter</th>
                <th style={{ width: '110px' }}>Grade Point</th>
                <th>Remarks / Feedback</th>
                <th style={{ textAlign: 'right' }}>Transcript</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="table-empty">
                    <div className="loading-spinner"></div>
                    <p>Loading enrolled students and marks sheet...</p>
                  </td>
                </tr>
              ) : marksSheet.length === 0 ? (
                <tr>
                  <td colSpan="8" className="table-empty">
                    <Award size={40} className="empty-icon" />
                    <h4>No students enrolled in this course</h4>
                    <p>
                      Go to the <strong>Semesters & Courses</strong> tab to map students to this course first.
                    </p>
                  </td>
                </tr>
              ) : (
                marksSheet.map((row, index) => (
                  <tr key={row.student_id}>
                    <td>
                      <span className="id-badge">{row.student_code}</span>
                    </td>
                    <td>
                      <strong>{row.first_name} {row.last_name}</strong>
                    </td>
                    <td>
                      <span className="badge badge-dept">{row.department}</span>
                    </td>
                    <td>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        step="0.5"
                        className="mark-input"
                        placeholder="0-100"
                        value={row.marks_obtained}
                        onChange={(e) => handleMarkChange(index, e.target.value)}
                      />
                    </td>
                    <td>
                      <span className={`grade-pill grade-${row.grade_letter.replace('+', '-plus').replace('-', '-minus').toLowerCase()}`}>
                        {row.grade_letter}
                      </span>
                    </td>
                    <td>
                      <strong>{Number(row.grade_point).toFixed(2)}</strong>
                    </td>
                    <td>
                      <input
                        type="text"
                        className="remarks-input"
                        placeholder="Optional comment..."
                        value={row.remarks || ''}
                        onChange={(e) => handleRemarksChange(index, e.target.value)}
                      />
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        className="btn btn-secondary btn-sm"
                        title="View Official Academic Transcript"
                        onClick={() => onOpenTranscriptModal(row.student_id)}
                      >
                        <FileText size={14} />
                        <span>Transcript</span>
                      </button>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}
