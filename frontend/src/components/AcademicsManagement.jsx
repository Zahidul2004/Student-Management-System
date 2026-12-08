import React, { useState, useEffect, useCallback } from 'react';
import { 
  BookOpen, 
  Calendar, 
  Plus, 
  Layers, 
  Trash2, 
  UserPlus, 
  GraduationCap, 
  Check, 
  X,
  Search,
  Filter,
  Edit3
} from 'lucide-react';
import { academicAPI, studentAPI } from '../services/api';

export default function AcademicsManagement({ showNotification }) {
  const [activeSubTab, setActiveSubTab] = useState('courses'); // 'courses' | 'semesters' | 'enrollments'

  // Data states
  const [semesters, setSemesters] = useState([]);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [loading, setLoading] = useState(false);

  // Filters
  const [selectedSemesterFilter, setSelectedSemesterFilter] = useState('');
  const [courseSearch, setCourseSearch] = useState('');

  // Modals state
  const [isSemesterModalOpen, setIsSemesterModalOpen] = useState(false);
  const [isEditSemester, setIsEditSemester] = useState(false);
  const [editingSemesterId, setEditingSemesterId] = useState(null);

  const [isCourseModalOpen, setIsCourseModalOpen] = useState(false);
  const [isEditCourse, setIsEditCourse] = useState(false);
  const [editingCourseId, setEditingCourseId] = useState(null);

  const [isEnrollModalOpen, setIsEnrollModalOpen] = useState(false);
  const [selectedCourseForEnroll, setSelectedCourseForEnroll] = useState(null);

  // Form states
  const [semesterForm, setSemesterForm] = useState({
    name: 'Spring Semester',
    academic_year: '2025-2026',
    start_date: '2026-01-01',
    end_date: '2026-06-30',
    status: 'Ongoing'
  });

  const [courseForm, setCourseForm] = useState({
    course_code: '',
    course_name: '',
    department: 'Computer Science',
    credits: 3.0,
    semester_id: ''
  });

  const [selectedStudentIds, setSelectedStudentIds] = useState([]);

  // Auto-calculate 6-month end date when start date or name changes
  const handleSemesterStartDateChange = (startDateVal) => {
    let endDateVal = '';
    if (startDateVal) {
      const d = new Date(startDateVal);
      d.setMonth(d.getMonth() + 6);
      d.setDate(d.getDate() - 1);
      endDateVal = d.toISOString().slice(0, 10);
    }
    setSemesterForm((prev) => ({
      ...prev,
      start_date: startDateVal,
      end_date: endDateVal || prev.end_date
    }));
  };

  const handleSemesterNameChange = (nameVal) => {
    let defaultStart = semesterForm.start_date;
    let defaultEnd = semesterForm.end_date;
    const yearPrefix = semesterForm.academic_year.split('-')[0] || '2026';
    const yearSuffix = semesterForm.academic_year.split('-')[1] || '2026';

    if (nameVal === 'Spring Semester') {
      defaultStart = `${yearSuffix}-01-01`;
      defaultEnd = `${yearSuffix}-06-30`;
    } else if (nameVal === 'Summer Semester') {
      defaultStart = `${yearSuffix}-07-01`;
      defaultEnd = `${yearSuffix}-12-31`;
    }

    setSemesterForm((prev) => ({
      ...prev,
      name: nameVal,
      start_date: defaultStart,
      end_date: defaultEnd
    }));
  };

  // Fetch Semesters
  const fetchSemesters = useCallback(async () => {
    try {
      const res = await academicAPI.getSemesters();
      setSemesters(res.data || []);
      if (res.data?.length > 0 && !selectedSemesterFilter) {
        setSelectedSemesterFilter(String(res.data[0].id));
      }
    } catch (err) {
      console.error(err);
    }
  }, [selectedSemesterFilter]);

  // Fetch Courses
  const fetchCourses = useCallback(async () => {
    setLoading(true);
    try {
      const params = {};
      if (selectedSemesterFilter) params.semester_id = selectedSemesterFilter;
      if (courseSearch) params.search = courseSearch;
      const res = await academicAPI.getCourses(params);
      setCourses(res.data || []);
    } catch (err) {
      console.error(err);
    } finally {
      setLoading(false);
    }
  }, [selectedSemesterFilter, courseSearch]);

  // Fetch All Students (for mapping)
  const fetchStudents = useCallback(async () => {
    try {
      const res = await studentAPI.getAll();
      setStudents(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  // Fetch Enrollments for current selected semester
  const fetchEnrollments = useCallback(async () => {
    try {
      const params = {};
      if (selectedSemesterFilter) params.semester_id = selectedSemesterFilter;
      const res = await academicAPI.getEnrollments(params);
      setEnrollments(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, [selectedSemesterFilter]);

  useEffect(() => {
    fetchSemesters();
    fetchStudents();
  }, [fetchSemesters, fetchStudents]);

  useEffect(() => {
    fetchCourses();
    fetchEnrollments();
  }, [fetchCourses, fetchEnrollments]);

  // Open Semester Create Modal
  const openCreateSemesterModal = () => {
    setIsEditSemester(false);
    setEditingSemesterId(null);
    setSemesterForm({
      name: 'Spring Semester',
      academic_year: '2025-2026',
      start_date: '2026-01-01',
      end_date: '2026-06-30',
      status: 'Ongoing'
    });
    setIsSemesterModalOpen(true);
  };

  // Open Semester Edit Modal
  const openEditSemesterModal = (sem) => {
    setIsEditSemester(true);
    setEditingSemesterId(sem.id);
    setSemesterForm({
      name: sem.name,
      academic_year: sem.academic_year,
      start_date: sem.start_date ? sem.start_date.slice(0, 10) : '',
      end_date: sem.end_date ? sem.end_date.slice(0, 10) : '',
      status: sem.status
    });
    setIsSemesterModalOpen(true);
  };

  // Handle Semester submit (Create or Edit)
  const handleSemesterSubmit = async (e) => {
    e.preventDefault();
    try {
      if (isEditSemester && editingSemesterId) {
        await academicAPI.updateSemester(editingSemesterId, semesterForm);
        showNotification('Semester details updated successfully!');
      } else {
        await academicAPI.createSemester(semesterForm);
        showNotification('Semester created successfully!');
      }
      setIsSemesterModalOpen(false);
      fetchSemesters();
    } catch (err) {
      showNotification(err.message || 'Failed to save semester', 'error');
    }
  };

  // Open Course Create Modal
  const openCreateCourseModal = () => {
    setIsEditCourse(false);
    setEditingCourseId(null);
    setCourseForm({
      course_code: '',
      course_name: '',
      department: 'Computer Science',
      credits: 3.0,
      semester_id: selectedSemesterFilter || ''
    });
    setIsCourseModalOpen(true);
  };

  // Open Course Edit Modal
  const openEditCourseModal = (course) => {
    setIsEditCourse(true);
    setEditingCourseId(course.id);
    setCourseForm({
      course_code: course.course_code,
      course_name: course.course_name,
      department: course.department,
      credits: course.credits,
      semester_id: course.semester_id || ''
    });
    setIsCourseModalOpen(true);
  };

  // Handle Course submit (Create or Edit)
  const handleCourseSubmit = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...courseForm,
        semester_id: courseForm.semester_id || selectedSemesterFilter || null
      };

      if (isEditCourse && editingCourseId) {
        await academicAPI.updateCourse(editingCourseId, payload);
        showNotification('Course / Subject updated successfully!');
      } else {
        await academicAPI.createCourse(payload);
        showNotification('Course / Subject added successfully!');
      }
      setIsCourseModalOpen(false);
      fetchCourses();
    } catch (err) {
      showNotification(err.message || 'Failed to save course', 'error');
    }
  };

  // Delete Course
  const handleDeleteCourse = async (id) => {
    if (!window.confirm('Are you sure you want to delete this course? All associated enrollments and marks will be removed.')) return;
    try {
      await academicAPI.deleteCourse(id);
      showNotification('Course deleted.');
      fetchCourses();
    } catch (err) {
      showNotification(err.message || 'Failed to delete course', 'error');
    }
  };

  // Open Enroll modal for course
  const openEnrollModal = (course) => {
    setSelectedCourseForEnroll(course);
    const currentEnrolled = enrollments
      .filter((e) => e.course_id === course.id && String(e.semester_id) === String(selectedSemesterFilter))
      .map((e) => e.student_id);
    setSelectedStudentIds(currentEnrolled);
    setIsEnrollModalOpen(true);
  };

  // Submit Enroll batch
  const handleEnrollSubmit = async () => {
    if (!selectedCourseForEnroll || !selectedSemesterFilter) return;
    try {
      await academicAPI.enrollBatch({
        course_id: selectedCourseForEnroll.id,
        semester_id: selectedSemesterFilter,
        student_ids: selectedStudentIds
      });
      showNotification('Student mapping updated successfully!');
      setIsEnrollModalOpen(false);
      fetchEnrollments();
      fetchCourses();
    } catch (err) {
      showNotification(err.message || 'Failed to enroll students', 'error');
    }
  };

  const toggleStudentSelection = (studentId) => {
    setSelectedStudentIds((prev) =>
      prev.includes(studentId) ? prev.filter((id) => id !== studentId) : [...prev, studentId]
    );
  };

  const selectAllStudents = () => {
    setSelectedStudentIds(students.map((s) => s.id));
  };

  const deselectAllStudents = () => {
    setSelectedStudentIds([]);
  };

  return (
    <div className="academics-container">
      {/* Top Banner & Tab Navigation */}
      <div className="welcome-banner">
        <div className="banner-text">
          <h2>Student Management System — Academic & Course Management</h2>
          <p>
            Configure 6-month semesters (Spring & Summer), manage subjects & course mappings, and edit any record anytime.
          </p>
        </div>
        <div className="banner-actions">
          <button className="btn btn-secondary" onClick={openCreateSemesterModal}>
            <Calendar size={16} />
            <span>Add Semester</span>
          </button>
          <button className="btn btn-primary" onClick={openCreateCourseModal}>
            <Plus size={16} />
            <span>Add New Course</span>
          </button>
        </div>
      </div>

      {/* Control Bar: Subtabs & Semester Filter */}
      <div className="academic-subnav-bar">
        <div className="subnav-tabs">
          <button
            className={`subnav-pill ${activeSubTab === 'courses' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('courses')}
          >
            <BookOpen size={16} />
            <span>Courses & Subjects ({courses.length})</span>
          </button>
          <button
            className={`subnav-pill ${activeSubTab === 'semesters' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('semesters')}
          >
            <Calendar size={16} />
            <span>Semesters ({semesters.length})</span>
          </button>
          <button
            className={`subnav-pill ${activeSubTab === 'enrollments' ? 'active' : ''}`}
            onClick={() => setActiveSubTab('enrollments')}
          >
            <Layers size={16} />
            <span>Student Mapping ({enrollments.length})</span>
          </button>
        </div>

        {/* Global Semester Filter */}
        <div className="semester-select-group">
          <span className="filter-label">Active Semester:</span>
          <select
            className="filter-select"
            value={selectedSemesterFilter}
            onChange={(e) => setSelectedSemesterFilter(e.target.value)}
          >
            <option value="">All Semesters</option>
            {semesters.map((sem) => (
              <option key={sem.id} value={sem.id}>
                {sem.name} • Academic Year: {sem.academic_year} ({sem.status})
              </option>
            ))}
          </select>
        </div>
      </div>

      {/* VIEW 1: COURSES / SUBJECTS */}
      {activeSubTab === 'courses' && (
        <div className="academic-content-section">
          <div className="action-bar" style={{ marginTop: '0.5rem' }}>
            <div className="search-box">
              <Search size={18} className="search-icon" />
              <input
                type="text"
                placeholder="Search courses by code or title..."
                value={courseSearch}
                onChange={(e) => setCourseSearch(e.target.value)}
              />
              {courseSearch && (
                <button className="clear-btn" onClick={() => setCourseSearch('')}>×</button>
              )}
            </div>
          </div>

          <div className="table-card">
            <div className="table-wrapper">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Course Code</th>
                    <th>Course Title</th>
                    <th>Department</th>
                    <th>Credits</th>
                    <th>Assigned Semester & Academic Year</th>
                    <th>Enrolled Students</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {loading ? (
                    <tr>
                      <td colSpan="7" className="table-empty">
                        <div className="loading-spinner"></div>
                        <p>Loading course catalog...</p>
                      </td>
                    </tr>
                  ) : courses.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="table-empty">
                        <BookOpen size={40} className="empty-icon" />
                        <h4>No courses found</h4>
                        <p>Add a new course or adjust your semester filter.</p>
                      </td>
                    </tr>
                  ) : (
                    courses.map((course) => (
                      <tr key={course.id}>
                        <td>
                          <span className="code-badge">{course.course_code}</span>
                        </td>
                        <td>
                          <strong>{course.course_name}</strong>
                        </td>
                        <td>
                          <span className="badge badge-dept">{course.department}</span>
                        </td>
                        <td>
                          <span className="credit-pill">{Number(course.credits).toFixed(1)} Credits</span>
                        </td>
                        <td>
                          <div style={{ display: 'flex', flexDirection: 'column' }}>
                            <strong style={{ fontSize: '0.85rem' }}>{course.semester_name || 'Unassigned'}</strong>
                            <span className="text-secondary" style={{ fontSize: '0.78rem' }}>
                              Academic Year: {course.academic_year || 'N/A'}
                            </span>
                          </div>
                        </td>
                        <td>
                          <span className="badge badge-enrolled">
                            {course.enrolled_count || 0} Students
                          </span>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                            <button
                              className="action-btn btn-edit"
                              title="Edit Course Information"
                              onClick={() => openEditCourseModal(course)}
                            >
                              <Edit3 size={15} />
                            </button>
                            <button
                              className="btn btn-secondary btn-sm"
                              title="Map / Enroll Students"
                              onClick={() => openEnrollModal(course)}
                            >
                              <UserPlus size={15} />
                              <span>Map</span>
                            </button>
                            <button
                              className="action-btn btn-delete"
                              title="Delete Course"
                              onClick={() => handleDeleteCourse(course.id)}
                            >
                              <Trash2 size={15} />
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 2: SEMESTERS */}
      {activeSubTab === 'semesters' && (
        <div className="academic-content-section">
          <div className="table-card">
            <div className="table-wrapper">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Semester Name</th>
                    <th>Academic Year</th>
                    <th>Semester Duration (6 Months)</th>
                    <th>Status</th>
                    <th>Total Courses</th>
                    <th>Enrolled Students</th>
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {semesters.map((sem) => (
                    <tr key={sem.id}>
                      <td>
                        <strong style={{ fontSize: '0.95rem' }}>{sem.name}</strong>
                      </td>
                      <td>
                        <span className="code-badge" style={{ backgroundColor: '#f1f5f9', color: '#1e293b', border: '1px solid #cbd5e1' }}>
                          {sem.academic_year}
                        </span>
                      </td>
                      <td>
                        <span className="text-secondary" style={{ fontSize: '0.85rem' }}>
                          {sem.start_date ? new Date(sem.start_date).toLocaleDateString() : 'N/A'} —{' '}
                          {sem.end_date ? new Date(sem.end_date).toLocaleDateString() : 'N/A'}
                        </span>
                        <div style={{ fontSize: '0.75rem', color: '#64748b' }}>6 Months Term</div>
                      </td>
                      <td>
                        <span className={`status-pill status-${sem.status.toLowerCase()}`}>
                          {sem.status}
                        </span>
                      </td>
                      <td>{sem.course_count || 0} Courses</td>
                      <td>{sem.enrolled_student_count || 0} Students</td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                          <button
                            className="action-btn btn-edit"
                            title="Edit Semester Details"
                            onClick={() => openEditSemesterModal(sem)}
                          >
                            <Edit3 size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* VIEW 3: STUDENT MAPPING / ENROLLMENTS */}
      {activeSubTab === 'enrollments' && (
        <div className="academic-content-section">
          <div className="table-card">
            <div className="table-wrapper">
              <table className="custom-table">
                <thead>
                  <tr>
                    <th>Student ID</th>
                    <th>Student Name</th>
                    <th>Department</th>
                    <th>Enrolled Course</th>
                    <th>Credits</th>
                    <th>Semester & Academic Year</th>
                    <th style={{ textAlign: 'right' }}>Action</th>
                  </tr>
                </thead>
                <tbody>
                  {enrollments.length === 0 ? (
                    <tr>
                      <td colSpan="7" className="table-empty">
                        <Layers size={40} className="empty-icon" />
                        <h4>No course mappings found for this semester</h4>
                        <p>Use the "Map" button on any course to enroll students.</p>
                      </td>
                    </tr>
                  ) : (
                    enrollments.map((enr) => (
                      <tr key={enr.id}>
                        <td>
                          <span className="id-badge">{enr.student_code}</span>
                        </td>
                        <td>
                          <strong>{enr.first_name} {enr.last_name}</strong>
                        </td>
                        <td>
                          <span className="badge badge-dept">{enr.student_dept}</span>
                        </td>
                        <td>
                          <strong>{enr.course_code}</strong>: {enr.course_name}
                        </td>
                        <td>{Number(enr.credits).toFixed(1)} cr</td>
                        <td>
                          <div><strong>{enr.semester_name}</strong></div>
                          <div style={{ fontSize: '0.75rem', color: '#64748b' }}>Year: {semesters.find(s => s.id === enr.semester_id)?.academic_year || '2025-2026'}</div>
                        </td>
                        <td style={{ textAlign: 'right' }}>
                          <button
                            className="action-btn btn-delete"
                            title="Unenroll student"
                            onClick={async () => {
                              if (window.confirm('Remove this student from the course?')) {
                                await academicAPI.deleteEnrollment(enr.id);
                                showNotification('Student removed from course.');
                                fetchEnrollments();
                                fetchCourses();
                              }
                            }}
                          >
                            <Trash2 size={16} />
                          </button>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL 1: ADD / EDIT SEMESTER */}
      {isSemesterModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>{isEditSemester ? 'Edit Semester Information' : 'Add Academic Semester (6 Months)'}</h3>
              <button className="close-btn" onClick={() => setIsSemesterModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleSemesterSubmit}>
              <div className="modal-body">
                <div className="form-group">
                  <label className="form-label">Semester Name *</label>
                  <select
                    className="form-control"
                    required
                    value={semesterForm.name}
                    onChange={(e) => handleSemesterNameChange(e.target.value)}
                  >
                    <option value="Spring Semester">Spring Semester (First Half - 6 Months)</option>
                    <option value="Summer Semester">Summer Semester (Second Half - 6 Months)</option>
                  </select>
                </div>

                <div className="form-group">
                  <label className="form-label">Academic Year *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. 2025-2026, 2026-2027"
                    required
                    value={semesterForm.academic_year}
                    onChange={(e) => setSemesterForm({ ...semesterForm, academic_year: e.target.value })}
                  />
                  <span style={{ fontSize: '0.75rem', color: '#64748b' }}>Format: YYYY-YYYY (e.g. 2025-2026)</span>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Start Date *</label>
                    <input
                      type="date"
                      className="form-control"
                      required
                      value={semesterForm.start_date}
                      onChange={(e) => handleSemesterStartDateChange(e.target.value)}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">End Date (6 Months) *</label>
                    <input
                      type="date"
                      className="form-control"
                      required
                      value={semesterForm.end_date}
                      onChange={(e) => setSemesterForm({ ...semesterForm, end_date: e.target.value })}
                    />
                  </div>
                </div>

                <div className="form-group">
                  <label className="form-label">Status</label>
                  <select
                    className="form-control"
                    value={semesterForm.status}
                    onChange={(e) => setSemesterForm({ ...semesterForm, status: e.target.value })}
                  >
                    <option value="Ongoing">Ongoing</option>
                    <option value="Upcoming">Upcoming</option>
                    <option value="Completed">Completed</option>
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsSemesterModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {isEditSemester ? 'Update Semester' : 'Create Semester'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 2: ADD / EDIT COURSE */}
      {isCourseModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>{isEditCourse ? 'Edit Course / Subject Information' : 'Add Course / Subject'}</h3>
              <button className="close-btn" onClick={() => setIsCourseModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <form onSubmit={handleCourseSubmit}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Course Code *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. CSE-201, MTH-102"
                      required
                      value={courseForm.course_code}
                      onChange={(e) => setCourseForm({ ...courseForm, course_code: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Credits *</label>
                    <input
                      type="number"
                      step="0.5"
                      min="0.5"
                      max="10"
                      className="form-control"
                      required
                      value={courseForm.credits}
                      onChange={(e) => setCourseForm({ ...courseForm, credits: e.target.value })}
                    />
                  </div>
                </div>
                <div className="form-group">
                  <label className="form-label">Course Title *</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="e.g. Object Oriented Programming"
                    required
                    value={courseForm.course_name}
                    onChange={(e) => setCourseForm({ ...courseForm, course_name: e.target.value })}
                  />
                </div>
                <div className="form-group">
                  <label className="form-label">Department *</label>
                  <select
                    className="form-control"
                    value={courseForm.department}
                    onChange={(e) => setCourseForm({ ...courseForm, department: e.target.value })}
                  >
                    <option value="Computer Science">Computer Science</option>
                    <option value="Electrical Engineering">Electrical Engineering</option>
                    <option value="Business Administration">Business Administration</option>
                    <option value="Mechanical Engineering">Mechanical Engineering</option>
                    <option value="Civil Engineering">Civil Engineering</option>
                  </select>
                </div>
                <div className="form-group">
                  <label className="form-label">Assign to Semester & Academic Year</label>
                  <select
                    className="form-control"
                    value={courseForm.semester_id || selectedSemesterFilter}
                    onChange={(e) => setCourseForm({ ...courseForm, semester_id: e.target.value })}
                  >
                    <option value="">Select Semester</option>
                    {semesters.map((s) => (
                      <option key={s.id} value={s.id}>
                        {s.name} ({s.academic_year})
                      </option>
                    ))}
                  </select>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setIsCourseModalOpen(false)}>
                  Cancel
                </button>
                <button type="submit" className="btn btn-primary">
                  {isEditCourse ? 'Update Course' : 'Save Course'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL 3: MAP / ENROLL STUDENTS */}
      {isEnrollModalOpen && selectedCourseForEnroll && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '650px' }}>
            <div className="modal-header">
              <div>
                <h3>Map Students to Course</h3>
                <p className="modal-subtitle">
                  {selectedCourseForEnroll.course_code}: {selectedCourseForEnroll.course_name}
                </p>
              </div>
              <button className="close-btn" onClick={() => setIsEnrollModalOpen(false)}>
                <X size={20} />
              </button>
            </div>
            <div className="modal-body">
              <div className="enroll-actions-bar">
                <span>Select enrolled students ({selectedStudentIds.length} selected):</span>
                <div style={{ display: 'flex', gap: '0.5rem' }}>
                  <button type="button" className="btn-text-action" onClick={selectAllStudents}>
                    Select All
                  </button>
                  <button type="button" className="btn-text-action" onClick={deselectAllStudents}>
                    Deselect All
                  </button>
                </div>
              </div>

              <div className="student-enrollment-list">
                {students.map((stu) => {
                  const isSelected = selectedStudentIds.includes(stu.id);
                  return (
                    <div
                      key={stu.id}
                      className={`student-enroll-item ${isSelected ? 'selected' : ''}`}
                      onClick={() => toggleStudentSelection(stu.id)}
                    >
                      <div className="checkbox-custom">
                        {isSelected && <Check size={14} color="#ffffff" />}
                      </div>
                      <div className="student-enroll-info">
                        <strong>{stu.first_name} {stu.last_name}</strong>
                        <span className="stu-sub">ID: {stu.student_id} • {stu.department} ({stu.year_of_study})</span>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setIsEnrollModalOpen(false)}>
                Cancel
              </button>
              <button type="submit" className="btn btn-primary" onClick={handleEnrollSubmit}>
                Save Enrollments
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
