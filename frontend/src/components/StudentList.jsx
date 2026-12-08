import React, { useState, useMemo } from 'react';
import {
  Search,
  Plus,
  Eye,
  Edit3,
  Trash2,
  Filter,
  GraduationCap,
  FileText,
  ArrowUpDown,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  AlertTriangle,
  CheckCircle2,
  AlertCircle,
  Lock,
  Building2,
  Calendar,
  Mail,
  Phone,
  BookOpen
} from 'lucide-react';
import { studentAPI } from '../services/api';

const DEFAULT_DEPARTMENTS = [
  'Computer Science',
  'Electrical Engineering',
  'Business Administration',
  'Civil Engineering',
  'Mathematics & Physics',
  'Arts & Humanities'
];

const YEAR_OPTIONS = ['1st Year', '2nd Year', '3rd Year', '4th Year', 'Postgraduate'];

export default function StudentList({
  students,
  loading,
  searchTerm,
  setSearchTerm,
  departmentFilter,
  setDepartmentFilter,
  yearFilter = '',
  setYearFilter = () => {},
  statusFilter,
  setStatusFilter,
  onOpenAddModal,
  onOpenEditModal,
  onOpenViewModal,
  onDeleteStudent,
  onOpenTranscript,
  onRefreshStudents,
  userRole = 'admin'
}) {
  const [deleteTarget, setDeleteTarget] = useState(null);
  const [batchFilter, setBatchFilter] = useState('');
  const [sortField, setSortField] = useState('id');
  const [sortAsc, setSortAsc] = useState(false);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  // Student-role verification search state
  const [verifyForm, setVerifyForm] = useState({
    name: '',
    student_id: '',
    department: '',
    year_of_study: ''
  });
  const [verifying, setVerifying] = useState(false);
  const [verifyError, setVerifyError] = useState('');
  const [verifiedStudent, setVerifiedStudent] = useState(null);

  const isAdmin = userRole === 'admin';
  const isStudent = userRole === 'student';

  const uniqueDepartments = useMemo(() => {
    const set = new Set([...DEFAULT_DEPARTMENTS, ...students.map((s) => s.department).filter(Boolean)]);
    return Array.from(set);
  }, [students]);

  const uniqueBatches = Array.from(
    new Set(students.map((s) => s.batch).filter(Boolean))
  );

  const filteredAndSorted = useMemo(() => {
    const list = students.filter((s) => {
      if (batchFilter && s.batch !== batchFilter) return false;
      if (yearFilter && s.year_of_study !== yearFilter) return false;
      return true;
    });

    list.sort((a, b) => {
      let va = a[sortField] ?? '';
      let vb = b[sortField] ?? '';
      if (sortField === 'cgpa' || sortField === 'id') {
        va = Number(va) || 0;
        vb = Number(vb) || 0;
        return sortAsc ? va - vb : vb - va;
      }
      return sortAsc
        ? String(va).localeCompare(String(vb))
        : String(vb).localeCompare(String(va));
    });
    return list;
  }, [students, batchFilter, yearFilter, sortField, sortAsc]);

  const totalPages = Math.max(1, Math.ceil(filteredAndSorted.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedStudents = filteredAndSorted.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (field) => {
    if (sortField === field) {
      setSortAsc(!sortAsc);
    } else {
      setSortField(field);
      setSortAsc(true);
    }
  };

  const handleStudentVerifySubmit = async (e) => {
    e.preventDefault();
    setVerifyError('');
    if (!verifyForm.name.trim() || !verifyForm.student_id.trim() || !verifyForm.department.trim() || !verifyForm.year_of_study.trim()) {
      setVerifyError('Please enter all four fields: Name, Student ID, Department, and Year.');
      return;
    }
    setVerifying(true);
    try {
      const res = await studentAPI.verifySearch(verifyForm);
      setVerifiedStudent(res.data);
      if (onRefreshStudents) onRefreshStudents();
    } catch (err) {
      setVerifiedStudent(null);
      setVerifyError(err.message || 'Verification failed. No matching student record found.');
    } finally {
      setVerifying(false);
    }
  };

  // ==========================================================
  // STUDENT PRIVACY PORTAL (Students can only verify & view own record)
  // ==========================================================
  if (isStudent) {
    const displayRecord = verifiedStudent;

    return (
      <div className="student-list-container">
        <div className="welcome-banner">
          <div className="banner-text">
            <h2>My Academic Record & Identity Verification</h2>
            <p>
              For student privacy, enter your exact Name, Student ID, Department, and Year to verify and view your personal academic information.
            </p>
          </div>
          <div className="role-access-pill">
            <Lock size={15} />
            <span>Private Student Access</span>
          </div>
        </div>

        <div className="dash-card" style={{ marginBottom: '1.5rem' }}>
          <div className="dash-card-header">
            <div className="title-with-icon">
              <ShieldCheck size={20} className="text-primary" />
              <h3>Search & Verify Your Student Record</h3>
            </div>
            <span className="badge badge-neutral">4-Field Verification</span>
          </div>

          <div className="dash-card-body">
            {verifyError && (
              <div className="alert alert-error" style={{ marginBottom: '1rem' }}>
                <AlertCircle size={18} />
                <span>{verifyError}</span>
              </div>
            )}

            <form onSubmit={handleStudentVerifySubmit}>
              <div className="verify-search-grid">
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Full Name *</label>
                  <input
                    type="text"
                    placeholder="e.g. Zahidul Islam"
                    value={verifyForm.name}
                    onChange={(e) => setVerifyForm({ ...verifyForm, name: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Student ID *</label>
                  <input
                    type="text"
                    placeholder="e.g. STU-1001 or 232"
                    value={verifyForm.student_id}
                    onChange={(e) => setVerifyForm({ ...verifyForm, student_id: e.target.value })}
                    required
                  />
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Department *</label>
                  <input
                    type="text"
                    list="student-dept-options"
                    placeholder="e.g. Computer Science"
                    value={verifyForm.department}
                    onChange={(e) => setVerifyForm({ ...verifyForm, department: e.target.value })}
                    required
                  />
                  <datalist id="student-dept-options">
                    {uniqueDepartments.map((d) => (
                      <option key={d} value={d} />
                    ))}
                  </datalist>
                </div>

                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label>Academic Year *</label>
                  <select
                    value={verifyForm.year_of_study}
                    onChange={(e) => setVerifyForm({ ...verifyForm, year_of_study: e.target.value })}
                    required
                  >
                    <option value="">Select Year</option>
                    {YEAR_OPTIONS.map((y) => (
                      <option key={y} value={y}>{y}</option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="verify-search-actions">
                <button type="submit" className="btn btn-primary" disabled={verifying}>
                  <Search size={16} />
                  <span>{verifying ? 'Verifying...' : 'Verify & Search My Record'}</span>
                </button>
                {displayRecord && (
                  <button
                    type="button"
                    className="btn btn-secondary"
                    onClick={() => {
                      setVerifiedStudent(null);
                      setVerifyForm({ name: '', student_id: '', department: '', year_of_study: '' });
                      setVerifyError('');
                    }}
                  >
                    Clear Search
                  </button>
                )}
              </div>
            </form>
          </div>
        </div>

        {displayRecord ? (
          <div className="dash-card">
            <div className="dash-card-header">
              <div className="title-with-icon">
                <CheckCircle2 size={20} style={{ color: 'var(--success)' }} />
                <h3>Verified Personal Academic Record</h3>
              </div>
              <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
                <button className="btn btn-secondary btn-sm" onClick={() => onOpenViewModal(displayRecord)}>
                  <Eye size={15} /> Full Profile
                </button>
                {onOpenTranscript && (
                  <button className="btn btn-primary btn-sm" onClick={() => onOpenTranscript(displayRecord.id)}>
                    <FileText size={15} /> Official Transcript
                  </button>
                )}
              </div>
            </div>

            <div className="dash-card-body">
              <div className="view-profile-banner" style={{ borderRadius: 'var(--radius-md)', border: '1px solid var(--border-color)', marginBottom: '1.25rem' }}>
                <div className="view-avatar">
                  {displayRecord.first_name?.[0] || 'S'}
                  {displayRecord.last_name?.[0] || ''}
                </div>
                <div className="view-profile-info">
                  <h2>{displayRecord.first_name} {displayRecord.last_name}</h2>
                  <div className="view-badges">
                    <span className="badge badge-neutral">ID: {displayRecord.student_id}</span>
                    <span className="badge badge-neutral">Section: {displayRecord.section || 'A'}</span>
                    <span className="badge badge-neutral">{displayRecord.year_of_study}</span>
                    <span className={`badge badge-${(displayRecord.status || 'active').toLowerCase()}`}>{displayRecord.status}</span>
                    <span className="badge badge-success">CGPA: {Number(displayRecord.cgpa || 0).toFixed(2)}</span>
                  </div>
                </div>
              </div>

              <div className="verified-student-grid">
                <div className="detail-item">
                  <Building2 size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Department & Section</span>
                    <span className="detail-value">{displayRecord.department} — Section {displayRecord.section || 'A'}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <BookOpen size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Program / Degree</span>
                    <span className="detail-value">{displayRecord.program || displayRecord.course}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <Calendar size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Year & Batch</span>
                    <span className="detail-value">{displayRecord.year_of_study} ({displayRecord.batch || 'Batch-2026'})</span>
                  </div>
                </div>
                <div className="detail-item">
                  <Mail size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Email</span>
                    <span className="detail-value">{displayRecord.email}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <Phone size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Phone</span>
                    <span className="detail-value">{displayRecord.phone || 'Not provided'}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <Calendar size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Enrollment Date</span>
                    <span className="detail-value">
                      {displayRecord.enrollment_date ? new Date(displayRecord.enrollment_date).toLocaleDateString() : 'N/A'}
                    </span>
                  </div>
                </div>
              </div>
            </div>
          </div>
        ) : (
          <div className="dash-card">
            <div className="dash-card-body">
              <div className="empty-state" style={{ padding: '1.5rem 1rem' }}>
                <Lock size={40} className="empty-icon" />
                <h4>Record Locked Until Verified</h4>
                <p>
                  Enter your Name, Student ID, Department, and Academic Year above to view your personal record. Access to other students&apos; records is strictly prohibited.
                </p>
              </div>
            </div>
          </div>
        )}
      </div>
    );
  }

  // ==========================================================
  // ADMIN / TEACHER STUDENT MANAGEMENT DIRECTORY
  // ==========================================================
  return (
    <div className="student-list-container">
      {/* Top Filter & Action Bar */}
      <div className="action-bar">
        <div className="search-filter-group">
          <div className="search-box">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder="Search by Name, Student ID, Department, Year, or Section..."
              value={searchTerm}
              onChange={(e) => {
                setSearchTerm(e.target.value);
                setPage(1);
              }}
            />
            {searchTerm && (
              <button className="clear-btn" onClick={() => setSearchTerm('')}>
                ×
              </button>
            )}
          </div>

          <div className="select-filter">
            <Filter size={16} className="filter-icon" />
            <select
              value={departmentFilter}
              onChange={(e) => {
                setDepartmentFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Departments</option>
              {uniqueDepartments.map((dept) => (
                <option key={dept} value={dept}>
                  {dept}
                </option>
              ))}
            </select>
          </div>

          <div className="select-filter">
            <select
              value={yearFilter}
              onChange={(e) => {
                setYearFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Years</option>
              {YEAR_OPTIONS.map((yr) => (
                <option key={yr} value={yr}>
                  {yr}
                </option>
              ))}
            </select>
          </div>

          <div className="select-filter">
            <select
              value={batchFilter}
              onChange={(e) => {
                setBatchFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Batches</option>
              {uniqueBatches.map((b) => (
                <option key={b} value={b}>
                  {b}
                </option>
              ))}
            </select>
          </div>

          <div className="select-filter">
            <select
              value={statusFilter}
              onChange={(e) => {
                setStatusFilter(e.target.value);
                setPage(1);
              }}
            >
              <option value="">All Statuses</option>
              <option value="Active">Active</option>
              <option value="Inactive">Inactive</option>
              <option value="Graduated">Graduated</option>
              <option value="Suspended">Suspended</option>
            </select>
          </div>
        </div>

        {isAdmin && (
          <button className="btn btn-primary" onClick={onOpenAddModal}>
            <Plus size={18} />
            <span>Add Student</span>
          </button>
        )}
      </div>

      {/* Main Student Table */}
      <div className="table-responsive">
        <table className="data-table">
          <thead>
            <tr>
              <th className="sortable-th" onClick={() => toggleSort('student_id')}>
                Student ID <ArrowUpDown size={13} />
              </th>
              <th className="sortable-th" onClick={() => toggleSort('first_name')}>
                Student Name <ArrowUpDown size={13} />
              </th>
              <th className="sortable-th" onClick={() => toggleSort('department')}>
                Department <ArrowUpDown size={13} />
              </th>
              <th className="sortable-th" onClick={() => toggleSort('section')}>
                Section <ArrowUpDown size={13} />
              </th>
              <th className="sortable-th" onClick={() => toggleSort('year_of_study')}>
                Year <ArrowUpDown size={13} />
              </th>
              <th className="sortable-th" onClick={() => toggleSort('cgpa')}>
                CGPA <ArrowUpDown size={13} />
              </th>
              <th>Status</th>
              <th className="text-center">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading ? (
              <tr>
                <td colSpan="8" className="text-center py-8">
                  <div className="loading-spinner-box">
                    <div className="spinner"></div>
                    <p>Loading student records...</p>
                  </div>
                </td>
              </tr>
            ) : pagedStudents.length === 0 ? (
              <tr>
                <td colSpan="8" className="text-center py-8">
                  <div className="empty-state">
                    <GraduationCap size={48} className="empty-icon" />
                    <h4>No Students Found</h4>
                    <p>
                      {searchTerm || departmentFilter || yearFilter || statusFilter || batchFilter
                        ? 'No records match your filters. Try resetting search filters.'
                        : 'No student records available.'}
                    </p>
                  </div>
                </td>
              </tr>
            ) : (
              pagedStudents.map((student) => (
                <tr key={student.id}>
                  <td className="font-mono font-bold text-primary">
                    {student.student_id}
                  </td>
                  <td>
                    <div className="student-profile-cell">
                      <div className="avatar-circle">
                        {student.first_name?.[0] || 'S'}
                        {student.last_name?.[0] || ''}
                      </div>
                      <div>
                        <div className="student-name">
                          {student.first_name} {student.last_name}
                        </div>
                        <div className="student-email-sub">{student.email}</div>
                      </div>
                    </div>
                  </td>
                  <td>
                    <div className="dept-cell-title">{student.department}</div>
                    <div className="course-cell-sub">{student.program || student.course}</div>
                  </td>
                  <td>
                    <span className="badge badge-section">Sec {student.section || 'A'}</span>
                  </td>
                  <td>
                    <span className="badge badge-neutral">{student.year_of_study}</span>
                    <div className="course-cell-sub" style={{ marginTop: '0.2rem' }}>
                      {student.batch || 'Batch-2026'}
                    </div>
                  </td>
                  <td>
                    <strong className="text-primary">{Number(student.cgpa || 0).toFixed(2)}</strong>
                  </td>
                  <td>
                    <span className={`badge badge-${(student.status || 'active').toLowerCase()}`}>
                      {student.status}
                    </span>
                  </td>
                  <td>
                    <div className="table-actions">
                      <button
                        className="action-btn btn-view"
                        title="View Details"
                        onClick={() => onOpenViewModal(student)}
                      >
                        <Eye size={17} />
                      </button>

                      {onOpenTranscript && (
                        <button
                          className="action-btn btn-transcript"
                          title="View Official Academic Transcript"
                          onClick={() => onOpenTranscript(student.id)}
                        >
                          <FileText size={17} />
                        </button>
                      )}

                      {isAdmin && (
                        <>
                          <button
                            className="action-btn btn-edit"
                            title="Edit Record"
                            onClick={() => onOpenEditModal(student)}
                          >
                            <Edit3 size={17} />
                          </button>

                          <button
                            className="action-btn btn-delete"
                            title="Remove Student"
                            onClick={() => setDeleteTarget(student)}
                          >
                            <Trash2 size={17} />
                          </button>
                        </>
                      )}
                    </div>
                  </td>
                </tr>
              ))
            )}
          </tbody>
        </table>
      </div>

      {/* Footer Info & Pagination */}
      <div className="table-footer pagination-footer">
        <span>
          Showing <strong>{pagedStudents.length}</strong> of <strong>{filteredAndSorted.length}</strong> student records
        </span>
        {totalPages > 1 && (
          <div className="pagination-controls">
            <button
              className="btn btn-secondary btn-sm"
              disabled={safePage <= 1}
              onClick={() => setPage((p) => Math.max(1, p - 1))}
            >
              <ChevronLeft size={15} /> Prev
            </button>
            <span className="page-indicator">
              Page {safePage} of {totalPages}
            </span>
            <button
              className="btn btn-secondary btn-sm"
              disabled={safePage >= totalPages}
              onClick={() => setPage((p) => Math.min(totalPages, p + 1))}
            >
              Next <ChevronRight size={15} />
            </button>
          </div>
        )}
      </div>

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="modal-backdrop">
          <div className="modal-window" style={{ maxWidth: '460px' }}>
            <div className="modal-header">
              <div className="title-with-icon">
                <AlertTriangle size={20} style={{ color: 'var(--danger)' }} />
                <h3>Confirm Student Removal</h3>
              </div>
              <button className="modal-close-btn" onClick={() => setDeleteTarget(null)}>
                ×
              </button>
            </div>
            <div style={{ padding: '1.25rem 1.5rem' }}>
              <p style={{ color: 'var(--text-secondary)', marginBottom: '1rem' }}>
                Are you sure you want to permanently remove this student record? Associated course enrollments and exam records will also be removed.
              </p>
              <div className="confirm-summary-box">
                <div><strong>Name:</strong> {deleteTarget.first_name} {deleteTarget.last_name}</div>
                <div><strong>Student ID:</strong> {deleteTarget.student_id}</div>
                <div><strong>Department & Section:</strong> {deleteTarget.department} (Sec {deleteTarget.section || 'A'})</div>
                <div><strong>Year:</strong> {deleteTarget.year_of_study}</div>
              </div>
            </div>
            <div className="modal-actions" style={{ padding: '0 1.5rem 1.25rem', borderTop: 'none', marginTop: 0 }}>
              <button type="button" className="btn btn-secondary" onClick={() => setDeleteTarget(null)}>
                Cancel
              </button>
              <button
                type="button"
                className="btn btn-danger"
                onClick={() => {
                  onDeleteStudent(deleteTarget.id);
                  setDeleteTarget(null);
                }}
              >
                <Trash2 size={16} />
                <span>Confirm Delete</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
