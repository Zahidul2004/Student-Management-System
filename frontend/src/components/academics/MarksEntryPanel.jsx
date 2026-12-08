import React, { useState, useEffect, useCallback } from 'react';
import { Award, Save, FileText, History, Sliders, TrendingUp, Layers, AlertCircle } from 'lucide-react';
import { examAPI, academicAPI } from '../../services/api';

const ASSESSMENTS = [
  { key: 'attendance', label: 'Attendance' },
  { key: 'class_test', label: 'Class Test' },
  { key: 'assignment', label: 'Assignment' },
  { key: 'midterm', label: 'Midterm' },
  { key: 'final', label: 'Final' },
  { key: 'practical_lab', label: 'Lab/Practical' }
];

export default function MarksEntryPanel({
  semesters,
  gradingScale,
  showNotification,
  onOpenTranscriptModal,
  userRole,
  currentUser
}) {
  const isAdmin = userRole === 'admin';
  const [subTab, setSubTab] = useState('entry'); // 'entry' | 'audit'
  const [selectedSemester, setSelectedSemester] = useState(semesters[0]?.id ? String(semesters[0].id) : '');
  const [courses, setCourses] = useState([]);
  const [selectedCourse, setSelectedCourse] = useState('');
  const [courseMeta, setCourseMeta] = useState(null);
  const [assessmentConfig, setAssessmentConfig] = useState({
    attendance: 10,
    class_test: 10,
    assignment: 10,
    midterm: 20,
    final: 50,
    practical_lab: 0
  });
  const [showConfigBox, setShowConfigBox] = useState(false);

  const [marksSheet, setMarksSheet] = useState([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [validationError, setValidationError] = useState('');

  // Audit Logs
  const [auditLogs, setAuditLogs] = useState([]);
  const [auditSearch, setAuditSearch] = useState('');

  useEffect(() => {
    if (!selectedSemester && semesters.length > 0) {
      setSelectedSemester(String(semesters[0].id));
    }
  }, [semesters, selectedSemester]);

  // Load courses for selected semester (Teachers see only their assigned courses!)
  useEffect(() => {
    async function loadCourses() {
      if (!selectedSemester) return;
      try {
        const params = { semester_id: selectedSemester };
        if (userRole === 'teacher') params.assignedOnly = 'true';
        const res = await academicAPI.getCourses(params);
        const list = res.data || [];
        setCourses(list);
        if (list.length > 0) {
          setSelectedCourse(String(list[0].id));
        } else {
          setSelectedCourse('');
          setMarksSheet([]);
        }
      } catch (err) {
        console.error(err);
      }
    }
    loadCourses();
  }, [selectedSemester, userRole]);

  const lookupGrade = useCallback(
    (obtained, totalMax, isIncomplete) => {
      if (isIncomplete) return { letter: 'I', point: '0.00', remarks: 'Incomplete' };
      const maxVal = totalMax > 0 ? totalMax : 100;
      const pct = Math.min(100, (Number(obtained) / maxVal) * 100);
      const sorted = [...(gradingScale || [])].sort((a, b) => Number(b.min_percentage) - Number(a.min_percentage));
      for (const tier of sorted) {
        if (pct >= Number(tier.min_percentage)) {
          return {
            letter: tier.grade_letter,
            point: Number(tier.grade_point).toFixed(2),
            remarks: tier.remarks || ''
          };
        }
      }
      return { letter: 'F', point: '0.00', remarks: 'Fail' };
    },
    [gradingScale]
  );

  const loadMarks = useCallback(async () => {
    if (!selectedSemester || !selectedCourse) return;
    setLoading(true);
    setValidationError('');
    try {
      const res = await examAPI.getMarks({
        semester_id: selectedSemester,
        course_id: selectedCourse
      });
      if (res.course) {
        setCourseMeta(res.course);
        if (res.course.assessment_config) {
          setAssessmentConfig(res.course.assessment_config);
        }
      }
      const rows = (res.data || []).map((row) => ({
        ...row,
        assessments: row.assessments || {
          attendance: '',
          class_test: '',
          assignment: '',
          midterm: '',
          final: '',
          practical_lab: ''
        },
        marks_obtained: row.marks_obtained !== null && row.marks_obtained !== undefined ? Number(row.marks_obtained) : '',
        grade_letter: row.is_incomplete ? 'I' : (row.grade_letter || '-'),
        grade_point: row.grade_point !== null && row.grade_point !== undefined ? Number(row.grade_point).toFixed(2) : '0.00',
        is_incomplete: Boolean(row.is_incomplete) || row.grade_status === 'Incomplete',
        attempt_type: row.attempt_type || 'Regular'
      }));
      setMarksSheet(rows);
    } catch (err) {
      showNotification(err.message || 'Failed to load marks sheet', 'error');
      setMarksSheet([]);
    } finally {
      setLoading(false);
    }
  }, [selectedSemester, selectedCourse, showNotification]);

  useEffect(() => {
    loadMarks();
  }, [loadMarks]);

  const loadAuditLogs = useCallback(async () => {
    try {
      const res = await examAPI.getAuditLogs({ search: auditSearch, limit: 80 });
      setAuditLogs(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, [auditSearch]);

  useEffect(() => {
    if (subTab === 'audit') loadAuditLogs();
  }, [subTab, loadAuditLogs]);

  const totalMaxWeight = Object.values(assessmentConfig).reduce((s, v) => s + (Number(v) || 0), 0) || 100;

  const handleAssessmentChange = (rowIndex, key, rawVal) => {
    setValidationError('');
    const maxAllowed = Number(assessmentConfig[key]) || 0;
    const updated = [...marksSheet];
    const row = { ...updated[rowIndex], assessments: { ...updated[rowIndex].assessments } };

    if (rawVal === '') {
      row.assessments[key] = '';
    } else {
      const num = parseFloat(rawVal);
      if (isNaN(num) || num < 0) return;
      if (num > maxAllowed) {
        setValidationError(`${key.replace('_', ' ')} marks cannot exceed configured maximum (${maxAllowed}).`);
        return;
      }
      row.assessments[key] = num;
    }

    // Recalculate row total from components
    const sum = ASSESSMENTS.reduce((acc, a) => {
      const v = row.assessments[a.key];
      return acc + (v !== '' && v !== null && v !== undefined ? Number(v) : 0);
    }, 0);

    row.marks_obtained = Number(sum.toFixed(2));
    const g = lookupGrade(row.marks_obtained, totalMaxWeight, row.is_incomplete);
    row.grade_letter = g.letter;
    row.grade_point = g.point;

    updated[rowIndex] = row;
    setMarksSheet(updated);
  };

  const handleRowFlagChange = (rowIndex, field, value) => {
    const updated = [...marksSheet];
    const row = { ...updated[rowIndex], [field]: value };
    if (field === 'is_incomplete') {
      const g = lookupGrade(row.marks_obtained || 0, totalMaxWeight, value);
      row.grade_letter = g.letter;
      row.grade_point = g.point;
    }
    updated[rowIndex] = row;
    setMarksSheet(updated);
  };

  const handleSaveMarks = async () => {
    setSaving(true);
    setValidationError('');
    try {
      await examAPI.saveMarksBatch({
        semester_id: selectedSemester,
        course_id: selectedCourse,
        assessment_config: isAdmin ? assessmentConfig : undefined,
        marks_data: marksSheet.map((r) => ({
          student_id: r.student_id,
          assessments: r.assessments,
          marks_obtained: r.marks_obtained !== '' ? Number(r.marks_obtained) : 0,
          is_incomplete: r.is_incomplete,
          attempt_type: r.attempt_type,
          remarks: r.remarks || ''
        }))
      });
      showNotification('Marks validated, grades computed, and SGPA/CGPA updated!');
      loadMarks();
    } catch (err) {
      setValidationError(err.message || 'Validation failed while saving marks');
      showNotification(err.message || 'Failed to save marks', 'error');
    } finally {
      setSaving(false);
    }
  };

  // Live class analytics
  const numericScores = marksSheet
    .filter((r) => !r.is_incomplete && r.marks_obtained !== '')
    .map((r) => Number(r.marks_obtained));
  const classAvg = numericScores.length
    ? (numericScores.reduce((a, b) => a + b, 0) / numericScores.length).toFixed(1)
    : '0.0';
  const highest = numericScores.length ? Math.max(...numericScores).toFixed(1) : '0.0';
  const passCount = marksSheet.filter((r) => !r.is_incomplete && r.grade_letter !== 'F' && r.grade_letter !== '-').length;
  const passRate = marksSheet.length ? `${Math.round((passCount / marksSheet.length) * 100)}%` : '0%';

  return (
    <div className="panel-section">
      {/* Top Subnav */}
      <div className="academic-subnav-bar">
        <div className="subnav-tabs">
          <button
            className={`subnav-pill ${subTab === 'entry' ? 'active' : ''}`}
            onClick={() => setSubTab('entry')}
          >
            <Award size={16} />
            <span>Marks Entry & Components</span>
          </button>
          <button
            className={`subnav-pill ${subTab === 'audit' ? 'active' : ''}`}
            onClick={() => setSubTab('audit')}
          >
            <History size={16} />
            <span>Result History & Audit Logs</span>
          </button>
        </div>

        {subTab === 'entry' && (
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {isAdmin && (
              <button className="btn btn-secondary btn-sm" onClick={() => setShowConfigBox(!showConfigBox)}>
                <Sliders size={15} />
                <span>Assessment Weights ({totalMaxWeight})</span>
              </button>
            )}
            <button
              className="btn btn-primary btn-sm"
              onClick={handleSaveMarks}
              disabled={saving || marksSheet.length === 0}
            >
              <Save size={16} />
              <span>{saving ? 'Saving...' : 'Validate & Save All Grades'}</span>
            </button>
          </div>
        )}
      </div>

      {subTab === 'entry' ? (
        <>
          {/* Semester & Course Selectors */}
          <div className="exam-filter-card">
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Select Semester</label>
                <select
                  className="form-control"
                  value={selectedSemester}
                  onChange={(e) => setSelectedSemester(e.target.value)}
                >
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.academic_year}) — {s.status}
                    </option>
                  ))}
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">
                  Select Course {userRole === 'teacher' ? `(Assigned to ${currentUser?.name})` : ''}
                </label>
                <select
                  className="form-control"
                  value={selectedCourse}
                  onChange={(e) => setSelectedCourse(e.target.value)}
                >
                  {courses.length === 0 ? (
                    <option value="">
                      {userRole === 'teacher' ? 'No courses assigned to you in this semester' : 'No courses in this semester'}
                    </option>
                  ) : (
                    courses.map((c) => (
                      <option key={c.id} value={c.id}>
                        {c.course_code} — {c.course_name} ({Number(c.credits).toFixed(1)} cr, {c.course_type || 'Core'})
                      </option>
                    ))
                  )}
                </select>
              </div>
            </div>

            {/* Configurable Assessment Component Max Marks */}
            {showConfigBox && isAdmin && (
              <div className="assessment-config-box">
                <div className="config-title">
                  Configure Maximum Marks per Assessment Type for <strong>{courseMeta?.course_code}</strong> (Total = {totalMaxWeight})
                </div>
                <div className="config-grid">
                  {ASSESSMENTS.map((a) => (
                    <div key={a.key} className="config-item">
                      <label>{a.label}</label>
                      <input
                        type="number"
                        min="0"
                        max="100"
                        className="form-control"
                        value={assessmentConfig[a.key] ?? 0}
                        onChange={(e) =>
                          setAssessmentConfig((prev) => ({ ...prev, [a.key]: Math.max(0, Number(e.target.value) || 0) }))
                        }
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>

          {validationError && (
            <div className="alert alert-error">
              <AlertCircle size={18} />
              <span>{validationError}</span>
            </div>
          )}

          {/* KPI Strip */}
          {marksSheet.length > 0 && (
            <div className="metrics-grid" style={{ marginBottom: '1.25rem' }}>
              <div className="metric-card card-purple">
                <div className="metric-icon"><TrendingUp size={22} /></div>
                <div className="metric-info">
                  <span className="metric-label">Class Average</span>
                  <h3 className="metric-value">{classAvg}</h3>
                  <span className="metric-sub">Out of {totalMaxWeight}</span>
                </div>
              </div>
              <div className="metric-card card-green">
                <div className="metric-icon"><Award size={22} /></div>
                <div className="metric-info">
                  <span className="metric-label">Highest Total</span>
                  <h3 className="metric-value">{highest}</h3>
                  <span className="metric-sub">Top score</span>
                </div>
              </div>
              <div className="metric-card card-orange">
                <div className="metric-icon"><Layers size={22} /></div>
                <div className="metric-info">
                  <span className="metric-label">Pass Rate</span>
                  <h3 className="metric-value">{passRate}</h3>
                  <span className="metric-sub">Based on active grading scale</span>
                </div>
              </div>
            </div>
          )}

          {/* Multi-Assessment Grid */}
          <div className="table-card">
            <div className="table-wrapper">
              <table className="custom-table marks-grid-table">
                <thead>
                  <tr>
                    <th>Student</th>
                    {ASSESSMENTS.filter((a) => Number(assessmentConfig[a.key]) > 0).map((a) => (
                      <th key={a.key} style={{ textAlign: 'center' }}>
                        {a.label}
                        <div className="th-sub">/{assessmentConfig[a.key]}</div>
                      </th>
                    ))}
                    <th style={{ textAlign: 'center' }}>
                      Total
                      <div className="th-sub">/{totalMaxWeight}</div>
                    </th>
                    <th style={{ textAlign: 'center' }}>Grade</th>
                    <th style={{ textAlign: 'center' }}>GP</th>
                    <th>Attempt</th>
                    <th style={{ textAlign: 'center' }}>Inc (I)</th>
                    <th>Remarks</th>
                    <th style={{ textAlign: 'right' }}>Report</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="14" className="table-empty">
                        <div className="loading-spinner"></div>
                        <p>Loading marks sheet...</p>
                      </td>
                    </tr>
                  ) : marksSheet.length === 0 ? (
                    <tr>
                      <td colSpan="14" className="table-empty">
                        <Award size={36} className="empty-icon" />
                        <h4>No Students Enrolled</h4>
                        <p>Map students to this course in Course Management first.</p>
                      </td>
                    </tr>
                  ) : (
                    marksSheet.map((row, idx) => (
                      <tr key={row.student_id}>
                        <td>
                          <div className="id-badge" style={{ display: 'inline-block', marginBottom: '2px' }}>{row.student_code}</div>
                          <div><strong>{row.first_name} {row.last_name}</strong></div>
                        </td>
                        {ASSESSMENTS.filter((a) => Number(assessmentConfig[a.key]) > 0).map((a) => (
                          <td key={a.key} style={{ textAlign: 'center' }}>
                            <input
                              type="number"
                              min="0"
                              max={assessmentConfig[a.key]}
                              step="0.5"
                              disabled={row.is_incomplete}
                              className="mark-input-sm"
                              value={row.assessments[a.key]}
                              onChange={(e) => handleAssessmentChange(idx, a.key, e.target.value)}
                            />
                          </td>
                        ))}
                        <td style={{ textAlign: 'center' }}>
                          <strong>{row.is_incomplete ? '—' : (row.marks_obtained !== '' ? Number(row.marks_obtained).toFixed(1) : '0.0')}</strong>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <span className={`grade-pill grade-${String(row.grade_letter).replace('+', '-plus').replace('-', '-minus').toLowerCase()}`}>
                            {row.grade_letter}
                          </span>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <strong>{row.grade_point}</strong>
                        </td>
                        <td>
                          <select
                            className="filter-select"
                            style={{ padding: '0.25rem 0.4rem', fontSize: '0.78rem' }}
                            value={row.attempt_type}
                            onChange={(e) => handleRowFlagChange(idx, 'attempt_type', e.target.value)}
                          >
                            <option value="Regular">Regular</option>
                            <option value="Retake">Retake</option>
                            <option value="Improvement">Improvement</option>
                          </select>
                        </td>
                        <td style={{ textAlign: 'center' }}>
                          <input
                            type="checkbox"
                            checked={row.is_incomplete}
                            onChange={(e) => handleRowFlagChange(idx, 'is_incomplete', e.target.checked)}
                            title="Mark as Incomplete (I)"
                          />
                        </td>
                        <td>
                          <input
                            type="text"
                            className="remarks-input"
                            placeholder="Remarks..."
                            value={row.remarks || ''}
                            onChange={(e) => handleRowFlagChange(idx, 'remarks', e.target.value)}
                          />
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => onOpenTranscriptModal(row.student_id, 'report_card', selectedSemester)}
                          >
                            <FileText size={14} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      ) : (
        /* Audit Logs & Result History */
        <div className="panel-section">
          <div className="action-bar" style={{ marginTop: 0 }}>
            <div className="search-box">
              <input
                type="text"
                placeholder="Filter audit logs by student ID, course code, action, or user..."
                value={auditSearch}
                onChange={(e) => setAuditSearch(e.target.value)}
              />
            </div>
            <button className="btn btn-secondary btn-sm" onClick={loadAuditLogs}>Refresh Logs</button>
          </div>
          <div className="table-card">
            <div className="table-wrapper">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Timestamp</th>
                    <th>Entity & Action</th>
                    <th>Student / Course</th>
                    <th>Changed By</th>
                    <th>Details (Old → New)</th>
                  </tr>
                </thead>
                <tbody>
                  {auditLogs.length === 0 ? (
                    <tr>
                      <td colSpan="5" className="table-empty">
                        <History size={34} className="empty-icon" />
                        <h4>No Audit Logs Recorded Yet</h4>
                      </td>
                    </tr>
                  ) : (
                    auditLogs.map((log) => (
                      <tr key={log.id}>
                        <td style={{ fontSize: '0.8rem', whiteSpace: 'nowrap' }}>
                          {new Date(log.created_at).toLocaleString()}
                        </td>
                        <td>
                          <span className="code-badge">{log.entity_type}</span>{' '}
                          <span className="badge badge-neutral">{log.action}</span>
                        </td>
                        <td style={{ fontSize: '0.82rem' }}>
                          {log.student_code && <div><strong>{log.student_code}</strong> {log.first_name} {log.last_name}</div>}
                          {log.course_code && <div className="stu-sub">{log.course_code} • {log.semester_name}</div>}
                        </td>
                        <td style={{ fontSize: '0.82rem' }}>
                          <strong>{log.performed_by_name}</strong>
                          <div className="stu-sub">{log.performed_by_role}</div>
                        </td>
                        <td style={{ fontSize: '0.75rem', maxWidth: '320px', wordBreak: 'break-word' }}>
                          {log.old_value && <div className="text-secondary">Old: {log.old_value}</div>}
                          {log.new_value && <div style={{ color: '#0f172a' }}>New: {log.new_value}</div>}
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
