import React, { useState, useMemo } from 'react';
import { 
  BookOpen, 
  Plus, 
  Edit3, 
  Trash2, 
  UserPlus, 
  Search, 
  Check, 
  X, 
  Layers,
  ChevronLeft,
  ChevronRight,
  ArrowUpDown
} from 'lucide-react';
import { academicAPI } from '../../services/api';

export default function CourseManagementPanel({
  semesters,
  courses,
  students,
  teachers,
  enrollments,
  selectedSemesterFilter,
  setSelectedSemesterFilter,
  onRefreshCourses,
  onRefreshEnrollments,
  showNotification,
  userRole
}) {
  const isAdmin = userRole === 'admin';
  const [subTab, setSubTab] = useState('courses'); // 'courses' | 'enrollments'
  const [search, setSearch] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [typeFilter, setTypeFilter] = useState('');
  const [sortBy, setSortBy] = useState('course_code');
  const [sortAsc, setSortAsc] = useState(true);
  const [page, setPage] = useState(1);
  const pageSize = 8;

  const DEFAULT_DEPARTMENTS = [
    'Computer Science',
    'Electrical Engineering',
    'Business Administration',
    'Civil Engineering',
    'Mathematics & Physics',
    'Arts & Humanities'
  ];
  const uniqueDepartments = useMemo(() => {
    const set = new Set([...DEFAULT_DEPARTMENTS, ...courses.map((c) => c.department).filter(Boolean)]);
    return Array.from(set);
  }, [courses]);

  // Course Create/Edit Modal
  const [courseModalOpen, setCourseModalOpen] = useState(false);
  const [editingCourse, setEditingCourse] = useState(null);
  const [courseForm, setCourseForm] = useState({
    course_code: '',
    course_name: '',
    department: 'Computer Science',
    credits: 3.0,
    academic_year: '2025-2026',
    course_type: 'Core',
    semester_id: '',
    instructor_id: '',
    session_name: '2025-2026'
  });

  // Map Students Modal
  const [enrollModalOpen, setEnrollModalOpen] = useState(false);
  const [targetCourse, setTargetCourse] = useState(null);
  const [selectedStudentIds, setSelectedStudentIds] = useState([]);
  const [attemptType, setAttemptType] = useState('Regular');
  const [enrollSearch, setEnrollSearch] = useState('');

  const openCreateCourse = () => {
    setEditingCourse(null);
    const defaultSemId = selectedSemesterFilter || (semesters[0]?.id ? String(semesters[0].id) : '');
    const semObj = semesters.find((s) => String(s.id) === String(defaultSemId));
    setCourseForm({
      course_code: '',
      course_name: '',
      department: departmentFilter || 'Computer Science',
      credits: 3.0,
      academic_year: semObj?.academic_year || '2025-2026',
      course_type: 'Core',
      semester_id: defaultSemId,
      instructor_id: teachers[0]?.id ? String(teachers[0].id) : '',
      session_name: semObj?.academic_year || '2025-2026'
    });
    setCourseModalOpen(true);
  };

  const openEditCourse = (c) => {
    setEditingCourse(c);
    setCourseForm({
      course_code: c.course_code,
      course_name: c.course_name,
      department: c.department,
      credits: c.credits,
      academic_year: c.academic_year || c.session_name || '2025-2026',
      course_type: c.course_type || 'Core',
      semester_id: c.semester_id ? String(c.semester_id) : '',
      instructor_id: c.instructor_id ? String(c.instructor_id) : '',
      session_name: c.session_name || c.academic_year || '2025-2026'
    });
    setCourseModalOpen(true);
  };

  const handleSaveCourse = async (e) => {
    e.preventDefault();
    try {
      const payload = {
        ...courseForm,
        semester_id: courseForm.semester_id || null,
        instructor_id: courseForm.instructor_id || null
      };
      if (editingCourse) {
        await academicAPI.updateCourse(editingCourse.id, payload);
        showNotification('Course updated successfully!');
      } else {
        await academicAPI.createCourse(payload);
        showNotification('Course created and assigned to semester!');
      }
      setCourseModalOpen(false);
      onRefreshCourses();
    } catch (err) {
      showNotification(err.message || 'Failed to save course', 'error');
    }
  };

  const handleDeleteCourse = async (id) => {
    if (!window.confirm('Delete this course? Associated enrollments and marks will also be removed.')) return;
    try {
      await academicAPI.deleteCourse(id);
      showNotification('Course deleted.');
      onRefreshCourses();
    } catch (err) {
      showNotification(err.message || 'Failed to delete course', 'error');
    }
  };

  const openEnrollModal = (course) => {
    setTargetCourse(course);
    setAttemptType('Regular');
    setEnrollSearch('');
    const current = enrollments
      .filter((e) => e.course_id === course.id && String(e.semester_id) === String(course.semester_id || selectedSemesterFilter))
      .map((e) => e.student_id);
    setSelectedStudentIds(current);
    setEnrollModalOpen(true);
  };

  const handleSaveEnrollments = async () => {
    const semId = targetCourse?.semester_id || selectedSemesterFilter;
    if (!semId) {
      showNotification('Please assign this course to a semester before mapping students.', 'error');
      return;
    }
    if (selectedStudentIds.length === 0) {
      showNotification('Please select at least one student.', 'error');
      return;
    }
    try {
      await academicAPI.enrollBatch({
        course_id: targetCourse.id,
        semester_id: semId,
        student_ids: selectedStudentIds,
        attempt_type: attemptType
      });
      showNotification('Student course mapping saved!');
      setEnrollModalOpen(false);
      onRefreshEnrollments();
      onRefreshCourses();
    } catch (err) {
      showNotification(err.message || 'Failed to map students', 'error');
    }
  };

  const filteredCourses = useMemo(() => {
    const list = courses.filter((c) => {
      const matchSem = !selectedSemesterFilter || String(c.semester_id) === String(selectedSemesterFilter);
      const matchDept = !departmentFilter || c.department === departmentFilter;
      const matchType = !typeFilter || c.course_type === typeFilter;
      const matchSearch =
        !search.trim() ||
        c.course_code.toLowerCase().includes(search.toLowerCase()) ||
        c.course_name.toLowerCase().includes(search.toLowerCase()) ||
        (c.department || '').toLowerCase().includes(search.toLowerCase()) ||
        (c.instructor_name || '').toLowerCase().includes(search.toLowerCase());
      return matchSem && matchDept && matchType && matchSearch;
    });

    list.sort((a, b) => {
      const va = a[sortBy] ?? '';
      const vb = b[sortBy] ?? '';
      if (sortBy === 'credits' || sortBy === 'enrolled_count') {
        return sortAsc ? Number(va) - Number(vb) : Number(vb) - Number(va);
      }
      return sortAsc ? String(va).localeCompare(String(vb)) : String(vb).localeCompare(String(va));
    });
    return list;
  }, [courses, selectedSemesterFilter, departmentFilter, typeFilter, search, sortBy, sortAsc]);

  const filteredEnrollments = useMemo(() => {
    return enrollments.filter((e) => {
      const matchSem = !selectedSemesterFilter || String(e.semester_id) === String(selectedSemesterFilter);
      const matchSearch =
        !search.trim() ||
        `${e.first_name} ${e.last_name}`.toLowerCase().includes(search.toLowerCase()) ||
        (e.student_code || '').toLowerCase().includes(search.toLowerCase()) ||
        (e.course_code || '').toLowerCase().includes(search.toLowerCase());
      return matchSem && matchSearch;
    });
  }, [enrollments, selectedSemesterFilter, search]);

  const activeList = subTab === 'courses' ? filteredCourses : filteredEnrollments;
  const totalPages = Math.max(1, Math.ceil(activeList.length / pageSize));
  const safePage = Math.min(page, totalPages);
  const pagedList = activeList.slice((safePage - 1) * pageSize, safePage * pageSize);

  const toggleSort = (col) => {
    if (sortBy === col) setSortAsc(!sortAsc);
    else {
      setSortBy(col);
      setSortAsc(true);
    }
  };

  return (
    <div className="panel-section">
      {/* Sub-navigation & Semester Selector */}
      <div className="academic-subnav-bar">
        <div className="subnav-tabs">
          <button
            className={`subnav-pill ${subTab === 'courses' ? 'active' : ''}`}
            onClick={() => { setSubTab('courses'); setPage(1); }}
          >
            <BookOpen size={16} />
            <span>Courses Under Semester ({filteredCourses.length})</span>
          </button>
          <button
            className={`subnav-pill ${subTab === 'enrollments' ? 'active' : ''}`}
            onClick={() => { setSubTab('enrollments'); setPage(1); }}
          >
            <Layers size={16} />
            <span>Student Course Mapping ({filteredEnrollments.length})</span>
          </button>
        </div>

        <div className="semester-select-group">
          <span className="filter-label">Semester:</span>
          <select
            className="filter-select"
            value={selectedSemesterFilter}
            onChange={(e) => { setSelectedSemesterFilter(e.target.value); setPage(1); }}
          >
            <option value="">All Semesters</option>
            {semesters.map((sem) => (
              <option key={sem.id} value={sem.id}>
                {sem.name} ({sem.academic_year}) — {sem.status}
              </option>
            ))}
          </select>

          {isAdmin && (
            <button className="btn btn-primary btn-sm" onClick={openCreateCourse}>
              <Plus size={16} /> Add Course
            </button>
          )}
        </div>
      </div>

      {/* Department Quick Pills */}
      {subTab === 'courses' && (
        <div className="dept-pills-row" style={{ marginBottom: '0.85rem' }}>
          <button
            className={`dept-pill ${departmentFilter === '' ? 'active' : ''}`}
            onClick={() => { setDepartmentFilter(''); setPage(1); }}
          >
            All Departments
          </button>
          {uniqueDepartments.map((dept) => (
            <button
              key={dept}
              className={`dept-pill ${departmentFilter === dept ? 'active' : ''}`}
              onClick={() => { setDepartmentFilter(dept); setPage(1); }}
            >
              {dept}
            </button>
          ))}
        </div>
      )}

      {/* Search & Course Type Filter */}
      <div className="action-bar" style={{ marginTop: 0 }}>
        <div className="search-filter-group">
          <div className="search-box">
            <Search size={18} className="search-icon" />
            <input
              type="text"
              placeholder={subTab === 'courses' ? 'Search code, title, department, instructor...' : 'Search student or course...'}
              value={search}
              onChange={(e) => { setSearch(e.target.value); setPage(1); }}
            />
            {search && <button className="clear-btn" onClick={() => setSearch('')}>×</button>}
          </div>
          {subTab === 'courses' && (
            <>
              <div className="select-filter">
                <select value={departmentFilter} onChange={(e) => { setDepartmentFilter(e.target.value); setPage(1); }}>
                  <option value="">All Departments</option>
                  {uniqueDepartments.map((dept) => (
                    <option key={dept} value={dept}>{dept}</option>
                  ))}
                </select>
              </div>
              <div className="select-filter">
                <select value={typeFilter} onChange={(e) => { setTypeFilter(e.target.value); setPage(1); }}>
                  <option value="">All Course Types</option>
                  <option value="Core">Core</option>
                  <option value="Elective">Elective</option>
                  <option value="Lab">Lab</option>
                  <option value="Project">Project</option>
                  <option value="General">General</option>
                </select>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Table */}
      <div className="table-card">
        <div className="table-wrapper">
          {subTab === 'courses' ? (
            <table className="custom-table">
              <thead>
                <tr>
                  <th className="sortable-th" onClick={() => toggleSort('course_code')}>
                    Course Code <ArrowUpDown size={13} />
                  </th>
                  <th className="sortable-th" onClick={() => toggleSort('course_name')}>
                    Course Title <ArrowUpDown size={13} />
                  </th>
                  <th className="sortable-th" onClick={() => toggleSort('department')}>
                    Department <ArrowUpDown size={13} />
                  </th>
                  <th className="sortable-th" onClick={() => toggleSort('credits')}>
                    Credit Hours <ArrowUpDown size={13} />
                  </th>
                  <th>Academic Year</th>
                  <th>Semester</th>
                  <th>Instructor</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {pagedList.length === 0 ? (
                  <tr>
                    <td colSpan="8" className="table-empty">
                      <BookOpen size={36} className="empty-icon" />
                      <h4>No Courses Found</h4>
                      <p>Add a new course or switch department / semester filter.</p>
                    </td>
                  </tr>
                ) : (
                  pagedList.map((course) => (
                    <tr key={course.id}>
                      <td><span className="code-badge">{course.course_code}</span></td>
                      <td>
                        <strong>{course.course_name}</strong>
                        <div className="stu-sub">
                          <span className={`badge badge-type-${(course.course_type || 'core').toLowerCase()}`}>
                            {course.course_type || 'Core'}
                          </span>{' '}
                          • {course.enrolled_count || 0} Enrolled
                        </div>
                      </td>
                      <td>{course.department}</td>
                      <td><span className="credit-pill">{Number(course.credits).toFixed(1)} cr</span></td>
                      <td>{course.academic_year || course.session_name || '2025-2026'}</td>
                      <td><strong>{course.semester_name || 'Unassigned'}</strong></td>
                      <td>{course.instructor_name || 'Unassigned'}</td>
                      <td style={{ textAlign: 'right' }}>
                        <div className="table-actions" style={{ justifyContent: 'flex-end' }}>
                          {(isAdmin || userRole === 'teacher') && (
                            <button
                              className="btn btn-secondary btn-sm"
                              title="Map / Enroll Students"
                              onClick={() => openEnrollModal(course)}
                            >
                              <UserPlus size={14} /> Map
                            </button>
                          )}
                          {isAdmin && (
                            <>
                              <button className="action-btn btn-edit" title="Edit Course" onClick={() => openEditCourse(course)}>
                                <Edit3 size={15} />
                              </button>
                              <button className="action-btn btn-delete" title="Delete Course" onClick={() => handleDeleteCourse(course.id)}>
                                <Trash2 size={15} />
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
          ) : (
            <table className="custom-table">
              <thead>
                <tr>
                  <th>Student ID</th>
                  <th>Student Name</th>
                  <th>Course</th>
                  <th>Attempt Type</th>
                  <th>Grade Status</th>
                  <th>Semester</th>
                  {isAdmin && <th style={{ textAlign: 'right' }}>Action</th>}
                </tr>
              </thead>
              <tbody>
                {pagedList.length === 0 ? (
                  <tr>
                    <td colSpan={isAdmin ? 7 : 6} className="table-empty">
                      <Layers size={36} className="empty-icon" />
                      <h4>No Student Course Mappings Found</h4>
                    </td>
                  </tr>
                ) : (
                  pagedList.map((enr) => (
                    <tr key={enr.id}>
                      <td><span className="id-badge">{enr.student_code}</span></td>
                      <td>
                        <strong>{enr.first_name} {enr.last_name}</strong>
                        <div className="stu-sub">{enr.student_dept} • {enr.student_batch || 'Batch-2026'}</div>
                      </td>
                      <td>
                        <strong>{enr.course_code}</strong>: {enr.course_name}
                        <div className="stu-sub">{Number(enr.credits).toFixed(1)} Credits</div>
                      </td>
                      <td>
                        <span className={`badge ${enr.attempt_type === 'Retake' ? 'badge-suspended' : 'badge-neutral'}`}>
                          {enr.attempt_type || 'Regular'}
                        </span>
                      </td>
                      <td>
                        <span className={`badge ${enr.grade_status === 'Incomplete' ? 'badge-warning' : 'badge-active'}`}>
                          {enr.grade_status || 'Normal'}
                        </span>
                      </td>
                      <td>{enr.semester_name} ({enr.academic_year})</td>
                      {isAdmin && (
                        <td style={{ textAlign: 'right' }}>
                          <button
                            className="action-btn btn-delete"
                            title="Unenroll student"
                            onClick={async () => {
                              if (window.confirm('Remove this student from the course?')) {
                                await academicAPI.deleteEnrollment(enr.id);
                                showNotification('Enrollment removed.');
                                onRefreshEnrollments();
                                onRefreshCourses();
                              }
                            }}
                          >
                            <Trash2 size={15} />
                          </button>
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
          <span>Showing <strong>{pagedList.length}</strong> of <strong>{activeList.length}</strong> records</span>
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

      {/* Course Create/Edit Modal */}
      {courseModalOpen && (
        <div className="modal-overlay">
          <div className="modal-card">
            <div className="modal-header">
              <h3>{editingCourse ? 'Edit Course Details' : 'Add & Assign Course to Semester'}</h3>
              <button className="close-btn" onClick={() => setCourseModalOpen(false)}><X size={20} /></button>
            </div>
            <form onSubmit={handleSaveCourse}>
              <div className="modal-body">
                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Course Code *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. CSE-101"
                      required
                      value={courseForm.course_code}
                      onChange={(e) => setCourseForm({ ...courseForm, course_code: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Credit Hours *</label>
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
                    placeholder="e.g. Data Structures & Algorithms"
                    required
                    value={courseForm.course_name}
                    onChange={(e) => setCourseForm({ ...courseForm, course_name: e.target.value })}
                  />
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Course Type *</label>
                    <select
                      className="form-control"
                      value={courseForm.course_type}
                      onChange={(e) => setCourseForm({ ...courseForm, course_type: e.target.value })}
                    >
                      <option value="Core">Core</option>
                      <option value="Elective">Elective</option>
                      <option value="Lab">Lab / Practical</option>
                      <option value="Project">Thesis / Project</option>
                      <option value="General">General Education</option>
                    </select>
                  </div>
                  <div className="form-group">
                    <label className="form-label">Department *</label>
                    <select
                      className="form-control"
                      value={courseForm.department}
                      onChange={(e) => setCourseForm({ ...courseForm, department: e.target.value })}
                    >
                      {uniqueDepartments.map((d) => (
                        <option key={d} value={d}>{d}</option>
                      ))}
                    </select>
                  </div>
                </div>

                <div className="form-row">
                  <div className="form-group">
                    <label className="form-label">Academic Year *</label>
                    <input
                      type="text"
                      className="form-control"
                      placeholder="e.g. 2025-2026"
                      required
                      value={courseForm.academic_year}
                      onChange={(e) => setCourseForm({ ...courseForm, academic_year: e.target.value, session_name: e.target.value })}
                    />
                  </div>
                  <div className="form-group">
                    <label className="form-label">Assign to Semester *</label>
                    <select
                      className="form-control"
                      required
                      value={courseForm.semester_id}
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
                  <div className="form-group">
                    <label className="form-label">Assign Instructor</label>
                    <select
                      className="form-control"
                      value={courseForm.instructor_id}
                      onChange={(e) => setCourseForm({ ...courseForm, instructor_id: e.target.value })}
                    >
                      <option value="">Unassigned</option>
                      {teachers.map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name} ({t.role})
                        </option>
                      ))}
                    </select>
                  </div>
                </div>
              </div>
              <div className="modal-footer">
                <button type="button" className="btn btn-secondary" onClick={() => setCourseModalOpen(false)}>Cancel</button>
                <button type="submit" className="btn btn-primary">{editingCourse ? 'Update Course' : 'Save Course'}</button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Map Students Modal */}
      {enrollModalOpen && targetCourse && (
        <div className="modal-overlay">
          <div className="modal-card" style={{ maxWidth: '680px' }}>
            <div className="modal-header">
              <div>
                <h3>Map Students to {targetCourse.course_code}</h3>
                <p className="modal-subtitle">{targetCourse.course_name} • {targetCourse.semester_name || 'Semester'}</p>
              </div>
              <button className="close-btn" onClick={() => setEnrollModalOpen(false)}><X size={20} /></button>
            </div>
            <div className="modal-body">
              <div className="form-row" style={{ marginBottom: '0.75rem' }}>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Enrollment Attempt Type</label>
                  <select className="form-control" value={attemptType} onChange={(e) => setAttemptType(e.target.value)}>
                    <option value="Regular">Regular</option>
                    <option value="Retake">Retake (Repeat Course)</option>
                    <option value="Improvement">Improvement</option>
                  </select>
                </div>
                <div className="form-group" style={{ marginBottom: 0 }}>
                  <label className="form-label">Filter Students</label>
                  <input
                    type="text"
                    className="form-control"
                    placeholder="Search name, ID, batch..."
                    value={enrollSearch}
                    onChange={(e) => setEnrollSearch(e.target.value)}
                  />
                </div>
              </div>

              <div className="enroll-actions-bar">
                <span>Selected: {selectedStudentIds.length} students</span>
                <div style={{ display: 'flex', gap: '0.75rem' }}>
                  <button type="button" className="btn-text-action" onClick={() => setSelectedStudentIds(students.map((s) => s.id))}>
                    Select All
                  </button>
                  <button type="button" className="btn-text-action" onClick={() => setSelectedStudentIds([])}>
                    Clear All
                  </button>
                </div>
              </div>

              <div className="student-enrollment-list">
                {students
                  .filter((s) => !enrollSearch.trim() || `${s.first_name} ${s.last_name} ${s.student_id} ${s.batch}`.toLowerCase().includes(enrollSearch.toLowerCase()))
                  .map((stu) => {
                    const isSelected = selectedStudentIds.includes(stu.id);
                    return (
                      <div
                        key={stu.id}
                        className={`student-enroll-item ${isSelected ? 'selected' : ''}`}
                        onClick={() =>
                          setSelectedStudentIds((prev) =>
                            prev.includes(stu.id) ? prev.filter((id) => id !== stu.id) : [...prev, stu.id]
                          )
                        }
                      >
                        <div className="checkbox-custom">
                          {isSelected && <Check size={14} color="#ffffff" />}
                        </div>
                        <div className="student-enroll-info">
                          <strong>{stu.first_name} {stu.last_name}</strong>
                          <span className="stu-sub">
                            ID: {stu.student_id} • {stu.department} • {stu.batch || 'Batch-2026'}
                          </span>
                        </div>
                      </div>
                    );
                  })}
              </div>
            </div>
            <div className="modal-footer">
              <button type="button" className="btn btn-secondary" onClick={() => setEnrollModalOpen(false)}>Cancel</button>
              <button type="button" className="btn btn-primary" onClick={handleSaveEnrollments}>Save Mapping</button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
