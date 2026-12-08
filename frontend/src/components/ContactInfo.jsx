import React, { useState, useEffect, useCallback } from 'react';
import {
  MapPin,
  Mail,
  Phone,
  Building2,
  MessageSquare,
  Edit3,
  Clock,
  Save,
  X,
  Plus,
  Trash2
} from 'lucide-react';
import { contactAPI } from '../services/api';

const FALLBACK_CONTACT = {
  intro_text: "We're here to help you with your academic journey.",
  mailing_address: {
    organization: 'Student Management System — Central Academic Office',
    street: '[Campus Road / Academic Building Placeholder, Block A]',
    city_postal: '[City Name, Postal Code 0000, Country]',
    office_hours: 'Sunday – Thursday, 9:00 AM – 5:00 PM'
  },
  admissions_general: {
    admissions_email: 'admissions@sms-placeholder.edu',
    admissions_phone: '+000-000-0100',
    general_email: 'info@sms-placeholder.edu',
    general_phone: '+000-000-0199',
    desk_note: 'Admissions & Student Support Desk (Editable placeholder information)'
  },
  departmental_contacts: [
    { department: 'Computer Science', email: 'cse.office@sms-placeholder.edu', phone: '+000-000-1000', office: 'Academic Building A, Floor 3' },
    { department: 'Electrical Engineering', email: 'eee.office@sms-placeholder.edu', phone: '+000-000-2000', office: 'Engineering Block B, Floor 2' },
    { department: 'Business Administration', email: 'bba.office@sms-placeholder.edu', phone: '+000-000-3000', office: 'Business Wing C, Floor 1' },
    { department: 'Civil Engineering', email: 'ce.office@sms-placeholder.edu', phone: '+000-000-4000', office: 'Engineering Block D, Floor 1' },
    { department: 'Mathematics & Physics', email: 'mathphys.office@sms-placeholder.edu', phone: '+000-000-5000', office: 'Science Complex E, Floor 4' },
    { department: 'Arts & Humanities', email: 'arts.office@sms-placeholder.edu', phone: '+000-000-6000', office: 'Humanities Wing F, Floor 2' }
  ]
};

export default function ContactInfo({ showNotification, userRole = 'student' }) {
  const isAdmin = userRole === 'admin';
  const [contact, setContact] = useState(FALLBACK_CONTACT);
  const [loading, setLoading] = useState(true);
  const [editOpen, setEditOpen] = useState(false);
  const [editForm, setEditForm] = useState(FALLBACK_CONTACT);

  const loadContact = useCallback(async () => {
    setLoading(true);
    try {
      const res = await contactAPI.get();
      if (res.data) {
        setContact(res.data);
      }
    } catch (err) {
      showNotification(err.message || 'Failed to load contact info.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showNotification]);

  useEffect(() => {
    loadContact();
  }, [loadContact]);

  const openEditModal = () => {
    setEditForm(JSON.parse(JSON.stringify(contact)));
    setEditOpen(true);
  };

  const handleSave = async (e) => {
    e.preventDefault();
    try {
      await contactAPI.update(editForm);
      setContact(editForm);
      setEditOpen(false);
      showNotification('Contact information updated!');
    } catch (err) {
      showNotification(err.message || 'Failed to update contact info.', 'error');
    }
  };

  const addDeptRow = () => {
    setEditForm((prev) => ({
      ...prev,
      departmental_contacts: [
        ...(prev.departmental_contacts || []),
        { department: '', email: '', phone: '', office: '' }
      ]
    }));
  };

  const removeDeptRow = (idx) => {
    setEditForm((prev) => ({
      ...prev,
      departmental_contacts: prev.departmental_contacts.filter((_, i) => i !== idx)
    }));
  };

  return (
    <div className="panel-section">
      {/* Banner */}
      <div className="welcome-banner">
        <div className="banner-text">
          <h2>Connect Info</h2>
          <p>{contact.intro_text || "We're here to help you with your academic journey."}</p>
        </div>
        <div className="banner-actions">
          {isAdmin && (
            <button className="btn btn-primary" onClick={openEditModal}>
              <Edit3 size={16} />
              <span>Edit Contact Info</span>
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="dash-card">
          <div className="dash-card-body">
            <div className="loading-spinner-box">
              <div className="spinner"></div>
              <p>Loading contact directory...</p>
            </div>
          </div>
        </div>
      ) : (
        <>
          {/* Top 2 Subsections: Mailing Address + Admissions & General Inquiries */}
          <div className="fees-two-col" style={{ marginBottom: '1.5rem' }}>
            {/* 1. Mailing Address */}
            <div className="dash-card fee-guideline-card">
              <div className="dash-card-header">
                <div className="title-with-icon">
                  <MapPin size={20} className="text-primary" />
                  <h3>Mailing Address</h3>
                </div>
                <span className="badge badge-neutral">Official Office</span>
              </div>
              <div className="dash-card-body contact-card-body">
                <div className="detail-item">
                  <Building2 size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Office / Institution</span>
                    <span className="detail-value">{contact.mailing_address?.organization}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <MapPin size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Street &amp; Building</span>
                    <span className="detail-value">{contact.mailing_address?.street}</span>
                    <span className="detail-value" style={{ fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
                      {contact.mailing_address?.city_postal}
                    </span>
                  </div>
                </div>
                <div className="detail-item">
                  <Clock size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Office Hours</span>
                    <span className="detail-value">{contact.mailing_address?.office_hours}</span>
                  </div>
                </div>
              </div>
            </div>

            {/* 2. Admissions & General Inquiries */}
            <div className="dash-card fee-guideline-card">
              <div className="dash-card-header">
                <div className="title-with-icon">
                  <MessageSquare size={20} className="text-primary" />
                  <h3>Admissions &amp; General Inquiries</h3>
                </div>
                <span className="badge badge-active">Support Desk</span>
              </div>
              <div className="dash-card-body contact-card-body">
                <div className="detail-item">
                  <Mail size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Admissions Office Email</span>
                    <span className="detail-value">{contact.admissions_general?.admissions_email}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <Phone size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">Admissions Helpline</span>
                    <span className="detail-value">{contact.admissions_general?.admissions_phone}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <Mail size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">General Inquiry Email</span>
                    <span className="detail-value">{contact.admissions_general?.general_email}</span>
                  </div>
                </div>
                <div className="detail-item">
                  <Phone size={18} className="detail-icon" />
                  <div>
                    <span className="detail-label">General Inquiry Phone</span>
                    <span className="detail-value">{contact.admissions_general?.general_phone}</span>
                  </div>
                </div>
                {contact.admissions_general?.desk_note && (
                  <p className="contact-note-pill">{contact.admissions_general.desk_note}</p>
                )}
              </div>
            </div>
          </div>

          {/* 3. Departmental Contacts */}
          <div className="dash-card">
            <div className="dash-card-header">
              <div className="title-with-icon">
                <Building2 size={20} className="text-primary" />
                <h3>Departmental Contacts</h3>
              </div>
              <span className="badge badge-neutral">
                {(contact.departmental_contacts || []).length} Departments
              </span>
            </div>
            <div className="dash-card-body">
              <div className="dept-contacts-grid">
                {(contact.departmental_contacts || []).map((dc, idx) => (
                  <div key={idx} className="dept-contact-card">
                    <h4>{dc.department}</h4>
                    <div className="faculty-meta-line">
                      <Mail size={15} className="detail-icon" />
                      <span>{dc.email}</span>
                    </div>
                    <div className="faculty-meta-line">
                      <Phone size={15} className="detail-icon" />
                      <span>{dc.phone}</span>
                    </div>
                    {dc.office && (
                      <div className="faculty-meta-line">
                        <MapPin size={15} className="detail-icon" />
                        <span>{dc.office}</span>
                      </div>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        </>
      )}

      {/* Admin Edit Contact Info Modal */}
      {editOpen && (
        <div className="modal-backdrop">
          <div className="modal-window" style={{ maxWidth: '720px' }}>
            <div className="modal-header">
              <h3>Edit Connect Info Placeholders</h3>
              <button className="modal-close-btn" onClick={() => setEditOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSave} className="modal-form">
              <div className="form-group">
                <label>Introductory Text</label>
                <input
                  type="text"
                  value={editForm.intro_text || ''}
                  onChange={(e) => setEditForm({ ...editForm, intro_text: e.target.value })}
                />
              </div>

              <h4 style={{ margin: '1rem 0 0.5rem', fontSize: '0.95rem' }}>Mailing Address</h4>
              <div className="form-grid">
                <div className="form-group">
                  <label>Organization</label>
                  <input
                    type="text"
                    value={editForm.mailing_address?.organization || ''}
                    onChange={(e) => setEditForm({
                      ...editForm,
                      mailing_address: { ...editForm.mailing_address, organization: e.target.value }
                    })}
                  />
                </div>
                <div className="form-group">
                  <label>Street &amp; Building</label>
                  <input
                    type="text"
                    value={editForm.mailing_address?.street || ''}
                    onChange={(e) => setEditForm({
                      ...editForm,
                      mailing_address: { ...editForm.mailing_address, street: e.target.value }
                    })}
                  />
                </div>
                <div className="form-group">
                  <label>City &amp; Postal Code</label>
                  <input
                    type="text"
                    value={editForm.mailing_address?.city_postal || ''}
                    onChange={(e) => setEditForm({
                      ...editForm,
                      mailing_address: { ...editForm.mailing_address, city_postal: e.target.value }
                    })}
                  />
                </div>
                <div className="form-group">
                  <label>Office Hours</label>
                  <input
                    type="text"
                    value={editForm.mailing_address?.office_hours || ''}
                    onChange={(e) => setEditForm({
                      ...editForm,
                      mailing_address: { ...editForm.mailing_address, office_hours: e.target.value }
                    })}
                  />
                </div>
              </div>

              <h4 style={{ margin: '1rem 0 0.5rem', fontSize: '0.95rem' }}>Admissions &amp; General Inquiries</h4>
              <div className="form-grid">
                <div className="form-group">
                  <label>Admissions Email</label>
                  <input
                    type="email"
                    value={editForm.admissions_general?.admissions_email || ''}
                    onChange={(e) => setEditForm({
                      ...editForm,
                      admissions_general: { ...editForm.admissions_general, admissions_email: e.target.value }
                    })}
                  />
                </div>
                <div className="form-group">
                  <label>Admissions Phone</label>
                  <input
                    type="text"
                    value={editForm.admissions_general?.admissions_phone || ''}
                    onChange={(e) => setEditForm({
                      ...editForm,
                      admissions_general: { ...editForm.admissions_general, admissions_phone: e.target.value }
                    })}
                  />
                </div>
                <div className="form-group">
                  <label>General Inquiry Email</label>
                  <input
                    type="email"
                    value={editForm.admissions_general?.general_email || ''}
                    onChange={(e) => setEditForm({
                      ...editForm,
                      admissions_general: { ...editForm.admissions_general, general_email: e.target.value }
                    })}
                  />
                </div>
                <div className="form-group">
                  <label>General Inquiry Phone</label>
                  <input
                    type="text"
                    value={editForm.admissions_general?.general_phone || ''}
                    onChange={(e) => setEditForm({
                      ...editForm,
                      admissions_general: { ...editForm.admissions_general, general_phone: e.target.value }
                    })}
                  />
                </div>
              </div>

              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', margin: '1rem 0 0.5rem' }}>
                <h4 style={{ fontSize: '0.95rem' }}>Departmental Contacts</h4>
                <button type="button" className="btn btn-secondary btn-sm" onClick={addDeptRow}>
                  <Plus size={14} /> Add Department
                </button>
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem', maxHeight: '220px', overflowY: 'auto' }}>
                {(editForm.departmental_contacts || []).map((dc, idx) => (
                  <div key={idx} className="dept-edit-row">
                    <input
                      type="text"
                      placeholder="Department"
                      value={dc.department}
                      onChange={(e) => {
                        const copy = [...editForm.departmental_contacts];
                        copy[idx] = { ...copy[idx], department: e.target.value };
                        setEditForm({ ...editForm, departmental_contacts: copy });
                      }}
                    />
                    <input
                      type="email"
                      placeholder="Email"
                      value={dc.email}
                      onChange={(e) => {
                        const copy = [...editForm.departmental_contacts];
                        copy[idx] = { ...copy[idx], email: e.target.value };
                        setEditForm({ ...editForm, departmental_contacts: copy });
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Phone"
                      value={dc.phone}
                      onChange={(e) => {
                        const copy = [...editForm.departmental_contacts];
                        copy[idx] = { ...copy[idx], phone: e.target.value };
                        setEditForm({ ...editForm, departmental_contacts: copy });
                      }}
                    />
                    <input
                      type="text"
                      placeholder="Office"
                      value={dc.office || ''}
                      onChange={(e) => {
                        const copy = [...editForm.departmental_contacts];
                        copy[idx] = { ...copy[idx], office: e.target.value };
                        setEditForm({ ...editForm, departmental_contacts: copy });
                      }}
                    />
                    <button type="button" className="action-btn btn-delete" onClick={() => removeDeptRow(idx)}>
                      <Trash2 size={14} />
                    </button>
                  </div>
                ))}
              </div>

              <div className="modal-actions">
                <button type="button" className="btn btn-secondary" onClick={() => setEditOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary"><Save size={16} /> Save Contact Info</button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
