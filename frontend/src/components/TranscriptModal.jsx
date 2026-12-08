import React, { useState, useEffect } from 'react';
import { 
  Printer, 
  Download, 
  X, 
  GraduationCap, 
  FileText
} from 'lucide-react';
import { examAPI } from '../services/api';

export default function TranscriptModal({
  isOpen,
  onClose,
  studentId,
  initialMode = 'transcript', // 'transcript' | 'report_card'
  initialSemesterId = ''
}) {
  const [transcriptData, setTranscriptData] = useState(null);
  const [mode, setMode] = useState(initialMode);
  const [selectedSemesterId, setSelectedSemesterId] = useState(initialSemesterId);
  const [loading, setLoading] = useState(true);
  const [downloading, setDownloading] = useState(false);
  const [error, setError] = useState(null);

  useEffect(() => {
    setMode(initialMode);
  }, [initialMode, isOpen]);

  useEffect(() => {
    if (initialSemesterId) setSelectedSemesterId(String(initialSemesterId));
  }, [initialSemesterId, isOpen]);

  useEffect(() => {
    if (!isOpen || !studentId) return;

    async function loadTranscript() {
      setLoading(true);
      setError(null);
      try {
        const res = await examAPI.getTranscript(studentId);
        setTranscriptData(res.data);
        if (!initialSemesterId && res.data?.semesters?.length > 0) {
          setSelectedSemesterId(String(res.data.semesters[res.data.semesters.length - 1].semester_id));
        }
      } catch (err) {
        console.error('Error fetching transcript:', err);
        setError(err.message || 'Failed to load academic record');
      } finally {
        setLoading(false);
      }
    }

    loadTranscript();
  }, [isOpen, studentId, initialSemesterId]);

  if (!isOpen) return null;

  const handlePrint = () => {
    window.print();
  };

  const handleDownloadPDF = async () => {
    setDownloading(true);
    try {
      if (mode === 'report_card') {
        await examAPI.downloadReportCardPDF(studentId, selectedSemesterId);
      } else {
        await examAPI.downloadTranscriptPDF(studentId);
      }
    } catch (err) {
      alert(err.message || 'Failed to download PDF');
    } finally {
      setDownloading(false);
    }
  };

  const student = transcriptData?.student;
  const meta = transcriptData?.transcript_meta;
  const semesters = transcriptData?.semesters || [];
  const scale = transcriptData?.grading_scale || [];

  const visibleSemesters =
    mode === 'report_card' && selectedSemesterId
      ? semesters.filter((s) => String(s.semester_id) === String(selectedSemesterId))
      : semesters;

  return (
    <div className="modal-overlay transcript-modal-overlay">
      <div className="modal-card transcript-modal-card">
        {/* Modal Controls Bar (Hidden during printing) */}
        <div className="modal-header no-print" style={{ flexWrap: 'wrap', gap: '0.75rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
            <FileText size={20} color="#4f46e5" />
            <h3>
              {mode === 'report_card' ? 'Semester Academic Report Card' : 'Official Academic Transcript'}
            </h3>
          </div>

          <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
            <select
              className="filter-select"
              value={mode}
              onChange={(e) => setMode(e.target.value)}
            >
              <option value="transcript">Full Transcript (All Semesters)</option>
              <option value="report_card">Semester Report Card</option>
            </select>

            {mode === 'report_card' && semesters.length > 0 && (
              <select
                className="filter-select"
                value={selectedSemesterId}
                onChange={(e) => setSelectedSemesterId(e.target.value)}
              >
                {semesters.map((s) => (
                  <option key={s.semester_id} value={s.semester_id}>
                    {s.semester_name} ({s.academic_year})
                  </option>
                ))}
              </select>
            )}

            <button className="btn btn-secondary btn-sm" onClick={handlePrint} disabled={loading || !!error}>
              <Printer size={16} />
              <span>Print</span>
            </button>

            <button className="btn btn-primary btn-sm" onClick={handleDownloadPDF} disabled={loading || !!error || downloading}>
              <Download size={16} />
              <span>{downloading ? 'Generating PDF...' : 'Download PDF'}</span>
            </button>

            <button className="close-btn" onClick={onClose} title="Close">
              <X size={20} />
            </button>
          </div>
        </div>

        {/* Modal Body / Printable Document Container */}
        <div className="modal-body transcript-body">
          {loading ? (
            <div className="transcript-loading">
              <div className="loading-spinner"></div>
              <p>Compiling Official Academic Records...</p>
            </div>
          ) : error ? (
            <div className="transcript-error">
              <p>{error}</p>
            </div>
          ) : (
            <div className="printable-transcript" id="academic-transcript">
              {/* 1. Official Header */}
              <div className="transcript-header">
                <div className="transcript-logo">
                  <div className="logo-emblem">
                    <GraduationCap size={38} color="#1e1b4b" />
                  </div>
                </div>
                <div className="institution-info">
                  <h1 className="institution-name">{meta?.institution || 'Student Management System'}</h1>
                  <p className="institution-sub">OFFICE OF THE REGISTRAR & CONTROLLER OF EXAMINATIONS</p>
                  <p className="institution-contact">Academic & Examination Administration • Official Electronic Record</p>
                  <div className="transcript-title-banner">
                    <span>
                      {mode === 'report_card' ? 'SEMESTER ACADEMIC REPORT CARD' : 'OFFICIAL ACADEMIC TRANSCRIPT'}
                    </span>
                  </div>
                </div>
              </div>

              {/* 2. Student & Meta Info Grid */}
              <div className="transcript-meta-grid">
                <div className="meta-box">
                  <div className="meta-row">
                    <span className="meta-label">Student Name:</span>
                    <span className="meta-val highlight">{student?.name}</span>
                  </div>
                  <div className="meta-row">
                    <span className="meta-label">Student ID:</span>
                    <span className="meta-val">{student?.student_id}</span>
                  </div>
                  <div className="meta-row">
                    <span className="meta-label">Department:</span>
                    <span className="meta-val">{student?.department}</span>
                  </div>
                  <div className="meta-row">
                    <span className="meta-label">Program:</span>
                    <span className="meta-val">{student?.program || student?.course}</span>
                  </div>
                </div>

                <div className="meta-box">
                  <div className="meta-row">
                    <span className="meta-label">Batch:</span>
                    <span className="meta-val">{student?.batch || 'Batch-2026'}</span>
                  </div>
                  <div className="meta-row">
                    <span className="meta-label">Document No:</span>
                    <span className="meta-val font-mono">{meta?.transcript_id}</span>
                  </div>
                  <div className="meta-row">
                    <span className="meta-label">Issue Date:</span>
                    <span className="meta-val">{meta?.issue_date}</span>
                  </div>
                  <div className="meta-row">
                    <span className="meta-label">Academic Status:</span>
                    <span className="meta-val status-text">
                      {student?.status} ({meta?.academic_standing})
                    </span>
                  </div>
                </div>
              </div>

              {/* 3. Academic Records Table By Semester */}
              <div className="transcript-semesters-section">
                {visibleSemesters.length === 0 ? (
                  <div className="no-records-notice">
                    <p>No semester courses or grade history recorded for this selection.</p>
                  </div>
                ) : (
                  visibleSemesters.map((sem, sIdx) => (
                    <div key={sem.semester_id || sIdx} className="semester-block">
                      <div className="semester-header-bar">
                        <span className="sem-title">
                          {sem.semester_name} — Session {sem.academic_session || sem.academic_year}
                        </span>
                        <div className="sem-summary-inline">
                          <span>Credits Attempted: <strong>{sem.credits_attempted}</strong></span>
                          <span>Credits Earned: <strong>{sem.credits_earned}</strong></span>
                          <span className="sgpa-tag">SGPA: <strong>{sem.sgpa}</strong></span>
                        </div>
                      </div>

                      <table className="transcript-table">
                        <thead>
                          <tr>
                            <th style={{ width: '14%' }}>Course Code</th>
                            <th style={{ width: '38%' }}>Course Title</th>
                            <th style={{ width: '10%', textAlign: 'center' }}>Credits</th>
                            <th style={{ width: '14%', textAlign: 'center' }}>Marks</th>
                            <th style={{ width: '12%', textAlign: 'center' }}>Letter Grade</th>
                            <th style={{ width: '12%', textAlign: 'center' }}>Grade Point</th>
                          </tr>
                        </thead>
                        <tbody>
                          {sem.courses.map((c, cIdx) => (
                            <tr key={cIdx}>
                              <td className="font-mono">{c.course_code}</td>
                              <td>
                                {c.course_name}
                                {c.attempt_type && c.attempt_type !== 'Regular' && (
                                  <span className="attempt-mini-tag"> ({c.attempt_type})</span>
                                )}
                              </td>
                              <td style={{ textAlign: 'center' }}>{Number(c.credits).toFixed(1)}</td>
                              <td style={{ textAlign: 'center' }}>
                                {c.marks_obtained !== null && c.marks_obtained !== undefined
                                  ? `${Number(c.marks_obtained)} / ${Number(c.total_marks || 100)}`
                                  : '—'}
                              </td>
                              <td style={{ textAlign: 'center' }}>
                                <span className="grade-badge">{c.grade_letter}</span>
                              </td>
                              <td style={{ textAlign: 'center', fontWeight: '600' }}>
                                {Number(c.grade_point).toFixed(2)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  ))
                )}
              </div>

              {/* 4. Cumulative Summary Box */}
              <div className="transcript-cumulative-card">
                <div className="cumulative-item">
                  <span className="cum-label">Total Credits Attempted</span>
                  <span className="cum-val">{meta?.cumulative_credits_attempted}</span>
                </div>
                <div className="cumulative-item">
                  <span className="cum-label">Total Credits Earned</span>
                  <span className="cum-val">{meta?.cumulative_credits_earned}</span>
                </div>
                <div className="cumulative-item highlight-box">
                  <span className="cum-label">Overall CGPA</span>
                  <span className="cum-val cgpa-highlight">{meta?.cgpa} / 4.00</span>
                </div>
                <div className="cumulative-item">
                  <span className="cum-label">Academic Standing</span>
                  <span className="cum-val standing-badge">{meta?.academic_standing}</span>
                </div>
              </div>

              {/* 5. Grading Legend & Verification Footer */}
              <div className="transcript-footer">
                <div className="grading-scale-legend">
                  <span className="legend-title">Grading System & Scale:</span>
                  <p>
                    {scale.length > 0
                      ? scale
                          .map(
                            (g) =>
                              `${g.grade_letter} (${Number(g.min_percentage)}-${Number(g.max_percentage)}%, ${Number(
                                g.grade_point
                              ).toFixed(2)})`
                          )
                          .join(' • ')
                      : 'A+ (80%+, 4.00) • A (75-79%, 3.75) • A- (70-74%, 3.50) • B+ (65-69%, 3.25) • B (60-64%, 3.00) • B- (55-59%, 2.75) • C+ (50-54%, 2.50) • C (45-49%, 2.25) • D (40-44%, 2.00) • F (<40%, 0.00)'}
                  </p>
                </div>

                <div className="signatures-row">
                  <div className="sig-block">
                    <div className="sig-line"></div>
                    <span className="sig-title">Prepared By (Academic Registrar)</span>
                  </div>
                  <div className="seal-block">
                    <div className="official-stamp-circle">
                      <span>OFFICIAL SEAL</span>
                      <span>SMS PORTAL</span>
                    </div>
                  </div>
                  <div className="sig-block">
                    <div className="sig-line"></div>
                    <span className="sig-title">Controller of Examinations</span>
                  </div>
                </div>

                <div className="transcript-disclaimer">
                  This document is an official academic record of Student Management System when carrying the official seal.
                </div>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
