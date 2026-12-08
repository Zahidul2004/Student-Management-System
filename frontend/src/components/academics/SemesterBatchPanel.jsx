import React, { useState, useMemo } from 'react';
import { Calendar, Layers, Plus, Edit3, Trash2, Search, X, ChevronLeft, ChevronRight } from 'lucide-react';
import { academicAPI } from '../../services/api';

export default function SemesterBatchPanel({
  semesters,
  batches,
  onRefreshSemesters,
  onRefreshBatches,
  showNotification,
  userRole
}) {
  const isAdmin = userRole === 'admin';
  const [subView, setSubView] = useState('semesters'); // 'semesters' | 'batches'
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Semester Modal
  const [semModalOpen, setSemModalOpen] = useState(false);
  const [editingSem, setEditingSem] = useState(null);
  const [semForm, setSemForm] = useState({
    name: 'Spring Semester',
    academic_year: '2025-2026',
    academic_session: '2025-2026',
    start_date: '2026-01-01',
    end_date: '2026-06-30',
    status: 'Ongoing',
    description: ''
  });

  // Batch Modal
  const [batchModalOpen, setBatchModalOpen] = useState(false);
  const [editingBatch, setEditingBatch] = useState(null);
  const [batchForm, setBatchForm] = useState({
    batch_name: 'Batch-2026',
    academic_session: '2025-2026',
    department: 'Computer Science',
    program: 'B.Sc. Computer Science',
    status: 'Active'
  });

  const handleSemesterNameChange = (nameVal) => {
    const yearSuffix = semForm.academic_year.split('-')[1] || '2026';
    let sDate = semForm.start_date;
    let eDate = semForm.end_date;
    if (nameVal === 'Spring Semester') {
      sDate = `${yearSuffix}-01-01`;
      eDate = `${yearSuffix}-06-30`;
    } else if (nameVal === 'Summer Semester') {
      sDate = `${yearSuffix}-07-01`;
      eDate = `${yearSuffix}-12-31`;
    }
    setSemForm((p) => ({ ...p, name: nameVal, start_date: sDate, end_date: eDate }));
  };

  const openCreateSemester = () => {
    setEditingSem(null);
    setSemForm({
      name: 'Spring Semester',
      academic_year: '2025-2026',
      academic_session: '2025-2026',
      start_date: '2026-01-01',
      end_date: '2026-06-30',
      status: 'Ongoing',
      description: ''
    });
    setSemModalOpen(true);
  };

  const openEditSemester = (sem) => {
    setEditingSem(sem);
    setSemForm({
      name: sem.name,
      academic_year: sem.academic_year,
      academic_session: sem.academic_session || sem.academic_year,
      start_date: sem.start_date ? sem.start_date.slice(0, 10) : '',
      end_date: sem.end_date ? sem.end_date.slice(0, 10) : '',
      status: sem.status,
      description: sem.description || ''
    });
    setSemModalOpen(true);
  };

  const handleSaveSemester = async (e) => {
    e.preventDefault();
    try {
      if (editingSem) {
        await academicAPI.updateSemester(editingSem.id, semForm);
        showNotification('Semester updated successfully!');
      } else {
        await academicAPI.createSemester(semForm);
        showNotification('Semester created successfully!');
      }
      setSemModalOpen(false);
      onRefreshSemesters();
    } catch (err) {
      showNotification(err.message || 'Failed to save semester', 'error');
    }
  };

  const handleDeleteSemester = async (id) => {
    if (!window.confirm('Delete this semester? Associated course mappings will be unlinked and enrollments removed.')) return;
    try {
      await academicAPI.deleteSemester(id);
      showNotification('Semester deleted.');
      onRefreshSemesters();
    } catch (err) {
      showNotification(err.message || 'Failed to delete semester', 'error');
    }
  };

  const openCreateBatch = () => {
    setEditingBatch(null);
    setBatchForm({
      batch_name: 'Batch-2026',
      academic_session: '2025-2026',
      department: 'Computer Science',
      program: 'B.Sc. Computer Science',
      status: 'Active'
    });
    setBatchModalOpen(true);
  };

  const openEditBatch = (b) => {
    setEditingBatch(b);
    setBatchForm({
      batch_name: b.batch_name,
      academic_session: b.academic_session,
      department: b.department,
      program: b.program,
      status: b.status
    });
    setBatchModalOpen(true);
  };

  const handleSaveBatch = async (e) => {
    e.preventDefault();
    try {
      if (editingBatch) {
        await academicAPI.updateBatch(editingBatch.id, batchForm);
        showNotification('Academic batch updated!');
      } else {
        await academicAPI.createBatch(batchForm);
        showNotification('Academic batch created!');
      }
      setBatchModalOpen(false);
      onRefreshBatches();
    } catch (err) {
      showNotification(err.message || 'Failed to save batch', 'error');
    }
  };

  const handleDeleteBatch = async (id) => {
    if (!window.confirm('Delete this academic batch?')) return;
    try {
      await academicAPI.deleteBatch(id);
      showNotification('Batch deleted.');
      onRefreshBatches();
    } catch (err) {
      showNotification(err.message || 'Failed to delete batch', 'error');
    }
  };

  const filteredItems = useMemo(() => {
    const source = subView === 'semesters' ? semesters : batches;
    return source.filter((item) => {
      const text = JSON.stringify(item).toLowerCase();
      const matchSearch = !search.trim() || text.includes(search.toLowerCase());
      const matchStatus = !statusFilter || item.status === statusFilter;
      return matchSearch && matchStatus;
    });
  }, [subView, semesters, batches, search, statusFilter]);

  const totalPages = Math.max(1, Math.ceil(filteredItems.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedItems = filteredItems.slice((safePage - 1) * pageSize, safePage * pageSize);

  return (
    <div className="panel-section">
      {/* Sub-Header Controls */}
      <div className="academic-subnav-bar">
        <div className="subnav-tabs">
          <button
            className={`subnav-pill ${subView === 'semesters' ? 'active' : ''}`}
            onClick={() => { setSubView('semesters'); setPage(1); setStatusFilter(''); }}
          >
            <Calendar size={16} />
            <span>Semesters ({semesters.length})</span>
          </button>
          <button
            className={`subnav-pill ${subView === 'batches' ? 'active' : ''}`}
            onClick={() => { setSubView('batches'); setPage(1); setStatusFilter(''); }}
          >
            <Layers size={16} />
            <span>Academic Sessions & Batches ({batches.length})</span>
          </button>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
          {isAdmin && subView === 'semesters' && (
            <button className="btn btn-primary btn-sm" onClick={openCreateSemester}>
              <Plus size={16} /> Add Semester
            </button>
          )}
          {isAdmin && subView === 'batches' && (
            <button className="btn btn-primary btn-sm" onClick={openCreateBatch}>
              <Plus size={16} /> Add Session / Batch
            </button>
          )}
        </div>
      </div>

      {/* Search & Status Filter */}
      <div className="action-bar" style={{ marginTop: 0 }}>
        <div className="search-filter-group">
          <div className="search-box">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder={subView === 'semesters' ? 'Search semesters or academic year...' : 'Search batches, sessions, programs...'}
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            {search && <button className="clear-btn" onClick={() => setSearch('')}>×</button>}
          </div>
          <div className="select-filter">
            <select value={statusFilter} onChange={(e) => { setStatusFilter(e.target.value); setPage(1); }}>
              <option value="">All Statuses</option>
              {subView === 'semesters' ? (
                <>
                  <option value="Ongoing">Ongoing</option>
                  <option value="Upcoming">Upcoming</option>
                  <option value="Completed">Completed</option>
                </>
              ) : (
                <>
                  <option value="Active">Active</option>
                  <option value="Upcoming">Upcoming</option>
                  <option value="Completed">Completed</option>
                </>
              )}
            </select>
          </div>
        </div>
      </div>

      {/* Table */}
      <div className="table-card">
        <div className="table-wrapper">
          {subView === 'semesters' ? (
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Semester Name</th>
                  <th>Academic Session / Year</th>
                  <th>Duration (6 Months)</th>
                  <th>Status</th>
                  <th>Courses</th>
                  <th>Enrolled Students</th>
                  {isAdmin && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {pagedItems.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="table-empty">
                      <Calendar size={36} className="empty-icon" />
                      <h4>No Semesters Found</h4>
                    </td>
                  </tr>
                ) : (
                  pagedItems.map((sem) => (
                    <tr key={sem.id}>
                      <td>
                        <strong>{sem.name}</strong>
                        {sem.description && <div className="stu-sub">{sem.description}</div>}
                      </td>
                      <td>
                        <span className="code-badge">{sem.academic_session || sem.academic_year}</span>
                      </td>
                      <td>
                        <span className="text-secondary" style={{ fontSize: '0.85rem' }}>
                          {sem.start_date ? new Date(sem.start_date).toLocaleDateString() : 'N/A'} —{' '}
                          {sem.end_date ? new Date(sem.end_date).toLocaleDateString() : 'N/A'}
                        </span>
                      </td>
                      <td>
                        <span className={`status-pill status-${(sem.status || 'ongoing').toLowerCase()}`}>
                          {sem.status}
                        </span>
                      </td>
                      <td>{sem.course_count || 0} Courses</td>
                      <td>{sem.enrolled_student_count || 0} Students</td>
                      {isAdmin && (
                        <td style={{ textAlign: 'right' }}>
                          <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                            <button className="action-btn btn-edit" title="Edit Semester" onClick={() => openEditSemester(sem)}>
                              <Edit3 size={15} />
                            </button>
                            <button className="action-btn btn-delete" title="Delete Semester" onClick={() => handleDeleteSemester(sem.id)}>
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          ) : (
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Batch Name</th>
                  <th>Academic Session</th>
                  <th>Department</th>
                  <th>Program</th>
                  <th>Students</th>
                  <th>Status</th>
                  {isAdmin && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {pagedItems.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="table-empty">
                      <Layers size={36} className="empty-icon" />
                      <h4>No Batches Found</h4>
                    </td>
                  </tr>
                ) : (
                  pagedItems.map((b) => (
                    <tr key={b.id}>
                      <td><strong>{b.batch_name}</strong></td>
                      <td><span className="code-badge">{b.academic_session}</span></td>
                      <td><span className="badge badge-dept">{b.department}</span></td>
                      <td>{b.program}</td>
                      <td>{b.student_count || 0} Students</td>
                      <td>
                        <span className={`status-pill status-${(b.status || 'active').toLowerCase()}`}>{b.status}</span>
                      </td>
                      {isAdmin && (
                        <td style={{ textAlign: 'right' }}>
                          <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                            <button className="action-btn btn-edit" title="Edit Batch" onClick={() => openEditBatch(b)}>
                              <Edit3 size={15} />
                            </button>
                            <button className="action-btn btn-delete" title="Delete Batch" onClick={() => handleDeleteBatch(b.id)}>
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      )}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          )}
        </div>

        {/* Pagination */}
        <div className="table-footer pagination-footer">
          <span>Showing <strong>{pagedItems.length}</strong> of <strong>{filteredItems.length}</strong> records</span>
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

      {/* Semester Modal */}
      {semModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>{editingSem ? 'Edit Semester' : 'Add Academic Semester'}</h3>
              <button className="close-btn" onClick={() => setSemModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveSemester}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Semester Name *</label>
                  <select
                    className="form-control"
                    value={semForm.name}
                    onChange={(e) => handleSemesterNameChange(e.target.value)}
                  >
                    <option value="Spring Semester">Spring Semester (6 Months)</option>
                    <option value="Summer Semester">Summer Semester (6 Months)</option>
                    <option value="Fall Semester">Fall Semester</option>
                  </select>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Academic Year *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={semForm.academic_year}
                      onChange={(e) => setSemForm({ ...semForm, academic_year: e.target.value, academic_session: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Status</label>
                    <select
                      className="form-control"
                      value={semForm.status}
                      onChange={(e) => setSemForm({ ...semForm, status: e.target.value })}
                    >
                      <option value="Ongoing">Ongoing</option>
                      <option value="Upcoming">Upcoming</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Start Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={semForm.start_date}
                      onChange={(e) => setSemForm({ ...semForm, start_date: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End Date</label>
                    <input
                      type="date"
                      className="form-control"
                      value={semForm.end_date}
                      onChange={(e) => setSemForm({ ...semForm, end_date: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Description (Optional)</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Notes about this academic term"
                    value={semForm.description}
                    onChange={(e) => setSemForm({ ...semForm, description: e.target.value })}
                  />
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setSemModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingSem ? 'Save Changes' : 'Create Semester'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Batch Modal */}
      {batchModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>{editingBatch ? 'Edit Batch & Session' : 'Add Academic Batch & Session'}</h3>
              <button className="close-btn" onClick={() => setBatchModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveBatch}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Batch Name *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. Batch-2026"
                      required
                      value={batchForm.batch_name}
                      onChange={(e) => setBatchForm({ ...batchForm, batch_name: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Academic Session *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. 2025-2026"
                      required
                      value={batchForm.academic_session}
                      onChange={(e) => setBatchForm({ ...batchForm, academic_session: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Department *</label>
                  <select
                    className="form-control"
                    value={batchForm.department}
                    onChange={(e) => setBatchForm({ ...batchForm, department: e.target.value })}
                  >
                    <option value="Computer Science">Computer Science</option>
                    <option value="Electrical Engineering">Electrical Engineering</option>
                    <option value="Business Administration">Business Administration</option>
                    <option value="Civil Engineering">Civil Engineering</option>
                    <option value="Mathematics & Physics">Mathematics & Physics</option>
                  </select>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Program *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={batchForm.program}
                      onChange={(e) => setBatchForm({ ...batchForm, program: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Status</label>
                    <select
                      className="form-control"
                      value={batchForm.status}
                      onChange={(e) => setBatchForm({ ...batchForm, status: e.target.value })}
                    >
                      <option value="Active">Active</option>
                      <option value="Upcoming">Upcoming</option>
                      <option value="Completed">Completed</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setBatchModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingBatch ? 'Update Batch' : 'Create Batch'}</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
