import React, { useState, useEffect, useMemo, useCallback } from 'react';
import {
  Users,
  Building2,
  Mail,
  Phone,
  MapPin,
  Award,
  Search,
  Plus,
  Edit3,
  Trash2,
  Eye,
  X,
  Save,
  BookOpen
} from 'lucide-react';
import { facultyAPI } from '../services/api';

const DEPARTMENTS = [
  'Computer Science',
  'Electrical Engineering',
  'Business Administration',
  'Civil Engineering',
  'Mathematics & Physics',
  'Arts & Humanities'
];

export default function FacultyMembers({ showNotification, userRole = 'student' }) {
  const isAdmin = userRole === 'admin';
  const [faculty, setFaculty] = useState([]);
  const [loading, setLoading] = useState(true);
  const [selectedDept, setSelectedDept] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

  const [viewProfile, setViewProfile] = useState(null);
  const [formOpen, setFormOpen] = useState(false);
  const [editingFaculty, setEditingFaculty] = useState(null);
  const [deleteTarget, setDeleteTarget] = useState(null);

  const [form, setForm] = useState({
    name: '',
    designation: 'Assistant Professor',
    department: 'Computer Science',
    email: '',
    phone: '',
    office_room: '',
    qualification: '',
    specialization: '',
    bio: ''
  });

  const loadFaculty = useCallback(async () => {
    setLoading(true);
    try {
      const res = await facultyAPI.getAll();
      setFaculty(res.data || []);
    } catch (err) {
      showNotification(err.message || 'Failed to load faculty members.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showNotification]);

  useEffect(() => {
    loadFaculty();
  }, [loadFaculty]);

  const allDepartments = useMemo(() => {
    const set = new Set([...DEPARTMENTS, ...faculty.map((f) => f.department).filter(Boolean)]);
    return Array.from(set);
  }, [faculty]);

  const filteredFaculty = useMemo(() => {
    return faculty.filter((f) => {
      if (selectedDept && f.department !== selectedDept) return false;
      if (searchTerm.trim()) {
        const q = searchTerm.toLowerCase();
        return (
          (f.name || '').toLowerCase().includes(q) ||
          (f.designation || '').toLowerCase().includes(q) ||
          (f.department || '').toLowerCase().includes(q) ||
          (f.email || '').toLowerCase().includes(q) ||
          (f.specialization || '').toLowerCase().includes(q)
        );
      }
      return true;
    });
  }, [faculty, selectedDept, searchTerm]);

  const groupedByDepartment = useMemo(() => {
    const groups = new Map();
    for (const member of filteredFaculty) {
      const dept = member.department || 'General';
      if (!groups.has(dept)) groups.set(dept, []);
      groups.get(dept).push(member);
    }
    return Array.from(groups.entries());
  }, [filteredFaculty]);

  const openAdd = () => {
    setEditingFaculty(null);
    setForm({
      name: '',
      designation: 'Assistant Professor',
      department: selectedDept || 'Computer Science',
      email: '',
      phone: '',
      office_room: '',
      qualification: '',
      specialization: '',
      bio: ''
    });
    setFormOpen(true);
  };

  const openEdit = (member) => {
    setEditingFaculty(member);
    setForm({
      name: member.name || '',
      designation: member.designation || '',
      department: member.department || 'Computer Science',
      email: member.email || '',
      phone: member.phone || '',
      office_room: member.office_room || '',
      qualification: member.qualification || '',
      specialization: member.specialization || '',
      bio: member.bio || ''
    });
    setFormOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      if (editingFaculty) {
        await facultyAPI.update(editingFaculty.id, form);
        showNotification('Faculty profile updated successfully!');
      } else {
        await facultyAPI.create(form);
        showNotification('Faculty member added successfully!');
      }
      setFormOpen(false);
      loadFaculty();
    } catch (err) {
      showNotification(err.message || 'Failed to save faculty member.', 'error');
    }
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    try {
      await facultyAPI.delete(deleteTarget.id);
      showNotification('Faculty member removed.');
      setDeleteTarget(null);
      loadFaculty();
    } catch (err) {
      showNotification(err.message || 'Failed to delete faculty member.', 'error');
    }
  };

  return (
    <div className="panel-section">
      {/* Header Banner */}
      <div className="welcome-banner">
        <div className="banner-text">
          <h2>Faculty Members Directory</h2>
          <p>
            Browse department-wise faculty profiles, academic designations, specializations, and contact emails.
          </p>
        </div>
        <div className="banner-actions">
          {isAdmin && (
            <button className="btn btn-primary" onClick={openAdd}>
              <Plus size={18} />
              <span>Add Faculty Member</span>
            </button>
          )}
        </div>
      </div>

      {/* Department Navigation Pills + Search */}
      <div className="faculty-filter-card">
        <div className="dept-pills-row">
          <button
            className={`dept-pill ${selectedDept === '' ? 'active' : ''}`}
            onClick={() => setSelectedDept('')}
          >
            All Departments ({faculty.length})
          </button>
          {allDepartments.map((dept) => {
            const count = faculty.filter((f) => f.department === dept).length;
            if (count === 0 && !selectedDept) return null;
            return (
              <button
                key={dept}
                className={`dept-pill ${selectedDept === dept ? 'active' : ''}`}
                onClick={() => setSelectedDept(dept)}
              >
                {dept} ({count})
              </button>
            );
          })}
        </div>

        <div className="search-box" style={{ maxWidth: '420px', width: '100%' }}>
          <Search size={18} className="search-icon" />
          <input
            type="text"
            placeholder="Search by faculty name, designation, specialization, or email..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
          />
          {searchTerm && (
            <button className="clear-btn" onClick={() => setSearchTerm('')}>×</button>
          )}
        </div>
      </div>

      {/* Department-Wise Faculty Sections */}
      {loading ? (
        <div className="dash-card">
          <div className="dash-card-body">
            <div className="loading-spinner-box">
              <div className="spinner"></div>
              <p>Loading faculty directory...</p>
            </div>
          </div>
        </div>
      ) : groupedByDepartment.length === 0 ? (
        <div className="dash-card">
          <div className="dash-card-body">
            <div className="empty-state">
              <Users size={44} className="empty-icon" />
              <h4>No Faculty Profiles Found</h4>
              <p>Try clearing the department filter or search term.</p>
            </div>
          </div>
        </div>
      ) : (
        <div className="faculty-departments-stack">
          {groupedByDepartment.map(([deptName, members]) => (
            <section key={deptName} className="faculty-dept-section">
              <div className="faculty-dept-header">
                <div className="title-with-icon">
                  <Building2 size={20} className="text-primary" />
                  <h3>Department of {deptName}</h3>
                </div>
                <span className="badge badge-neutral">
                  {members.length} {members.length === 1 ? 'Member' : 'Members'}
                </span>
              </div>

              <div className="faculty-cards-grid">
                {members.map((member) => {
                  const initials = member.name
                    .split(' ')
                    .filter((part) => !['Dr.', 'Prof.', 'Mr.', 'Ms.', 'Mrs.'].includes(part))
                    .slice(0, 2)
                    .map((p) => p[0])
                    .join('')
                    .toUpperCase() || 'FM';

                  return (
                    <article key={member.id} className="faculty-card">
                      <div className="faculty-card-top">
                        <div className="faculty-avatar">{initials}</div>
                        <div className="faculty-head-meta">
                          <h4>{member.name}</h4>
                          <span className="faculty-designation-badge">{member.designation}</span>
                          <div className="faculty-dept-sub">{member.department}</div>
                        </div>
                      </div>

                      <div className="faculty-card-info">
                        <div className="faculty-meta-line">
                          <Mail size={15} className="detail-icon" />
                          <a href={`mailto:${member.email}`}>{member.email}</a>
                        </div>
                        {member.qualification && (
                          <div className="faculty-meta-line">
                            <Award size={15} className="detail-icon" />
                            <span>{member.qualification}</span>
                          </div>
                        )}
                        {member.specialization && (
                          <div className="faculty-meta-line">
                            <BookOpen size={15} className="detail-icon" />
                            <span>{member.specialization}</span>
                          </div>
                        )}
                        {member.bio && (
                          <p className="faculty-bio-snippet">{member.bio}</p>
                        )}
                      </div>

                      <div className="faculty-card-actions">
                        <button
                          className="btn btn-secondary btn-sm"
                          onClick={() => setViewProfile(member)}
                        >
                          <Eye size={14} /> View Profile
                        </button>
                        {isAdmin && (
                          <div style={{ display: 'flex', gap: '0.35rem' }}>
                            <button
                              className="action-btn btn-edit"
                              title="Edit Faculty Profile"
                              onClick={() => openEdit(member)}
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              className="action-btn btn-delete"
                              title="Remove Faculty Member"
                              onClick={() => setDeleteTarget(member)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}

      {/* Faculty Profile View Modal */}
      {viewProfile && (
        <div className="modal-backdrop">
          <div className="modal-window modal-view" style={{ maxWidth: '620px' }}>
            <div className="modal-header">
              <h3>Faculty Member Profile</h3>
              <button className="modal-close-btn" onClick={() => setViewProfile(null)}>
                <X size={20} />
              </button>
            </div>
            <div className="view-profile-banner">
              <div className="view-avatar">{viewProfile.name?.[0] || 'F'}</div>
              <div className="view-profile-info">
                <h2>{viewProfile.name}</h2>
                <div className="view-badges">
                  <span className="badge badge-active">{viewProfile.designation}</span>
                  <span className="badge badge-neutral">{viewProfile.department}</span>
                </div>
              </div>
            </div>

            <div style={{ padding: '1.25rem 1.5rem', display: 'grid', gap: '0.9rem' }}>
              <div className="detail-item">
                <Mail size={18} className="detail-icon" />
                <div>
                  <span className="detail-label">Email</span>
                  <span className="detail-value">{viewProfile.email}</span>
                </div>
              </div>
              {viewProfile.phone && (
                <div className="detail-item">
                  <Phone size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Phone</span>
                    <span className="detail-value">{viewProfile.phone}</span>
                  </div>
                </div>
              )}
              {viewProfile.office_room && (
                <div className="detail-item">
                  <MapPin size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Office</span>
                    <span className="detail-value">{viewProfile.office_room}</span>
                  </div>
                </div>
              )}
              {viewProfile.qualification && (
                <div className="detail-item">
                  <Award size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Qualification</span>
                    <span className="detail-value">{viewProfile.qualification}</span>
                  </div>
                </div>
              )}
              {viewProfile.specialization && (
                <div className="detail-item">
                  <BookOpen size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Research & Teaching Areas</span>
                    <span className="detail-value">{viewProfile.specialization}</span>
                  </div>
                </div>
              )}
              {viewProfile.bio && (
                <div className="details-section">
                  <h4>Academic Bio</h4>
                  <p style={{ color: 'var(--text-secondary)', fontSize: '0.92rem' }}>{viewProfile.bio}</p>
                </div>
              )}
            </div>
            <div className="modal-actions" style={{ padding: '0 1.5rem 1.25rem', borderTop: 'none' }}>
              <button className="btn btn-secondary" onClick={() => setViewProfile(null)}>Close</button>
            </div>
          </div>
        </div>
      )}

      {/* Admin Add/Edit Faculty Modal */}
      {formOpen && (
        <div className="modal-backdrop">
          <div className="modal-window">
            <div className="modal-header">
              <h3>{editingFaculty ? 'Edit Faculty Profile' : 'Add Faculty Member'}</h3>
              <button className="modal-close-btn" onClick={() => setFormOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSave} className="modal-form">
              <div className="form-grid">
                <div className="form-group">
                  <label>Full Name *</label>
                  <input
                    type="text"
                    required
                    value={form.name}
                    onChange={(e) => setForm({ ...form, name: e.target.value })}
                    placeholder="e.g. Dr. Aminul Islam"
                  />
                </div>
                <div className="form-group">
                  <label>Designation *</label>
                  <input
                    type="text"
                    required
                    value={form.designation}
                    onChange={(e) => setForm({ ...form, designation: e.target.value })}
                    placeholder="e.g. Associate Professor"
                  />
                </div>
                <div className="form-group">
                  <label>Department *</label>
                  <select
                    value={form.department}
                    onChange={(e) => setForm({ ...form, department: e.target.value })}
                    required
                  >
                    {allDepartments.map((d) => (
                      <option key={d} value={d}>{d}</option>
                    ))}
                  </select>
                </div>
                <div className="form-group">
                  <label>Email *</label>
                  <input
                    type="email"
                    required
                    value={form.email}
                    onChange={(e) => setForm({ ...form, email: e.target.value })}
                    placeholder="faculty@sms-placeholder.edu"
                  />
                </div>
                <div className="form-group">
                  <label>Phone</label>
                  <input
                    type="text"
                    value={form.phone}
                    onChange={(e) => setForm({ ...form, phone: e.target.value })}
                    placeholder="+000-000-0000"
                  />
                </div>
                <div className="form-group">
                  <label>Office Room</label>
                  <input
                    type="text"
                    value={form.office_room}
                    onChange={(e) => setForm({ ...form, office_room: e.target.value })}
                    placeholder="Academic Building A, Room 301"
                  />
                </div>
                <div className="form-group">
                  <label>Qualification</label>
                  <input
                    type="text"
                    value={form.qualification}
                    onChange={(e) => setForm({ ...form, qualification: e.target.value })}
                    placeholder="Ph.D. in Computer Science"
                  />
                </div>
                <div className="form-group">
                  <label>Specialization</label>
                  <input
                    type="text"
                    value={form.specialization}
                    onChange={(e) => setForm({ ...form, specialization: e.target.value })}
                    placeholder="AI, Databases, Software Engineering"
                  />
                </div>
              </div>
              <div className="form-group" style={{ marginTop: '0.75rem' }}>
                <label>Profile Bio</label>
                <textarea
                  rows={3}
                  value={form.bio}
                  onChange={(e) => setForm({ ...form, bio: e.target.value })}
                  placeholder="Short academic background and research focus..."
                />
              </div>
              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setFormOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">
                  <Save size={16} />
                  <span>{editingFaculty ? 'Save Changes' : 'Add Faculty'}</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Delete Confirmation Modal */}
      {deleteTarget && (
        <div className="modal-backdrop">
          <div className="modal-window" style={{ maxWidth: '440px' }}>
            <div className="modal-header">
              <h3>Confirm Removal</h3>
              <button className="modal-close-btn" onClick={() => setDeleteTarget(null)}>×</button>
            </div>
            <div style={{ padding: '1.25rem 1.5rem' }}>
              <p style={{ color: 'var(--text-secondary)' }}>
                Remove <strong>{deleteTarget.name}</strong> ({deleteTarget.designation}, {deleteTarget.department}) from the faculty directory?
              </p>
            </div>
            <div className="modal-actions" style={{ padding: '0 1.5rem 1.25rem', borderTop: 'none' }}>
              <button className="btn btn-secondary" onClick={() => setDeleteTarget(null)}>Cancel</button>
              <button className="btn btn-danger" onClick={handleDelete}>Remove Faculty</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
