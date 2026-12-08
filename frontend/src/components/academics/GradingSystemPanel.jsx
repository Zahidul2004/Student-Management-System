import React, { useState, useEffect, useCallback } from 'react';
import { Sliders, Plus, Edit3, Trash2, RotateCcw, Save, Shield, UserPlus, X } from 'lucide-react';
import { examAPI, authAPI } from '../../services/api';

export default function GradingSystemPanel({
  gradingScale,
  policies,
  onRefreshScale,
  onRefreshPolicies,
  showNotification,
  userRole
}) {
  const isAdmin = userRole === 'admin';
  const [subTab, setSubTab] = useState('scale'); // 'scale' | 'policies' | 'roles'

  // Tier Modal
  const [tierModalOpen, setTierModalOpen] = useState(false);
  const [editingTier, setEditingTier] = useState(null);
  const [tierForm, setTierForm] = useState({
    grade_letter: '',
    min_percentage: '',
    max_percentage: '',
    grade_point: '',
    remarks: '',
    is_passing: true
  });

  // Policies form
  const [policyForm, setPolicyForm] = useState({
    university_name: 'Student Management System',
    retake_policy: 'highest',
    include_failed_in_cgpa: 'true',
    incomplete_grade_policy: 'exclude',
    passing_percentage: '40'
  });
  const [savingPolicy, setSavingPolicy] = useState(false);

  // User Roles (Admin only)
  const [users, setUsers] = useState([]);
  const [userModalOpen, setUserModalOpen] = useState(false);
  const [userForm, setUserForm] = useState({ name: '', email: '', password: '', role: 'teacher' });

  useEffect(() => {
    if (policies) {
      setPolicyForm({
        university_name: policies.university_name || 'Student Management System',
        retake_policy: policies.retake_policy || 'highest',
        include_failed_in_cgpa: String(policies.include_failed_in_cgpa ?? 'true'),
        incomplete_grade_policy: policies.incomplete_grade_policy || 'exclude',
        passing_percentage: String(policies.passing_percentage || '40')
      });
    }
  }, [policies]);

  const loadUsers = useCallback(async () => {
    if (!isAdmin) return;
    try {
      const res = await authAPI.getUsers();
      setUsers(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, [isAdmin]);

  useEffect(() => {
    if (subTab === 'roles') loadUsers();
  }, [subTab, loadUsers]);

  const openAddTier = () => {
    setEditingTier(null);
    setTierForm({ grade_letter: '', min_percentage: '', max_percentage: '', grade_point: '', remarks: '', is_passing: true });
    setTierModalOpen(true);
  };

  const openEditTier = (tier) => {
    setEditingTier(tier);
    setTierForm({
      grade_letter: tier.grade_letter,
      min_percentage: tier.min_percentage,
      max_percentage: tier.max_percentage,
      grade_point: tier.grade_point,
      remarks: tier.remarks || '',
      is_passing: Boolean(tier.is_passing)
    });
    setTierModalOpen(true);
  };

  const handleSaveTier = async (e) => {
    e.preventDefault();
    try {
      if (editingTier) {
        await examAPI.updateGradeTier(editingTier.id, tierForm);
        showNotification('Grade tier updated!');
      } else {
        await examAPI.addGradeTier(tierForm);
        showNotification('Grade tier added!');
      }
      setTierModalOpen(false);
      onRefreshScale();
    } catch (err) {
      showNotification(err.message || 'Failed to save grade tier', 'error');
    }
  };

  const handleDeleteTier = async (id) => {
    if (!window.confirm('Delete this grade tier?')) return;
    try {
      await examAPI.deleteGradeTier(id);
      showNotification('Grade tier removed.');
      onRefreshScale();
    } catch (err) {
      showNotification(err.message || 'Failed to delete tier', 'error');
    }
  };

  const handleResetScale = async () => {
    if (!window.confirm('Reset grading scale to Student Management System defaults?')) return;
    try {
      await examAPI.resetGradingScale();
      showNotification('Grading scale reset to defaults!');
      onRefreshScale();
    } catch (err) {
      showNotification(err.message || 'Failed to reset grading scale', 'error');
    }
  };

  const handleSavePolicies = async (e) => {
    e.preventDefault();
    setSavingPolicy(true);
    try {
      await examAPI.updatePolicies(policyForm);
      showNotification('University policies updated & all student CGPAs recalculated!');
      onRefreshPolicies();
    } catch (err) {
      showNotification(err.message || 'Failed to update policies', 'error');
    } finally {
      setSavingPolicy(false);
    }
  };

  const handleCreateUser = async (e) => {
    e.preventDefault();
    try {
      await authAPI.createUser(userForm);
      showNotification(`Created ${userForm.role} account successfully!`);
      setUserModalOpen(false);
      setUserForm({ name: '', email: '', password: '', role: 'teacher' });
      loadUsers();
    } catch (err) {
      showNotification(err.message || 'Failed to create user', 'error');
    }
  };

  const handleRoleChange = async (userId, newRole) => {
    try {
      await authAPI.updateUserRole(userId, { role: newRole });
      showNotification('User role updated!');
      loadUsers();
    } catch (err) {
      showNotification(err.message || 'Failed to update role', 'error');
    }
  };

  return (
    <div className="panel-section">
      {/* Subnav */}
      <div className="academic-subnav-bar">
        <div className="subnav-tabs">
          <button className={`subnav-pill ${subTab === 'scale' ? 'active' : ''}`} onClick={() => setSubTab('scale')}>
            <Sliders size={16} />
            <span>Grading Scale ({gradingScale.length})</span>
          </button>
          <button className={`subnav-pill ${subTab === 'policies' ? 'active' : ''}`} onClick={() => setSubTab('policies')}>
            <Sliders size={16} />
            <span>Retake & GPA Policies</span>
          </button>
          {isAdmin && (
            <button className={`subnav-pill ${subTab === 'roles' ? 'active' : ''}`} onClick={() => setSubTab('roles')}>
              <Shield size={16} />
              <span>Roles & Instructors</span>
            </button>
          )}
        </div>

        {isAdmin && subTab === 'scale' && (
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            <button className="btn btn-secondary btn-sm" onClick={handleResetScale}>
              <RotateCcw size={15} /> Reset Defaults
            </button>
            <button className="btn btn-primary btn-sm" onClick={openAddTier}>
              <Plus size={15} /> Add Grade Tier
            </button>
          </div>
        )}
        {isAdmin && subTab === 'roles' && (
          <button className="btn btn-primary btn-sm" onClick={() => setUserModalOpen(true)}>
            <UserPlus size={15} /> Add Teacher / Admin
          </button>
        )}
      </div>

      {subTab === 'scale' && (
        <div className="table-card">
          <div className="table-wrapper">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Letter Grade</th>
                  <th>Min %</th>
                  <th>Max %</th>
                  <th>Grade Point (4.00)</th>
                  <th>Status</th>
                  <th>Remarks</th>
                  {isAdmin && <th style={{ textAlign: 'right' }}>Actions</th>}
                </tr>
              </thead>
              <tbody>
                {gradingScale.map((g) => (
                  <tr key={g.id || g.grade_letter}>
                    <td>
                      <span className={`grade-pill grade-${String(g.grade_letter).replace('+', '-plus').replace('-', '-minus').toLowerCase()}`}>
                        {g.grade_letter}
                      </span>
                    </td>
                    <td>{Number(g.min_percentage).toFixed(2)}%</td>
                    <td>{Number(g.max_percentage).toFixed(2)}%</td>
                    <td><strong>{Number(g.grade_point).toFixed(2)}</strong></td>
                    <td>
                      <span className={`badge ${g.is_passing ? 'badge-active' : 'badge-suspended'}`}>
                        {g.is_passing ? 'Passing' : 'Fail'}
                      </span>
                    </td>
                    <td>{g.remarks}</td>
                    {isAdmin && (
                      <td style={{ textAlign: 'right' }}>
                        <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                          <button className="action-btn btn-edit" onClick={() => openEditTier(g)}><Edit3 size={15} /></button>
                          <button className="action-btn btn-delete" onClick={() => handleDeleteTier(g.id)}><Trash2 size={15} /></button>
                        </div>
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {subTab === 'policies' && (
        <div className="exam-filter-card">
          <h3 style={{ marginBottom: '1rem' }}>System Academic & GPA Policies</h3>
          <form onSubmit={handleSavePolicies}>
            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Institution Name (Transcripts & Reports)</label>
                <input
                  type="text"
                  className="form-control"
                  disabled={!isAdmin}
                  value={policyForm.university_name}
                  onChange={(e) => setPolicyForm({ ...policyForm, university_name: e.target.value })}
                />
              </div>
              <div className="form-group">
                <label className="form-label">Retake / Repeated Course Policy</label>
                <select
                  className="form-control"
                  disabled={!isAdmin}
                  value={policyForm.retake_policy}
                  onChange={(e) => setPolicyForm({ ...policyForm, retake_policy: e.target.value })}
                >
                  <option value="highest">Highest Grade Counts (Best Attempt)</option>
                  <option value="latest">Latest Attempt Replaces Previous</option>
                  <option value="average">Average of All Attempts</option>
                </select>
              </div>
            </div>

            <div className="form-row">
              <div className="form-group">
                <label className="form-label">Failed Courses (F) in CGPA</label>
                <select
                  className="form-control"
                  disabled={!isAdmin}
                  value={policyForm.include_failed_in_cgpa}
                  onChange={(e) => setPolicyForm({ ...policyForm, include_failed_in_cgpa: e.target.value })}
                >
                  <option value="true">Include F (0.00 GP) in CGPA Denominator</option>
                  <option value="false">Exclude F Credits from CGPA Denominator</option>
                </select>
              </div>
              <div className="form-group">
                <label className="form-label">Incomplete Grade (I / IP) Policy</label>
                <select
                  className="form-control"
                  disabled={!isAdmin}
                  value={policyForm.incomplete_grade_policy}
                  onChange={(e) => setPolicyForm({ ...policyForm, incomplete_grade_policy: e.target.value })}
                >
                  <option value="exclude">Exclude from GPA Until Completed</option>
                  <option value="zero">Count as 0.00 Until Completed</option>
                </select>
              </div>
            </div>

            {isAdmin && (
              <div style={{ marginTop: '1rem' }}>
                <button type="submit" className="btn btn-primary" disabled={savingPolicy}>
                  <Save size={16} />
                  <span>{savingPolicy ? 'Saving & Recalculating...' : 'Save Policies & Recalculate All CGPAs'}</span>
                </button>
              </div>
            )}
          </form>
        </div>
      )}

      {subTab === 'roles' && isAdmin && (
        <div className="table-card">
          <div className="table-wrapper">
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Name</th>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Linked Student ID</th>
                </tr>
              </thead>
              <tbody>
                {users.map((u) => (
                  <tr key={u.id}>
                    <td><strong>{u.name}</strong></td>
                    <td>{u.email}</td>
                    <td>
                      <select
                        className="filter-select"
                        value={u.role}
                        onChange={(e) => handleRoleChange(u.id, e.target.value)}
                      >
                        <option value="admin">Admin</option>
                        <option value="teacher">Teacher (Instructor)</option>
                        <option value="student">Student</option>
                      </select>
                    </td>
                    <td>{u.linked_student_code || '—'}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Grade Tier Modal */}
      {tierModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>{editingTier ? 'Edit Grade Tier' : 'Add Grade Tier'}</h3>
              <button className="close-btn" onClick={() => setTierModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveTier}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Letter Grade *</label>
                    <input
                      type="text"
                      className="form-control"
                      required
                      value={tierForm.grade_letter}
                      onChange={(e) => setTierForm({ ...tierForm, grade_letter: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Grade Point (0-4) *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="4"
                      className="form-control"
                      required
                      value={tierForm.grade_point}
                      onChange={(e) => setTierForm({ ...tierForm, grade_point: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Min % *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      className="form-control"
                      required
                      value={tierForm.min_percentage}
                      onChange={(e) => setTierForm({ ...tierForm, min_percentage: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Max % *</label>
                    <input
                      type="number"
                      step="0.01"
                      min="0"
                      max="100"
                      className="form-control"
                      required
                      value={tierForm.max_percentage}
                      onChange={(e) => setTierForm({ ...tierForm, max_percentage: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Remarks</label>
                    <input
                      type="text"
                      className="form-control"
                      value={tierForm.remarks}
                      onChange={(e) => setTierForm({ ...tierForm, remarks: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Passing Status</label>
                    <select
                      className="form-control"
                      value={String(tierForm.is_passing)}
                      onChange={(e) => setTierForm({ ...tierForm, is_passing: e.target.value === 'true' })}
                    >
                      <option value="true">Passing</option>
                      <option value="false">Failing</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setTierModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Save Tier</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Create User Modal */}
      {userModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>Create Portal User (Teacher / Admin)</h3>
              <button className="close-btn" onClick={() => setUserModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleCreateUser}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Full Name *</label>
                  <input
                    type="text"
                    className="form-control"
                    required
                    value={userForm.name}
                    onChange={(e) => setUserForm({ ...userForm, name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Email *</label>
                  <input
                    type="email"
                    className="form-control"
                    required
                    value={userForm.email}
                    onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
                  />
                </div>
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Password *</label>
                    <input
                      type="password"
                      className="form-control"
                      minLength={6}
                      required
                      value={userForm.password}
                      onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Role *</label>
                    <select
                      className="form-control"
                      value={userForm.role}
                      onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                    >
                      <option value="teacher">Teacher (Instructor)</option>
                      <option value="admin">Administrator</option>
                      <option value="student">Student</option>
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setUserModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">Create Account</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
