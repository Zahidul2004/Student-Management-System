import React, { useState, useMemo } from 'react';
import { FileText, Download, Eye, Search, Layers, ChevronLeft, ChevronRight } from 'lucide-react';
import { examAPI } from '../../services/api';

export default function ReportsTranscriptsPanel({
  mode = 'report_card', // 'report_card' | 'transcript'
  students,
  semesters,
  batches,
  onOpenTranscriptModal,
  showNotification,
  userRole
}) {
  const isReportCard = mode === 'report_card';
  const [search, setSearch] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [selectedSemesterId, setSelectedSemesterId] = useState(semesters[0]?.id ? String(semesters[0].id) : '');
  const [downloadingId, setDownloadingId] = useState(null);
  const [batchDownloading, setBatchDownloading] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const uniqueDepts = Array.from(new Set(students.map((s) => s.department).filter(Boolean)));
  const uniqueBatches = Array.from(
    new Set([
      ...students.map((s) => s.batch).filter(Boolean),
      ...batches.map((b) => b.batch_name).filter(Boolean)
    ])
  );

  const filteredStudents = useMemo(() => {
    return students.filter((s) => {
      const matchSearch =
        !search.trim() ||
        `${s.first_name} ${s.last_name} ${s.student_id} ${s.department} ${s.batch}`.toLowerCase().includes(search.toLowerCase());
      const matchBatch = !batchFilter || s.batch === batchFilter;
      const matchDept = !deptFilter || s.department === deptFilter;
      return matchSearch && matchBatch && matchDept;
    });
  }, [students, search, batchFilter, deptFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredStudents.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedStudents = filteredStudents.slice((safePage - 1) * pageSize, safePage * pageSize);

  const handleDownloadIndividual = async (studentId) => {
    setDownloadingId(studentId);
    try {
      if (isReportCard) {
        await examAPI.downloadReportCardPDF(studentId, selectedSemesterId);
      } else {
        await examAPI.downloadTranscriptPDF(studentId);
      }
      showNotification(`${isReportCard ? 'Report Card' : 'Academic Transcript'} PDF downloaded!`);
    } catch (err) {
      showNotification(err.message || 'Failed to download PDF', 'error');
    } finally {
      setDownloadingId(null);
    }
  };

  const handleBatchDownload = async () => {
    setBatchDownloading(true);
    try {
      await examAPI.downloadBatchPDF({
        mode: isReportCard ? 'report_card' : 'transcript',
        batch: batchFilter,
        department: deptFilter,
        semester_id: isReportCard ? selectedSemesterId : ''
      });
      showNotification(`Batch ${isReportCard ? 'Report Cards' : 'Transcripts'} PDF downloaded!`);
    } catch (err) {
      showNotification(err.message || 'Failed to generate batch PDF', 'error');
    } finally {
      setBatchDownloading(false);
    }
  };

  return (
    <div className="panel-section">
      {/* Top Batch / Semester Controls */}
      <div className="exam-filter-card">
        <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-end', flexWrap: 'wrap', gap: '1rem' }}>
          <div className="form-row" style={{ flex: 1, marginBottom: 0 }}>
            {isReportCard && (
              <div className="form-group" style={{ marginBottom: 0 }}>
                <label className="form-label">Select Semester for Report Card</label>
                <select
                  className="form-control"
                  value={selectedSemesterId}
                  onChange={(e) => setSelectedSemesterId(e.target.value)}
                >
                  {semesters.map((s) => (
                    <option key={s.id} value={s.id}>
                      {s.name} ({s.academic_year})
                    </option>
                  ))}
                </select>
              </div>
            )}

            {userRole !== 'student' && (
              <>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Filter by Batch</label>
                  <select
                    className="form-control"
                    value={batchFilter}
                    onChange={(e) => { setBatchFilter(e.target.value); setPage(1); }}
                  >
                    <option value="">All Batches</option>
                    {uniqueBatches.map((b) => <option key={b} value={b}>{b}</option>)}
                  </select>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Filter by Department</label>
                  <select
                    className="form-control"
                    value={deptFilter}
                    onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}
                  >
                    <option value="">All Departments</option>
                    {uniqueDepts.map((d) => <option key={d} value={d}>{d}</option>)}
                  </select>
                </div>
              </>
            )}
          </div>

          {userRole !== 'student' && (
            <button
              className="btn btn-primary"
              onClick={handleBatchDownload}
              disabled={batchDownloading || filteredStudents.length === 0}
            >
              <Layers size={16} />
              <span>
                {batchDownloading
                  ? 'Generating Batch PDF...'
                  : `Download Batch ${isReportCard ? 'Report Cards' : 'Transcripts'} PDF (${filteredStudents.length})`}
              </span>
            </button>
          )}
        </div>
      </div>

      {/* Search bar */}
      {userRole !== 'student' && (
        <div className="action-bar" style={{ marginTop: 0 }}>
          <div className="search-box">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder="Search student by ID, name, department, or batch..."
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            {search && <button className="clear-btn" onClick={() => setSearch('')}>×</button>}
          </div>
        </div>
      )}

      {/* Students Report / Transcript List */}
      <div className="table-card">
        <div className="table-wrapper">
          <table className="custom-table">
            <thead>
              <tr>
                <th>Student ID</th>
                <th>Student Name</th>
                <th>Department & Program</th>
                <th>Batch</th>
                <th>Overall CGPA</th>
                <th style={{ textAlign: 'right' }}>Preview, Print & PDF</th>
              </tr>
            </thead>
            <tbody>
              {pagedStudents.length === 0 ? (
                <tr>
                  <td colSpan="6" className="table-empty">
                    <FileText size={36} className="empty-icon" />
                    <h4>No Student Records Found</h4>
                  </td>
                </tr>
              ) : (
                pagedStudents.map((stu) => (
                  <tr key={stu.id}>
                    <td><span className="id-badge">{stu.student_id}</span></td>
                    <td>
                      <strong>{stu.first_name} {stu.last_name}</strong>
                      <div className="stu-sub">{stu.email}</div>
                    </td>
                    <td>
                      <div>{stu.department}</div>
                      <div className="stu-sub">{stu.program || stu.course}</div>
                    </td>
                    <td><span className="badge badge-neutral">{stu.batch || 'Batch-2026'}</span></td>
                    <td><strong className="text-primary">{Number(stu.cgpa || 0).toFixed(2)}</strong> / 4.00</td>
                    <td style={{ textAlign: 'right' }}>
                      <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() =>
                            onOpenTranscriptModal(stu.id, isReportCard ? 'report_card' : 'transcript', selectedSemesterId)
                          }
                        >
                          <Eye size={14} /> Preview & Print
                        </button>
                        <button
                          className="btn btn-primary btn-sm"
                          disabled={downloadingId === stu.id}
                          onClick={() => handleDownloadIndividual(stu.id)}
                        >
                          <Download size={14} /> {downloadingId === stu.id ? 'Generating...' : 'Download PDF'}
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        <div className="table-footer pagination-footer">
          <span>Showing <strong>{pagedStudents.length}</strong> of <strong>{filteredStudents.length}</strong> students</span>
          {totalPages > 1 && (
            <div className="pagination-controls">
              <button className="btn btn-secondary btn-sm" disabled={safePage <= 1} onClick={() => setPage((p) => p - 1)}>
                <ChevronLeft size={14} /> Prev
              </button>
              <span className="page-indicator">Page {safePage} of {totalPages}</span>
              <button className="btn btn-secondary btn-sm" disabled={safePage >= totalPages} onClick={() => setPage((p) => p + 1)}>
                Next <ChevronRight size={14} />
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
