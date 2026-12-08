import React, { useState, useEffect } from 'react';
import { X, Save, AlertCircle } from 'lucide-react';

export default function StudentFormModal({ isOpen, onClose, onSubmit, initialData, isEditMode }) {
  const [formData, setFormData] = useState({
    student_id: '',
    first_name: '',
    last_name: '',
    email: '',
    phone: '',
    department: 'Computer Science',
    section: 'A',
    course: '',
    program: '',
    batch: 'Batch-2026',
    year_of_study: '1st Year',
    address: '',
    enrollment_date: new Date().toISOString().slice(0, 10),
    status: 'Active'
  });

  const [error, setError] = useState('');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (initialData && isEditMode) {
      setFormData({
        student_id: initialData.student_id || '',
        first_name: initialData.first_name || '',
        last_name: initialData.last_name || '',
        email: initialData.email || '',
        phone: initialData.phone || '',
        department: initialData.department || 'Computer Science',
        section: initialData.section || 'A',
        course: initialData.course || '',
        program: initialData.program || initialData.course || '',
        batch: initialData.batch || 'Batch-2026',
        year_of_study: initialData.year_of_study || '1st Year',
        address: initialData.address || '',
        enrollment_date: initialData.enrollment_date ? initialData.enrollment_date.slice(0, 10) : new Date().toISOString().slice(0, 10),
        status: initialData.status || 'Active'
      });
    } else {
      // Reset form for create
      setFormData({
        student_id: `STU-${Math.floor(1000 + Math.random() * 9000)}`,
        first_name: '',
        last_name: '',
        email: '',
        phone: '',
        department: 'Computer Science',
        section: 'A',
        course: 'B.Sc. Computer Science',
        program: 'B.Sc. Computer Science',
        batch: 'Batch-2026',
        year_of_study: '1st Year',
        address: '',
        enrollment_date: new Date().toISOString().slice(0, 10),
        status: 'Active'
      });
    }
    setError('');
  }, [initialData, isEditMode, isOpen]);

  if (!isOpen) return null;

  const handleChange = (e) => {
    const { name, value } = e.target;
    setFormData((prev) => ({ ...prev, [name]: value }));
    setError('');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');

    // Form validation
    if (!formData.student_id.trim()) return setError('Student ID is required.');
    if (!formData.first_name.trim()) return setError('First Name is required.');
    if (!formData.last_name.trim()) return setError('Last Name is required.');
    if (!formData.email.trim()) return setError('Email is required.');
    if (!formData.department.trim()) return setError('Department is required.');
    if (!formData.section.trim()) return setError('Section is required.');
    if (!formData.course.trim()) return setError('Program / Course is required.');
    if (!formData.year_of_study.trim()) return setError('Year is required.');

    setSubmitting(true);
    try {
      await onSubmit(formData);
      onClose();
    } catch (err) {
      setError(err.message || 'Operation failed. Please try again.');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div className="modal-backdrop">
      <div className="modal-window">
        {/* Modal Header */}
        <div className="modal-header">
          <h3>{isEditMode ? 'Edit Student Record' : 'Add New Student Record'}</h3>
          <button className="modal-close-btn" onClick={onClose}>
            <X size={20} />
          </button>
        </div>

        {/* Modal Error Banner */}
        {error && (
          <div className="alert alert-error" style={{ margin: '1rem 1.5rem 0' }}>
            <AlertCircle size={18} />
            <span>{error}</span>
          </div>
        )}

        {/* Modal Body / Form */}
        <form onSubmit={handleSubmit} className="modal-form">
          <div className="form-grid">
            {/* Student ID */}
            <div className="form-group">
              <label>Student ID *</label>
              <input
                type="text"
                name="student_id"
                value={formData.student_id}
                onChange={handleChange}
                placeholder="e.g. STU-2024"
                required
              />
            </div>

            {/* Email */}
            <div className="form-group">
              <label>Email Address *</label>
              <input
                type="email"
                name="email"
                value={formData.email}
                onChange={handleChange}
                placeholder="student@example.com"
                required
              />
            </div>

            {/* First Name */}
            <div className="form-group">
              <label>First Name *</label>
              <input
                type="text"
                name="first_name"
                value={formData.first_name}
                onChange={handleChange}
                placeholder="John"
                required
              />
            </div>

            {/* Last Name */}
            <div className="form-group">
              <label>Last Name *</label>
              <input
                type="text"
                name="last_name"
                value={formData.last_name}
                onChange={handleChange}
                placeholder="Doe"
                required
              />
            </div>

            {/* Phone Number */}
            <div className="form-group">
              <label>Phone Number</label>
              <input
                type="text"
                name="phone"
                value={formData.phone}
                onChange={handleChange}
                placeholder="+1 555-0123"
              />
            </div>

            {/* Enrollment Date */}
            <div className="form-group">
              <label>Enrollment Date</label>
              <input
                type="date"
                name="enrollment_date"
                value={formData.enrollment_date}
                onChange={handleChange}
              />
            </div>

            {/* Department */}
            <div className="form-group">
              <label>Department *</label>
              <select name="department" value={formData.department} onChange={handleChange} required>
                <option value="Computer Science">Computer Science</option>
                <option value="Electrical Engineering">Electrical Engineering</option>
                <option value="Business Administration">Business Administration</option>
                <option value="Civil Engineering">Civil Engineering</option>
                <option value="Mathematics & Physics">Mathematics & Physics</option>
                <option value="Arts & Humanities">Arts & Humanities</option>
                {!['Computer Science', 'Electrical Engineering', 'Business Administration', 'Civil Engineering', 'Mathematics & Physics', 'Arts & Humanities'].includes(formData.department) && formData.department && (
                  <option value={formData.department}>{formData.department}</option>
                )}
              </select>
            </div>

            {/* Section */}
            <div className="form-group">
              <label>Section *</label>
              <input
                type="text"
                name="section"
                list="section-suggestions"
                value={formData.section}
                onChange={handleChange}
                placeholder="e.g. A, B, C"
                required
              />
              <datalist id="section-suggestions">
                <option value="A" />
                <option value="B" />
                <option value="C" />
                <option value="D" />
                <option value="E" />
              </datalist>
            </div>

            {/* Course / Degree / Program */}
            <div className="form-group">
              <label>Program / Degree *</label>
              <input
                type="text"
                name="course"
                value={formData.course}
                onChange={(e) => {
                  const val = e.target.value;
                  setFormData((prev) => ({ ...prev, course: val, program: val }));
                  setError('');
                }}
                placeholder="e.g. B.Sc. Software Engineering"
                required
              />
            </div>

            {/* Batch */}
            <div className="form-group">
              <label>Academic Batch</label>
              <input
                type="text"
                name="batch"
                value={formData.batch}
                onChange={handleChange}
                placeholder="e.g. Batch-2026"
              />
            </div>

            {/* Year of Study */}
            <div className="form-group">
              <label>Year of Study</label>
              <select name="year_of_study" value={formData.year_of_study} onChange={handleChange}>
                <option value="1st Year">1st Year</option>
                <option value="2nd Year">2nd Year</option>
                <option value="3rd Year">3rd Year</option>
                <option value="4th Year">4th Year</option>
                <option value="Postgraduate">Postgraduate</option>
              </select>
            </div>

            {/* Status */}
            <div className="form-group">
              <label>Status</label>
              <select name="status" value={formData.status} onChange={handleChange}>
                <option value="Active">Active</option>
                <option value="Inactive">Inactive</option>
                <option value="Graduated">Graduated</option>
                <option value="Suspended">Suspended</option>
              </select>
            </div>
          </div>

          {/* Address full width */}
          <div className="form-group" style={{ marginTop: '0.75rem' }}>
            <label>Residential Address</label>
            <textarea
              name="address"
              rows={2}
              value={formData.address}
              onChange={handleChange}
              placeholder="e.g. 100 Campus Road, Tech City"
            />
          </div>

          {/* Modal Actions */}
          <div className="modal-actions">
            <button type="button" className="btn btn-secondary" onClick={onClose} disabled={submitting}>
              Cancel
            </button>
            <button type="submit" className="btn btn-primary" disabled={submitting}>
              {submitting ? (
                <span className="spinner-sm"></span>
              ) : (
                <>
                  <Save size={18} />
                  <span>{isEditMode ? 'Save Changes' : 'Add Student'}</span>
                </>
              )}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
