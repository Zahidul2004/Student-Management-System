import React, { useState, useEffect, useCallback } from 'react';
import {
  Calendar,
  BookOpen,
  Award,
  Sliders,
  TrendingUp,
  FileSpreadsheet,
  FileText,
  ShieldCheck
} from 'lucide-react';
import { academicAPI, examAPI, studentAPI, authAPI } from '../services/api';
import SemesterBatchPanel from './academics/SemesterBatchPanel';
import CourseManagementPanel from './academics/CourseManagementPanel';
import MarksEntryPanel from './academics/MarksEntryPanel';
import GradingSystemPanel from './academics/GradingSystemPanel';
import SgpaCgpaPanel from './academics/SgpaCgpaPanel';
import ReportsTranscriptsPanel from './academics/ReportsTranscriptsPanel';

export default function AcademicExamHub({
  showNotification,
  onOpenTranscriptModal,
  currentUser,
  initialSection = ''
}) {
  const userRole = (currentUser?.role || 'student').toLowerCase();

  const availableTabs = [
    { id: 'semesters', label: '1. Semester Management', icon: Calendar, roles: ['admin', 'teacher'] },
    { id: 'courses', label: '2. Course Management', icon: BookOpen, roles: ['admin', 'teacher', 'student'] },
    { id: 'marks', label: '3. Marks Entry', icon: Award, roles: ['admin', 'teacher'] },
    { id: 'grading', label: '4. Grading System', icon: Sliders, roles: ['admin', 'teacher'] },
    { id: 'sgpa', label: '5. SGPA & CGPA', icon: TrendingUp, roles: ['admin', 'teacher', 'student'] },
    { id: 'report_cards', label: '6. Report Cards', icon: FileSpreadsheet, roles: ['admin', 'teacher', 'student'] },
    { id: 'transcripts', label: '7. Academic Transcripts', icon: FileText, roles: ['admin', 'teacher', 'student'] }
  ].filter((t) => t.roles.includes(userRole));

  const defaultTab = userRole === 'student' ? 'sgpa' : 'semesters';
  const [activeSection, setActiveSection] = useState(
    initialSection && availableTabs.some((t) => t.id === initialSection) ? initialSection : defaultTab
  );

  useEffect(() => {
    if (initialSection && availableTabs.some((t) => t.id === initialSection)) {
      setActiveSection(initialSection);
    }
  }, [initialSection]);

  // Shared Academic State
  const [semesters, setSemesters] = useState([]);
  const [batches, setBatches] = useState([]);
  const [courses, setCourses] = useState([]);
  const [students, setStudents] = useState([]);
  const [teachers, setTeachers] = useState([]);
  const [enrollments, setEnrollments] = useState([]);
  const [gradingScale, setGradingScale] = useState([]);
  const [policies, setPolicies] = useState({});
  const [selectedSemesterFilter, setSelectedSemesterFilter] = useState('');

  const refreshSemesters = useCallback(async () => {
    try {
      const res = await academicAPI.getSemesters();
      const list = res.data || [];
      setSemesters(list);
      if (list.length > 0 && !selectedSemesterFilter) {
        setSelectedSemesterFilter(String(list[0].id));
      }
    } catch (err) {
      console.error(err);
    }
  }, [selectedSemesterFilter]);

  const refreshBatches = useCallback(async () => {
    try {
      const res = await academicAPI.getBatches();
      setBatches(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const refreshCourses = useCallback(async () => {
    try {
      const res = await academicAPI.getCourses();
      setCourses(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const refreshStudents = useCallback(async () => {
    try {
      const res = await studentAPI.getAll();
      setStudents(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const refreshTeachers = useCallback(async () => {
    if (userRole === 'student') return;
    try {
      const res = await authAPI.getTeachers();
      setTeachers(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, [userRole]);

  const refreshEnrollments = useCallback(async () => {
    try {
      const res = await academicAPI.getEnrollments();
      setEnrollments(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const refreshScale = useCallback(async () => {
    try {
      const res = await examAPI.getGradingScale();
      setGradingScale(res.data || []);
    } catch (err) {
      console.error(err);
    }
  }, []);

  const refreshPolicies = useCallback(async () => {
    try {
      const res = await examAPI.getPolicies();
      setPolicies(res.data || {});
    } catch (err) {
      console.error(err);
    }
  }, []);

  useEffect(() => {
    refreshSemesters();
    refreshBatches();
    refreshCourses();
    refreshStudents();
    refreshTeachers();
    refreshEnrollments();
    refreshScale();
    refreshPolicies();
  }, [
    refreshSemesters,
    refreshBatches,
    refreshCourses,
    refreshStudents,
    refreshTeachers,
    refreshEnrollments,
    refreshScale,
    refreshPolicies
  ]);

  return (
    <div className="academics-hub-container">
      {/* Banner */}
      <div className="welcome-banner">
        <div className="banner-text">
          <h2>Academic & Exam Management</h2>
          <p>
            Student Management System — Department-based course management, semester mapping, multi-assessment marks, configurable grading policies, SGPA/CGPA analytics, and official PDF report cards & transcripts.
          </p>
        </div>
        <div className="role-access-pill">
          <ShieldCheck size={16} />
          <span>
            Active Role: <strong>{userRole.toUpperCase()}</strong>
          </span>
        </div>
      </div>

      {/* 7-Module Section Bar */}
      <div className="hub-tabs-grid">
        {availableTabs.map((tab) => {
          const Icon = tab.icon;
          return (
            <button
              key={tab.id}
              className={`hub-tab-btn ${activeSection === tab.id ? 'active' : ''}`}
              onClick={() => setActiveSection(tab.id)}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* Section Content */}
      {activeSection === 'semesters' && (
        <SemesterBatchPanel
          semesters={semesters}
          batches={batches}
          onRefreshSemesters={refreshSemesters}
          onRefreshBatches={refreshBatches}
          showNotification={showNotification}
          userRole={userRole}
        />
      )}

      {activeSection === 'courses' && (
        <CourseManagementPanel
          semesters={semesters}
          courses={courses}
          students={students}
          teachers={teachers}
          enrollments={enrollments}
          selectedSemesterFilter={selectedSemesterFilter}
          setSelectedSemesterFilter={setSelectedSemesterFilter}
          onRefreshCourses={refreshCourses}
          onRefreshEnrollments={refreshEnrollments}
          showNotification={showNotification}
          userRole={userRole}
        />
      )}

      {activeSection === 'marks' && (
        <MarksEntryPanel
          semesters={semesters}
          gradingScale={gradingScale}
          showNotification={showNotification}
          onOpenTranscriptModal={onOpenTranscriptModal}
          userRole={userRole}
          currentUser={currentUser}
        />
      )}

      {activeSection === 'grading' && (
        <GradingSystemPanel
          gradingScale={gradingScale}
          policies={policies}
          onRefreshScale={refreshScale}
          onRefreshPolicies={refreshPolicies}
          showNotification={showNotification}
          userRole={userRole}
        />
      )}

      {activeSection === 'sgpa' && (
        <SgpaCgpaPanel
          semesters={semesters}
          onOpenTranscriptModal={onOpenTranscriptModal}
          showNotification={showNotification}
          userRole={userRole}
        />
      )}

      {activeSection === 'report_cards' && (
        <ReportsTranscriptsPanel
          mode="report_card"
          students={students}
          semesters={semesters}
          batches={batches}
          onOpenTranscriptModal={onOpenTranscriptModal}
          showNotification={showNotification}
          userRole={userRole}
        />
      )}

      {activeSection === 'transcripts' && (
        <ReportsTranscriptsPanel
          mode="transcript"
          students={students}
          semesters={semesters}
          batches={batches}
          onOpenTranscriptModal={onOpenTranscriptModal}
          showNotification={showNotification}
          userRole={userRole}
        />
      )}
    </div>
  );
}
