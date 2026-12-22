import { apiRequest } from './client';

export const healthApi = {
  check: () => apiRequest('/health'),
};

export const authApi = {
  login: (email, password) =>
    apiRequest('/api/auth/login', { method: 'POST', body: { email, password } }),
  // `credential`: token signed by Google. `password`: only to connect an existing account.
  google: (credential, nonce, password) =>
    apiRequest('/api/auth/google', { method: 'POST', body: { credential, nonce, password } }),
  register: (data) => apiRequest('/api/auth/register', { method: 'POST', body: data }),
  me: () => apiRequest('/api/auth/me'),
  // New token for a session in use (the previous one stays valid until it expires).
  refresh: () => apiRequest('/api/auth/refresh', { method: 'POST', timeoutMs: 20000 }),
  updateProfile: (data) => apiRequest('/api/auth/me', { method: 'PATCH', body: data }),
  // Returns a new token: every other session is signed out on the server.
  changePassword: (currentPassword, newPassword) =>
    apiRequest('/api/auth/me/password', {
      method: 'POST',
      body: { current_password: currentPassword, new_password: newPassword },
    }),
  // Revokes the token on the server (all devices). A 401 here just means it already was.
  logout: () =>
    apiRequest('/api/auth/logout', {
      method: 'POST',
      skipUnauthorizedHandler: true,
      timeoutMs: 8000,
    }),
};

export const messageApi = {
  list: () => apiRequest('/api/messages', { background: true }),
  unread: () => apiRequest('/api/messages/unread', { background: true }),
  thread: (userId, after = 0) =>
    apiRequest(`/api/messages/${userId}?after=${after}`, { background: after > 0 }),
  send: (userId, content, quizId) =>
    apiRequest(`/api/messages/${userId}`, {
      method: 'POST',
      body: { content, quiz_id: quizId ?? null },
    }),
  markRead: (userId, lastId) =>
    apiRequest(`/api/messages/${userId}/read`, {
      method: 'PUT',
      body: { last_id: lastId },
      background: true,
    }),
};

export const quizApi = {
  list: () => apiRequest('/api/quizzes'),
  // Teacher: students, averages and latest results over all their quizzes.
  overview: () => apiRequest('/api/quizzes/overview'),
  get: (quizId) => apiRequest(`/api/quizzes/${quizId}`),
  create: (data) => apiRequest('/api/quizzes', { method: 'POST', body: data }),
  update: (quizId, data) => apiRequest(`/api/quizzes/${quizId}`, { method: 'PATCH', body: data }),
  remove: (quizId) => apiRequest(`/api/quizzes/${quizId}`, { method: 'DELETE' }),
  // A new draft with the same settings and questions, without the attempts.
  duplicate: (quizId, title) =>
    apiRequest(`/api/quizzes/${quizId}/duplicate`, { method: 'POST', body: { title } }),
  leaderboard: (quizId) => apiRequest(`/api/quizzes/${quizId}/leaderboard`),
  stats: (quizId) => apiRequest(`/api/quizzes/${quizId}/stats`),
};

export const questionApi = {
  list: (quizId) => apiRequest(`/api/quizzes/${quizId}/questions`),
  create: (quizId, data) =>
    apiRequest(`/api/quizzes/${quizId}/questions`, { method: 'POST', body: data }),
  update: (quizId, questionId, data) =>
    apiRequest(`/api/quizzes/${quizId}/questions/${questionId}`, { method: 'PUT', body: data }),
  remove: (quizId, questionId) =>
    apiRequest(`/api/quizzes/${quizId}/questions/${questionId}`, { method: 'DELETE' }),
};

export const importApi = {
  uploadFile: (quizId, file) => {
    const formData = new FormData();
    formData.append('file', file);
    return apiRequest(`/api/quizzes/${quizId}/imports/file`, { method: 'POST', formData });
  },
  fromOpenTDB: (quizId, data) =>
    apiRequest(`/api/quizzes/${quizId}/imports/opentdb`, { method: 'POST', body: data }),
  reports: (quizId) => apiRequest(`/api/quizzes/${quizId}/imports`),
  categories: () => apiRequest('/api/opentdb/categories'),
};

export const adminApi = {
  // The temporary password is returned once and never stored in clear.
  resetPassword: (userId) =>
    apiRequest(`/api/admin/users/${userId}/password-reset`, { method: 'POST' }),
  users: ({ search, role } = {}) => {
    const params = new URLSearchParams();
    if (search) params.set('search', search);
    if (role) params.set('role', role);
    const query = params.toString();
    return apiRequest(`/api/admin/users${query ? `?${query}` : ''}`);
  },
  audit: (limit = 30) => apiRequest(`/api/admin/audit?limit=${limit}`),
  setRole: (userId, role) =>
    apiRequest(`/api/admin/users/${userId}/role`, { method: 'PATCH', body: { role } }),
};

export const chatApi = {
  get: (attemptId) => apiRequest(`/api/attempts/${attemptId}/chat`),
  send: (attemptId, message, language) =>
    apiRequest(`/api/attempts/${attemptId}/chat`, {
      method: 'POST',
      body: { message, language },
      timeoutMs: 120000, // the model may take a while on long answers
    }),
  // During the quiz: explanations on the wording only.
  help: (attemptId) => apiRequest(`/api/attempts/${attemptId}/help`),
  askHelp: (attemptId, questionId, message, language) =>
    apiRequest(`/api/attempts/${attemptId}/help`, {
      method: 'POST',
      body: { message, language, question_id: questionId },
      timeoutMs: 30000, // the server gives up after 20 s: the clock is running
    }),
};

export const attemptApi = {
  start: (quizId) => apiRequest(`/api/quizzes/${quizId}/attempts`, { method: 'POST' }),
  mine: () => apiRequest('/api/attempts/me'),
  session: (attemptId) => apiRequest(`/api/attempts/${attemptId}/session`),
  saveAnswer: (attemptId, questionId, choiceId) =>
    apiRequest(`/api/attempts/${attemptId}/answers`, {
      method: 'PUT',
      body: { question_id: questionId, choice_id: choiceId },
      timeoutMs: 15000,
    }),
  submit: (attemptId, answers) =>
    apiRequest(`/api/attempts/${attemptId}/submit`, { method: 'POST', body: { answers } }),
  result: (attemptId) => apiRequest(`/api/attempts/${attemptId}/result`),
};
