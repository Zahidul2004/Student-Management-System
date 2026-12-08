import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { TrendingUp, Award, Search, FileText, ArrowUpDown, ChevronLeft, ChevronRight, BarChart3 } from 'lucide-react';
import { examAPI } from '../../services/api';

export default function SgpaCgpaPanel({
  semesters,
  onOpenTranscriptModal,
  showNotification,
  userRole
}) {
  const [rows, setRows] = useState([]);
  const [gradeDistribution, setGradeDistribution] = useState([]);
  const [loading, setLoading] = useState(false);

  const [search, setSearch] = useState('');
  const [deptFilter, setDeptFilter] = useState('');
  const [batchFilter, setBatchFilter] = useState('');
  const [semFilter, setSemFilter] = useState('');
  const [sortBy, setSortBy] = useState('cgpa');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const [expandedStudentId, setExpandedStudentId] = useState(null);

  const fetchOverview = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (search) params.search = search;
      if (deptFilter) params.department = deptFilter;
      if (batchFilter) params.batch = batchFilter;
      if (semFilter) params.semester_id = semFilter;
      const res = await examAPI.getSgpaCgpaOverview(params);
      setRows(res.data || []);
      setGradeDistribution(res.gradeDistribution || []);
      if (userRole === 'student' && res.data?.length > 0) {
        setExpandedStudentId(res.data[0].id);
      }
    } catch (err) {
      showNotification(err.message || 'Failed to load SGPA & CGPA records', 'error');
    } finally {
      setLoading(false);
    }
  }, [search, deptFilter, batchFilter, semFilter, userRole, showNotification]);

  useEffect(() => {
    fetchOverview();
  }, [fetchOverview]);

  const uniqueDepts = Array.from(new Set(rows.map((r) => r.department).filter(Boolean)));
  const uniqueBatches = Array.from(new Set(rows.map((r) => r.batch).filter(Boolean)));

  const sortedRows = useMemo(() => {
    const copy = [...rows];
    copy.sort((a, b) => {
      let va = a[sortBy] ?? '';
      let vb = b[sortBy] ?? '';
      if (sortBy === 'cgpa' || sortBy === 'semester_sgpa' || sortBy === 'credits_earned') {
        va = Number(va) || 0;
        vb = Number(vb) || 0;
        return sortAsc ? va - vb : vb - va;
      }
      return sortAsc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
    });
    return copy;
  }, [rows, sortBy, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(sortedRows.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedRows = sortedRows.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (col) => {
    if (sortBy === col) setSortAsc(!sortAsc);
    else {
      setSortBy(col);
      setSortAsc(false);
    }
  };

  // Chart calculations
  const gradeOrder = ['A+', 'A', 'A-', 'B+', 'B', 'B-', 'C+', 'C', 'D', 'F', 'I'];
  const distMap = new Map(gradeDistribution.map((g) => [g.grade_letter, Number(g.count)]));
  const chartData = gradeOrder
    .filter((l) => distMap.has(l))
    .map((l) => ({ label: l, count: distMap.get(l) }));
  const maxDist = Math.max(1, ...chartData.map((d) => d.count));

  // Semester SGPA trend (average across visible students per semester)
  const semTrend = semesters.map((sem) => {
    const vals = rows
      .map((r) => r.semesters.find((s) => s.semester_id === sem.id))
      .filter((s) => s && Number(s.credits_attempted) > 0)
      .map((s) => Number(s.sgpa));
    const avg = vals.length ? Number((vals.reduce((a, b) => a + b, 0) / vals.length).toFixed(2)) : 0;
    return {
      name: `${sem.name} (${sem.academic_year})`,
      avgSgpa: avg
    };
  });

  return (
    <div className="panel-section">
      {/* Charts Row */}
      <div className="dashboard-columns" style={{ marginBottom: '1.5rem' }}>
        <div className="dash-card">
          <div className="dash-card-header">
            <div className="title-with-icon">
              <BarChart3 size={20} className="text-primary" />
              <h3>Grade Distribution Chart</h3>
            </div>
          </div>
          <div className="dash-card-body">
            {chartData.length === 0 ? (
              <p className="empty-text">No grades recorded yet.</p>
            ) : (
              <div className="bar-chart-grid">
                {chartData.map((d) => {
                  const pct = Math.round((d.count / maxDist) * 100);
                  return (
                    <div key={d.label} className="bar-chart-row">
                      <span className="bar-chart-label">{d.label}</span>
                      <div className="bar-chart-track">
                        <div
                          className={`bar-chart-fill ${d.label === 'F' ? 'fill-danger' : ''}`}
                          style={{ width: `${pct}%` }}
                        ></div>
                      </div>
                      <span className="bar-chart-val">{d.count}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>

        <div className="dash-card">
          <div className="dash-card-header">
            <div className="title-with-icon">
              <TrendingUp size={20} className="text-primary" />
              <h3>Semester SGPA Performance</h3>
            </div>
          </div>
          <div className="dash-card-body">
            {semTrend.length === 0 ? (
              <p className="empty-text">No semester SGPA records yet.</p>
            ) : (
              <div className="bar-chart-grid">
                {semTrend.map((s, idx) => {
                  const pct = Math.min(100, Math.round((s.avgSgpa / 4.0) * 100));
                  return (
                    <div key={idx} className="bar-chart-row">
                      <span className="bar-chart-label-wide">{s.name}</span>
                      <div className="bar-chart-track">
                        <div className="bar-chart-fill fill-success" style={{ width: `${pct}%` }}></div>
                      </div>
                      <span className="bar-chart-val">{s.avgSgpa.toFixed(2)}</span>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      </div>

      {/* Filters (hidden for single student self-view) */}
      {userRole !== 'student' && (
        <div className="action-bar" style={{ marginTop: 0 }}>
          <div className="search-filter-group">
            <div className="search-box">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                placeholder="Search student ID, name, batch..."
                value={search}
                onChange={(e) => { setSearch(e.target.value); setPage(1); }}
              />
              {search && <button className="clear-btn" onClick={() => setSearch('')}>×</button>}
            </div>

            <div className="select-filter">
              <select value={deptFilter} onChange={(e) => { setDeptFilter(e.target.value); setPage(1); }}>
                <option value="">All Departments</option>
                {uniqueDepts.map((d) => <option key={d} value={d}>{d}</option>)}
              </select>
            </div>

            <div className="select-filter">
              <select value={batchFilter} onChange={(e) => { setBatchFilter(e.target.value); setPage(1); }}>
                <option value="">All Batches</option>
                {uniqueBatches.map((b) => <option key={b} value={b}>{b}</option>)}
              </select>
            </div>

            <div className="select-filter">
              <select value={semFilter} onChange={(e) => { setSemFilter(e.target.value); setPage(1); }}>
                <option value="">Latest Semester SGPA</option>
                {semesters.map((s) => (
                  <option key={s.id} value={s.id}>{s.name} ({s.academic_year})</option>
                ))}
              </select>
            </div>
          </div>
        </div>
      )}

      {/* SGPA & CGPA Table */}
      <div className="table-card">
        <div className="table-wrapper">
          <table className="custom-table">
            <thead>
              <tr>
                <th className="sortable-th" onClick={() => toggleSort('student_id')}>
                  Student ID <ArrowUpDown size={13} />
                </th>
                <th className="sortable-th" onClick={() => toggleSort('name')}>
                  Student Name <ArrowUpDown size={13} />
                </th>
                <th>Department & Batch</th>
                <th className="sortable-th" onClick={() => toggleSort('credits_earned')}>
                  Credits (Earned/Att.) <ArrowUpDown size={13} />
                </th>
                <th className="sortable-th" onClick={() => toggleSort('semester_sgpa')}>
                  Semester SGPA <ArrowUpDown size={13} />
                </th>
                <th className="sortable-th" onClick={() => toggleSort('cgpa')}>
                  Overall CGPA <ArrowUpDown size={13} />
                </th>
                <th>Standing</th>
                <th style={{ textAlign: 'right' }}>Actions</th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                <tr>
                  <td colSpan="8" className="table-empty">
                    <div className="loading-spinner"></div>
                    <p>Calculating SGPA & CGPA records...</p>
                  </td>
                </tr>
              ) : pagedRows.length === 0 ? (
                <tr>
                  <td colSpan="8" className="table-empty">
                    <Award size={36} className="empty-icon" />
                    <h4>No Academic Performance Records Found</h4>
                  </td>
                </tr>
              ) : (
                pagedRows.map((stu) => (
                  <React.Fragment key={stu.id}>
                    <tr>
                      <td><span className="id-badge">{stu.student_id}</span></td>
                      <td>
                        <strong>{stu.name}</strong>
                        <div className="stu-sub">{stu.program}</div>
                      </td>
                      <td>
                        <div>{stu.department}</div>
                        <div className="stu-sub">{stu.batch}</div>
                      </td>
                      <td>
                        <strong>{stu.credits_earned}</strong> / {stu.credits_attempted} cr
                      </td>
                      <td>
                        <span className="sgpa-tag"><strong>{stu.semester_sgpa}</strong></span>
                      </td>
                      <td>
                        <strong style={{ fontSize: '1rem', color: '#4f46e5' }}>{stu.cgpa}</strong> / 4.00
                      </td>
                      <td>
                        <span className={`badge ${stu.academic_standing === 'Academic Probation' ? 'badge-suspended' : 'badge-active'}`}>
                          {stu.academic_standing}
                        </span>
                      </td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            className="btn btn-secondary btn-sm"
                            onClick={() => setExpandedStudentId(expandedStudentId === stu.id ? null : stu.id)}
                          >
                            {expandedStudentId === stu.id ? 'Hide Semesters' : 'Semester Breakdown'}
                          </button>
                          <button
                            className="btn btn-primary btn-sm"
                            onClick={() => onOpenTranscriptModal(stu.id, 'transcript')}
                          >
                            <FileText size={14} /> Transcript
                          </button>
                        </div>
                      </td>
                    </tr>
                    {expandedStudentId === stu.id && (
                      <tr className="expanded-sem-row">
                        <td colSpan="8">
                          <div className="semester-breakdown-strip">
                            {stu.semesters.length === 0 ? (
                              <span className="text-secondary">No enrolled semesters yet.</span>
                            ) : (
                              stu.semesters.map((sem) => (
                                <div key={sem.semester_id} className="sem-mini-card">
                                  <div className="sem-mini-title">{sem.semester_name} ({sem.academic_year})</div>
                                  <div className="sem-mini-stats">
                                    <span>SGPA: <strong>{sem.sgpa}</strong></span>
                                    <span>Credits: {sem.credits_earned}/{sem.credits_attempted}</span>
                                  </div>
                                  <button
                                    className="btn-text-action"
                                    onClick={() => onOpenTranscriptModal(stu.id, 'report_card', sem.semester_id)}
                                  >
                                    View Report Card
                                  </button>
                                </div>
                              ))
                            )}
                          </div>
                        </td>
                      </tr>
                    )}
                  </React.Fragment>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Pagination */}
        <div className="table-footer pagination-footer">
          <span>Showing <strong>{pagedRows.length}</strong> of <strong>{sortedRows.length}</strong> students</span>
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
