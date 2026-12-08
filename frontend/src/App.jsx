import React, { useState, useEffect, useCallback } from 'react';
import Navbar from './components/Navbar';
import DashboardOverview from './components/DashboardOverview';
import StudentList from './components/StudentList';
import StudentFormModal from './components/StudentFormModal';
import StudentDetailsModal from './components/StudentDetailsModal';
import AcademicExamHub from './components/AcademicExamHub';
import FacultyMembers from './components/FacultyMembers';
import FeesPaymentManagement from './components/FeesPaymentManagement';
import ContactInfo from './components/ContactInfo';
import TranscriptModal from './components/TranscriptModal';
import AuthModal from './components/AuthModal';
import ChangePasswordModal from './components/ChangePasswordModal';
import { 
  getStoredUser, 
  getAuthToken, 
  clearAuthSession, 
  studentAPI,
  authAPI,
  setAuthSession
} from './services/api';
import { CheckCircle2, AlertCircle, X } from 'lucide-react';

export default function App() {
  const [currentUser, setCurrentUser] = useState(getStoredUser());
  const [isAuthenticated, setIsAuthenticated] = useState(Boolean(getAuthToken()));

  // Active view: 'dashboard' | 'students' | 'faculty' | 'academics' | 'fees' | 'contact'
  const [currentTab, setCurrentTab] = useState('dashboard');
  const [academicSection, setAcademicSection] = useState('');

  const [students, setStudents] = useState([]);
  const [stats, setStats] = useState({
    totalStudents: 0,
    activeStudents: 0,
    departmentCounts: [],
    statusCounts: []
  });
  const [loading, setLoading] = useState(false);

  // Filters
  const [searchTerm, setSearchTerm] = useState('');
  const [departmentFilter, setDepartmentFilter] = useState('');
  const [yearFilter, setYearFilter] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  // Modals state
  const [isFormModalOpen, setIsFormModalOpen] = useState(false);
  const [isEditMode, setIsEditMode] = useState(false);
  const [selectedStudent, setSelectedStudent] = useState(null);
  const [isViewModalOpen, setIsViewModalOpen] = useState(false);

  // Transcript / Report Card Modal state
  const [isTranscriptModalOpen, setIsTranscriptModalOpen] = useState(false);
  const [transcriptStudentId, setTranscriptStudentId] = useState(null);
  const [transcriptMode, setTranscriptMode] = useState('transcript');
  const [transcriptSemesterId, setTranscriptSemesterId] = useState('');
  const [isPasswordModalOpen, setIsPasswordModalOpen] = useState(false);

  const [notification, setNotification] = useState(null);

  const showNotification = useCallback((message, type = 'success') => {
    setNotification({ message, type });
    setTimeout(() => {
      setNotification((prev) => (prev?.message === message ? null : prev));
    }, 4000);
  }, []);

  // Refresh current user profile & role from /api/auth/me on mount
  useEffect(() => {
    async function syncUser() {
      if (!isAuthenticated) return;
      try {
        const res = await authAPI.getMe();
        if (res.user) {
          setCurrentUser(res.user);
          const token = getAuthToken();
          if (token) setAuthSession(token, res.user);
        }
      } catch (err) {
        console.error('Sync user error:', err);
      }
    }
    syncUser();
  }, [isAuthenticated]);

  const fetchStudents = useCallback(async () => {
    if (!isAuthenticated) return;
    setLoading(true);
    try {
      const params = {};
      if (searchTerm) params.search = searchTerm;
      if (departmentFilter) params.department = departmentFilter;
      if (yearFilter) params.year = yearFilter;
      if (statusFilter) params.status = statusFilter;

      const res = await studentAPI.getAll(params);
      setStudents(res.data || []);
    } catch (err) {
      console.error('Fetch students error:', err);
      showNotification(err.message, 'error');
    } finally {
      setLoading(false);
    }
  }, [isAuthenticated, searchTerm, departmentFilter, yearFilter, statusFilter, showNotification]);

  const fetchStats = useCallback(async () => {
    if (!isAuthenticated) return;
    try {
      const res = await studentAPI.getStats();
      if (res.data) setStats(res.data);
    } catch (err) {
      console.error('Fetch stats error:', err);
    }
  }, [isAuthenticated]);

  useEffect(() => {
    if (isAuthenticated) {
      fetchStudents();
      fetchStats();
    }
  }, [isAuthenticated, fetchStudents, fetchStats]);

  useEffect(() => {
    const handleExpired = () => {
      setCurrentUser(null);
      setIsAuthenticated(false);
      showNotification('Session expired. Please log in again.', 'error');
    };
    window.addEventListener('auth-expired', handleExpired);
    return () => window.removeEventListener('auth-expired', handleExpired);
  }, [showNotification]);

  const handleLoginSuccess = (user) => {
    setCurrentUser(user);
    setIsAuthenticated(true);
    setCurrentTab('dashboard');
    showNotification(`Welcome back, ${user.name}!`);
  };

  const handleLogout = () => {
    clearAuthSession();
    setCurrentUser(null);
    setIsAuthenticated(false);
    showNotification('Logged out successfully.');
  };

  const handleFormSubmit = async (formData) => {
    try {
      if (isEditMode && selectedStudent) {
        await studentAPI.update(selectedStudent.id, formData);
        showNotification('Student record updated successfully!');
      } else {
        await studentAPI.create(formData);
        showNotification('New student added successfully!');
      }
      fetchStudents();
      fetchStats();
    } catch (err) {
      throw err;
    }
  };

  const handleDeleteStudent = async (id) => {
    try {
      await studentAPI.delete(id);
      showNotification('Student record removed.');
      fetchStudents();
      fetchStats();
    } catch (err) {
      showNotification(err.message || 'Failed to delete student.', 'error');
    }
  };

  const openAddModal = () => {
    setSelectedStudent(null);
    setIsEditMode(false);
    setIsFormModalOpen(true);
  };

  const openEditModal = (student) => {
    setSelectedStudent(student);
    setIsEditMode(true);
    setIsFormModalOpen(true);
  };

  const openViewModal = (student) => {
    setSelectedStudent(student);
    setIsViewModalOpen(true);
  };

  const openTranscriptModal = (studentId, mode = 'transcript', semesterId = '') => {
    setTranscriptStudentId(studentId);
    setTranscriptMode(mode);
    setTranscriptSemesterId(semesterId ? String(semesterId) : '');
    setIsTranscriptModalOpen(true);
  };

  const navigateToAcademicSection = (sectionId) => {
    setAcademicSection(sectionId);
    setCurrentTab('academics');
  };

  if (!isAuthenticated) {
    return <AuthModal onLoginSuccess={handleLoginSuccess} />;
  }

  const userRole = (currentUser?.role || 'student').toLowerCase();

  return (
    <div className="app-container">
      <Navbar
        user={currentUser}
        currentTab={currentTab}
        setCurrentTab={setCurrentTab}
        onChangePassword={() => setIsPasswordModalOpen(true)}
        onLogout={handleLogout}
      />

      <main className="main-content">
        {notification && (
          <div className={`system-notification notification-${notification.type}`}>
            <div className="notification-content">
              {notification.type === 'error' ? (
                <AlertCircle size={18} />
              ) : (
                <CheckCircle2 size={18} />
              )}
              <span>{notification.message}</span>
            </div>
            <button
              className="notification-close"
              onClick={() => setNotification(null)}
            >
              <X size={16} />
            </button>
          </div>
        )}

        {currentTab === 'dashboard' && (
          <DashboardOverview
            stats={stats}
            onNavigateToStudents={() => setCurrentTab('students')}
            onNavigateToAcademicSection={navigateToAcademicSection}
            onNavigateToTab={setCurrentTab}
            onOpenAddModal={openAddModal}
            userRole={userRole}
          />
        )}

        {currentTab === 'students' && (
          <StudentList
            students={students}
            loading={loading}
            searchTerm={searchTerm}
            setSearchTerm={setSearchTerm}
            departmentFilter={departmentFilter}
            setDepartmentFilter={setDepartmentFilter}
            yearFilter={yearFilter}
            setYearFilter={setYearFilter}
            statusFilter={statusFilter}
            setStatusFilter={setStatusFilter}
            onOpenAddModal={openAddModal}
            onOpenEditModal={openEditModal}
            onOpenViewModal={openViewModal}
            onDeleteStudent={handleDeleteStudent}
            onOpenTranscript={(id) => openTranscriptModal(id, 'transcript')}
            onRefreshStudents={() => {
              fetchStudents();
              fetchStats();
            }}
            userRole={userRole}
          />
        )}

        {currentTab === 'faculty' && (
          <FacultyMembers
            showNotification={showNotification}
            userRole={userRole}
          />
        )}

        {currentTab === 'academics' && (
          <AcademicExamHub
            showNotification={showNotification}
            onOpenTranscriptModal={openTranscriptModal}
            currentUser={currentUser}
            initialSection={academicSection}
          />
        )}

        {currentTab === 'fees' && (
          <FeesPaymentManagement
            showNotification={showNotification}
            userRole={userRole}
          />
        )}

        {currentTab === 'contact' && (
          <ContactInfo
            showNotification={showNotification}
            userRole={userRole}
          />
        )}
      </main>

      <StudentFormModal
        isOpen={isFormModalOpen}
        onClose={() => setIsFormModalOpen(false)}
        onSubmit={handleFormSubmit}
        initialData={selectedStudent}
        isEditMode={isEditMode}
      />

      <StudentDetailsModal
        isOpen={isViewModalOpen}
        onClose={() => setIsViewModalOpen(false)}
        student={selectedStudent}
        onEditClick={openEditModal}
        onOpenTranscript={(id) => openTranscriptModal(id, 'transcript')}
        canEdit={userRole === 'admin'}
      />

      <TranscriptModal
        isOpen={isTranscriptModalOpen}
        onClose={() => setIsTranscriptModalOpen(false)}
        studentId={transcriptStudentId}
        initialMode={transcriptMode}
        initialSemesterId={transcriptSemesterId}
      />

      {isPasswordModalOpen && (
        <ChangePasswordModal
          onClose={() => setIsPasswordModalOpen(false)}
          onPasswordChanged={() => {
            setIsPasswordModalOpen(false);
            handleLogout();
          }}
        />
      )}
    </div>
  );
}
