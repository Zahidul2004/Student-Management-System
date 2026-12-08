import React from 'react';
import { 
  X, 
  User, 
  Mail, 
  Phone, 
  MapPin, 
  Calendar, 
  GraduationCap, 
  Building2, 
  BookOpen, 
  Edit3,
  FileText
} from 'lucide-react';

export default function StudentDetailsModal({ isOpen, onClose, student, onEditClick, onOpenTranscript, canEdit = true }) {
  if (!isOpen || !student) return null;

  return (
    <div className="modal-backdrop">
      <div className="modal-window modal-view">
        {/* Modal Header */}
        <div className="modal-header">
          <div className="view-header-title">
            <GraduationCap size={22} className="text-primary" />
            <h3>Student Profile & Details</h3>
          </div>
          <button className="modal-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Profile Header Box */}
        <div className="view-profile-banner">
          <div className="view-avatar">
            {student.first_name?.[0]}
            {student.last_name?.[0]}
          </div>
          <div className="view-profile-info">
            <h2>{student.first_name} {student.last_name}</h2>
            <div className="view-badges">
              <span className="badge badge-neutral">ID: {student.student_id}</span>
              <span className="badge badge-neutral">Section: {student.section || 'A'}</span>
              <span className="badge badge-neutral">{student.batch || 'Batch-2026'}</span>
              <span className={`badge badge-${(student.status || 'active').toLowerCase()}`}>
                {student.status}
              </span>
              <span className="badge badge-neutral">{student.year_of_study}</span>
              <span className="badge badge-success">CGPA: {Number(student.cgpa || 0).toFixed(2)}</span>
            </div>
          </div>
          <div style={{ display: 'flex', gap: '0.5rem' }}>
            {onOpenTranscript && (
              <button 
                className="btn btn-primary btn-sm" 
                onClick={() => onOpenTranscript(student.id)}
                title="View Academic Transcript"
              >
                <FileText size={16} />
                <span>Transcript</span>
              </button>
            )}
            {canEdit && (
              <button 
                className="btn btn-secondary btn-sm edit-profile-btn" 
                onClick={() => {
                  onClose();
                  onEditClick(student);
                }}
              >
                <Edit3 size={16} />
                <span>Edit</span>
              </button>
            )}
          </div>
        </div>

        {/* Details Grid */}
        <div className="view-details-grid">
          {/* Academic Info */}
          <div className="details-section">
            <h4>Academic Information</h4>
            <div className="detail-item">
              <Building2 size={18} className="detail-icon" />
              <div>
                <span className="detail-label">Department & Section</span>
                <span className="detail-value">{student.department} — Section {student.section || 'A'}</span>
              </div>
            </div>

            <div className="detail-item">
              <User size={18} className="detail-icon" />
              <div>
                <span className="detail-label">Academic Year</span>
                <span className="detail-value">{student.year_of_study}</span>
              </div>
            </div>

            <div className="detail-item">
              <BookOpen size={18} className="detail-icon" />
              <div>
                <span className="detail-label">Enrolled Course / Degree</span>
                <span className="detail-value">{student.course}</span>
              </div>
            </div>

            <div className="detail-item">
              <Calendar size={18} className="detail-icon" />
              <div>
                <span className="detail-label">Enrollment Date</span>
                <span className="detail-value">
                  {student.enrollment_date ? new Date(student.enrollment_date).toLocaleDateString() : 'N/A'}
                </span>
              </div>
            </div>
          </div>

          {/* Contact & Personal Info */}
          <div className="details-section">
            <h4>Contact & Personal Details</h4>
            <div className="detail-item">
              <Mail size={18} className="detail-icon" />
              <div>
                <span className="detail-label">Email Address</span>
                <span className="detail-value">{student.email}</span>
              </div>
            </div>

            <div className="detail-item">
              <Phone size={18} className="detail-icon" />
              <div>
                <span className="detail-label">Phone Number</span>
                <span className="detail-value">{student.phone || 'Not provided'}</span>
              </div>
            </div>

            <div className="detail-item">
              <MapPin size={18} className="detail-icon" />
              <div>
                <span className="detail-label">Residential Address</span>
                <span className="detail-value">{student.address || 'Not provided'}</span>
              </div>
            </div>

            <div className="detail-item">
              <Calendar size={18} className="detail-icon" />
              <div>
                <span className="detail-label">Record Created</span>
                <span className="detail-value">
                  {student.created_at ? new Date(student.created_at).toLocaleString() : 'N/A'}
                </span>
              </div>
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="modal-actions">
          <button className="btn btn-secondary" onClick={onClose}>
            Close
          </button>
        </div>
      </div>
    </div>
  );
}
