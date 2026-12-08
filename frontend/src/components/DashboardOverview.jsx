import React, { useState, useEffect } from 'react';
import { 
  Users, 
  UserCheck, 
  Layers, 
  PlusCircle, 
  TrendingUp, 
  GraduationCap, 
  Building2,
  BookOpen,
  Award,
  Calendar,
  Sliders,
  FileSpreadsheet,
  FileText,
  CreditCard,
  PhoneCall
} from 'lucide-react';
import { examAPI } from '../services/api';

export default function DashboardOverview({
  stats,
  onNavigateToStudents,
  onOpenAddModal,
  onNavigateToAcademicSection,
  onNavigateToTab,
  userRole = 'admin'
}) {
  const { totalStudents = 0, activeStudents = 0, departmentCounts = [], statusCounts = [] } = stats || {};
  const isAdmin = userRole === 'admin';

  const [academicStats, setAcademicStats] = useState({
    totalCourses: 0,
    totalSemesters: 0,
    totalGradesRecorded: 0,
    averageCGPA: '0.00'
  });

  useEffect(() => {
    async function loadAcademicStats() {
      try {
        const res = await examAPI.getStats();
        if (res.data) setAcademicStats(res.data);
      } catch (err) {
        console.error('Academic stats load error:', err);
      }
    }
    loadAcademicStats();
  }, []);

  const academicSections = [
    { id: 'semesters', title: 'Semester Management', desc: 'Semesters, sessions & batches', icon: Calendar, roles: ['admin', 'teacher'] },
    { id: 'courses', title: 'Course Management', desc: 'Courses, credits & instructors', icon: BookOpen, roles: ['admin', 'teacher', 'student'] },
    { id: 'marks', title: 'Marks Entry', desc: 'Multi-assessment marks & audits', icon: Award, roles: ['admin', 'teacher'] },
    { id: 'grading', title: 'Grading System', desc: 'Scales, retakes & policies', icon: Sliders, roles: ['admin', 'teacher'] },
    { id: 'sgpa', title: 'SGPA & CGPA', desc: 'GPA analytics & performance', icon: TrendingUp, roles: ['admin', 'teacher', 'student'] },
    { id: 'report_cards', title: 'Report Cards', desc: 'Semester report cards & PDFs', icon: FileSpreadsheet, roles: ['admin', 'teacher', 'student'] },
    { id: 'transcripts', title: 'Academic Transcripts', desc: 'Official transcripts & batch PDF', icon: FileText, roles: ['admin', 'teacher', 'student'] }
  ].filter((item) => item.roles.includes(userRole));

  return (
    <div className="dashboard-content">
      {/* Top Welcome Banner */}
      <div className="welcome-banner">
        <div className="banner-text">
          <h2>Student Management System Overview</h2>
          <p>Centralized student records, department-wise faculty &amp; courses, credit-based fees, and academic analytics.</p>
        </div>
        <div className="banner-actions">
          {isAdmin && (
            <button className="btn btn-primary" onClick={onOpenAddModal}>
              <PlusCircle size={18} />
              <span>Add New Student</span>
            </button>
          )}
          <button className="btn btn-secondary" onClick={() => onNavigateToStudents()}>
            <Users size={18} />
            <span>{userRole === 'student' ? 'Search My Record' : 'Manage All Students'}</span>
          </button>
        </div>
      </div>

      {/* KPI Metric Cards */}
      <div className="metrics-grid">
        <div className="metric-card card-blue">
          <div className="metric-icon">
            <Users size={26} />
          </div>
          <div className="metric-info">
            <span className="metric-label">{userRole === 'student' ? 'My Record' : 'Total Students'}</span>
            <h3 className="metric-value">{totalStudents}</h3>
            <span className="metric-sub">Enrolled in system</span>
          </div>
        </div>

        <div className="metric-card card-green">
          <div className="metric-icon">
            <UserCheck size={26} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Active Students</span>
            <h3 className="metric-value">{activeStudents}</h3>
            <span className="metric-sub">Currently attending classes</span>
          </div>
        </div>

        <div className="metric-card card-amber">
          <div className="metric-icon">
            <Layers size={26} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Departments</span>
            <h3 className="metric-value">{departmentCounts.length}</h3>
            <span className="metric-sub">Academic disciplines</span>
          </div>
        </div>

        <div className="metric-card card-purple">
          <div className="metric-icon">
            <BookOpen size={26} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Active Courses</span>
            <h3 className="metric-value">{academicStats.totalCourses}</h3>
            <span className="metric-sub">{academicStats.totalSemesters} Semesters running</span>
          </div>
        </div>

        <div className="metric-card card-orange">
          <div className="metric-icon">
            <Award size={26} />
          </div>
          <div className="metric-info">
            <span className="metric-label">Average CGPA</span>
            <h3 className="metric-value">{academicStats.averageCGPA}</h3>
            <span className="metric-sub">Scale 4.00</span>
          </div>
        </div>
      </div>

      {/* Academic & Exam Management Dashboard Section */}
      <div className="dash-card" style={{ marginBottom: '1.5rem' }}>
        <div className="dash-card-header">
          <div className="title-with-icon">
            <GraduationCap size={20} className="text-primary" />
            <h3>Academic & Exam Management</h3>
          </div>
          <span className="badge badge-neutral">{academicSections.length} Modules</span>
        </div>
        <div className="dash-card-body">
          <div className="academic-shortcuts-grid">
            {academicSections.map((sec) => {
              const Icon = sec.icon;
              return (
                <button
                  key={sec.id}
                  className="academic-shortcut-card"
                  onClick={() => onNavigateToAcademicSection(sec.id)}
                >
                  <div className="shortcut-icon-wrap">
                    <Icon size={20} />
                  </div>
                  <div className="shortcut-text">
                    <strong>{sec.title}</strong>
                    <span>{sec.desc}</span>
                  </div>
                </button>
              );
            })}
            {onNavigateToTab && (
              <>
                <button
                  className="academic-shortcut-card"
                  onClick={() => onNavigateToTab('faculty')}
                >
                  <div className="shortcut-icon-wrap">
                    <UserCheck size={20} />
                  </div>
                  <div className="shortcut-text">
                    <strong>Faculty Members</strong>
                    <span>Department-wise faculty directory</span>
                  </div>
                </button>
                <button
                  className="academic-shortcut-card"
                  onClick={() => onNavigateToTab('fees')}
                >
                  <div className="shortcut-icon-wrap">
                    <CreditCard size={20} />
                  </div>
                  <div className="shortcut-text">
                    <strong>Fees &amp; Payments</strong>
                    <span>Credit fee structure &amp; policy</span>
                  </div>
                </button>
                <button
                  className="academic-shortcut-card"
                  onClick={() => onNavigateToTab('contact')}
                >
                  <div className="shortcut-icon-wrap">
                    <PhoneCall size={20} />
                  </div>
                  <div className="shortcut-text">
                    <strong>Connect Info</strong>
                    <span>Mailing &amp; departmental contacts</span>
                  </div>
                </button>
              </>
            )}
          </div>
        </div>
      </div>

      {/* Two Column Section: Department Breakdown & Status Distribution */}
      <div className="dashboard-columns">
        <div className="dash-card">
          <div className="dash-card-header">
            <div className="title-with-icon">
              <Building2 size={20} className="text-primary" />
              <h3>Department Breakdown</h3>
            </div>
            <span className="badge badge-neutral">{departmentCounts.length} Departments</span>
          </div>

          <div className="dash-card-body">
            {departmentCounts.length === 0 ? (
              <p className="empty-text">No department records yet.</p>
            ) : (
              <div className="breakdown-list">
                {departmentCounts.map((dept, idx) => {
                  const percentage = totalStudents > 0 ? Math.round((dept.count / totalStudents) * 100) : 0;
                  return (
                    <div key={idx} className="breakdown-item">
                      <div className="breakdown-label">
                        <span className="dept-name">{dept.department || 'General'}</span>
                        <span className="dept-count">{dept.count} students ({percentage}%)</span>
                      </div>
                      <div className="progress-bar-bg">
                        <div className="progress-bar-fill" style={{ width: `${percentage}%` }}></div>
                      </div>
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
              <h3>Student Status Distribution</h3>
            </div>
          </div>

          <div className="dash-card-body">
            <div className="status-grid">
              {statusCounts.map((st, idx) => (
                <div key={idx} className={`status-stat-box status-${(st.status || '').toLowerCase()}`}>
                  <span className="status-title">{st.status}</span>
                  <span className="status-number">{st.count}</span>
                </div>
              ))}
              {statusCounts.length === 0 && (
                <p className="empty-text">No student status records yet.</p>
              )}
            </div>

            <div className="quick-guide-box">
              <div className="guide-header">
                <GraduationCap size={18} />
                <h4>Quick Actions & Tips</h4>
              </div>
              <ul className="guide-list">
                <li>Use <strong>Academic & Exam Management</strong> above for semesters, courses, marks & transcripts.</li>
                <li>Download individual or batch Report Cards & Transcripts directly as PDF files.</li>
                <li>Role-based permissions protect student records and instructor gradebooks.</li>
              </ul>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
