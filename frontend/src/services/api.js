const API_BASE = (import.meta.env.VITE_API_BASE_URL || 'http://localhost:5000/api').replace(/\/$/, '');

// Retrieve token from localStorage
export function getAuthToken() {
  return localStorage.getItem('sms_token');
}

// Retrieve stored user
export function getStoredUser() {
  const userStr = localStorage.getItem('sms_user');
  if (!userStr) return null;
  try {
    return JSON.parse(userStr);
  } catch (e) {
    return null;
  }
}

// Save authentication session
export function setAuthSession(token, user) {
  localStorage.setItem('sms_token', token);
  localStorage.setItem('sms_user', JSON.stringify(user));
}

// Clear session
export function clearAuthSession() {
  localStorage.removeItem('sms_token');
  localStorage.removeItem('sms_user');
}

// Universal fetch wrapper with token injection and error handling
async function request(endpoint, options = {}) {
  const token = getAuthToken();
  const headers = {
    'Content-Type': 'application/json',
    ...(token ? { Authorization: `Bearer ${token}` } : {}),
    ...(options.headers || {})
  };

  const response = await fetch(`${API_BASE}${endpoint}`, {
    ...options,
    headers
  });

  const data = await response.json().catch(() => ({}));

  if (!response.ok) {
    if (response.status === 401) {
      if (endpoint !== '/auth/login' && endpoint !== '/auth/register') {
        clearAuthSession();
        window.dispatchEvent(new Event('auth-expired'));
      }
    }
    throw new Error(data.message || 'Something went wrong. Please try again.');
  }

  return data;
}

// Download binary PDF helper with Bearer auth
export async function downloadPDF(endpoint, fallbackFilename = 'document.pdf') {
  const token = getAuthToken();
  const response = await fetch(`${API_BASE}${endpoint}`, {
    method: 'GET',
    headers: token ? { Authorization: `Bearer ${token}` } : {}
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData.message || 'Failed to generate PDF.');
  }

  const blob = await response.blob();
  const disposition = response.headers.get('Content-Disposition') || '';
  const match = disposition.match(/filename="?([^"]+)"?/i);
  const filename = match ? match[1] : fallbackFilename;

  const url = window.URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename);
  document.body.appendChild(link);
  link.click();
  link.remove();
  window.URL.revokeObjectURL(url);
}

// Auth & User Role API calls
export const authAPI = {
  register: (payload) => request('/auth/register', { method: 'POST', body: JSON.stringify(payload) }),
  login: (payload) => request('/auth/login', { method: 'POST', body: JSON.stringify(payload) }),
  requestPasswordReset: (payload) => request('/auth/forgot-password', { method: 'POST', body: JSON.stringify(payload) }),
  resetPassword: (payload) => request('/auth/reset-password', { method: 'POST', body: JSON.stringify(payload) }),
  changePassword: (payload) => request('/auth/change-password', { method: 'POST', body: JSON.stringify(payload) }),
  getMe: () => request('/auth/me'),
  getTeachers: () => request('/auth/teachers'),
  getUsers: () => request('/auth/users'),
  createUser: (payload) => request('/auth/users', { method: 'POST', body: JSON.stringify(payload) }),
  updateUserRole: (id, payload) => request(`/auth/users/${id}/role`, { method: 'PUT', body: JSON.stringify(payload) })
};

// Students CRUD & Stats API calls
export const studentAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/students${query ? `?${query}` : ''}`);
  },
  getStats: () => request('/students/stats/overview'),
  getById: (id) => request(`/students/${id}`),
  verifySearch: (payload) => request('/students/verify-search', { method: 'POST', body: JSON.stringify(payload) }),
  create: (payload) => request('/students', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id, payload) => request(`/students/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  delete: (id) => request(`/students/${id}`, { method: 'DELETE' })
};

// Faculty Members API calls
export const facultyAPI = {
  getAll: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/faculty${query ? `?${query}` : ''}`);
  },
  create: (payload) => request('/faculty', { method: 'POST', body: JSON.stringify(payload) }),
  update: (id, payload) => request(`/faculty/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  delete: (id) => request(`/faculty/${id}`, { method: 'DELETE' })
};

// Programme Fees & Payment Guidelines API calls
export const feesAPI = {
  getAll: () => request('/fees'),
  createProgramme: (payload) => request('/fees/programmes', { method: 'POST', body: JSON.stringify(payload) }),
  updateProgramme: (id, payload) => request(`/fees/programmes/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteProgramme: (id) => request(`/fees/programmes/${id}`, { method: 'DELETE' }),
  updateGuideline: (sectionKey, payload) =>
    request(`/fees/guidelines/${sectionKey}`, { method: 'PUT', body: JSON.stringify(payload) })
};

// Contact Info API calls
export const contactAPI = {
  get: () => request('/contact'),
  update: (payload) => request('/contact', { method: 'PUT', body: JSON.stringify(payload) })
};

// Academics, Semesters, Batches & Courses API calls
export const academicAPI = {
  // Semesters
  getSemesters: () => request('/academics/semesters'),
  createSemester: (payload) => request('/academics/semesters', { method: 'POST', body: JSON.stringify(payload) }),
  updateSemester: (id, payload) => request(`/academics/semesters/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteSemester: (id) => request(`/academics/semesters/${id}`, { method: 'DELETE' }),

  // Batches & Sessions
  getBatches: () => request('/academics/batches'),
  createBatch: (payload) => request('/academics/batches', { method: 'POST', body: JSON.stringify(payload) }),
  updateBatch: (id, payload) => request(`/academics/batches/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteBatch: (id) => request(`/academics/batches/${id}`, { method: 'DELETE' }),

  // Courses
  getCourses: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/academics/courses${query ? `?${query}` : ''}`);
  },
  createCourse: (payload) => request('/academics/courses', { method: 'POST', body: JSON.stringify(payload) }),
  updateCourse: (id, payload) => request(`/academics/courses/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteCourse: (id) => request(`/academics/courses/${id}`, { method: 'DELETE' }),

  // Enrollments
  getEnrollments: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/academics/enrollments${query ? `?${query}` : ''}`);
  },
  enrollBatch: (payload) => request('/academics/enrollments/batch', { method: 'POST', body: JSON.stringify(payload) }),
  updateEnrollment: (id, payload) => request(`/academics/enrollments/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteEnrollment: (id) => request(`/academics/enrollments/${id}`, { method: 'DELETE' })
};

// Exam Marks, Grading Scales, Policies, SGPA/CGPA, Audit Logs & PDFs
export const examAPI = {
  getMarks: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/exams/marks${query ? `?${query}` : ''}`);
  },
  saveMarksBatch: (payload) => request('/exams/marks/batch', { method: 'POST', body: JSON.stringify(payload) }),

  // Grading Scale
  getGradingScale: () => request('/exams/grading-scale'),
  addGradeTier: (payload) => request('/exams/grading-scale', { method: 'POST', body: JSON.stringify(payload) }),
  updateGradeTier: (id, payload) => request(`/exams/grading-scale/${id}`, { method: 'PUT', body: JSON.stringify(payload) }),
  deleteGradeTier: (id) => request(`/exams/grading-scale/${id}`, { method: 'DELETE' }),
  resetGradingScale: () => request('/exams/grading-scale/reset', { method: 'POST' }),

  // Academic Policies
  getPolicies: () => request('/exams/policies'),
  updatePolicies: (payload) => request('/exams/policies', { method: 'PUT', body: JSON.stringify(payload) }),

  // SGPA / CGPA & Transcripts
  getSgpaCgpaOverview: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/exams/sgpa-cgpa-overview${query ? `?${query}` : ''}`);
  },
  getTranscript: (studentId) => request(`/exams/transcript/${studentId}`),
  getAuditLogs: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return request(`/exams/audit-logs${query ? `?${query}` : ''}`);
  },
  getStats: () => request('/exams/stats'),

  // PDF Downloads
  downloadTranscriptPDF: (studentId) => downloadPDF(`/exams/transcript/${studentId}/pdf`, `Transcript_${studentId}.pdf`),
  downloadReportCardPDF: (studentId, semesterId) =>
    downloadPDF(`/exams/report-card/${studentId}/pdf${semesterId ? `?semester_id=${semesterId}` : ''}`, `ReportCard_${studentId}.pdf`),
  downloadBatchPDF: (params = {}) => {
    const query = new URLSearchParams(params).toString();
    return downloadPDF(`/exams/batch-reports/pdf${query ? `?${query}` : ''}`, `Batch_Reports.pdf`);
  }
};
