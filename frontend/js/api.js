const API_BASE = '/api';

async function apiRequest(path, options = {}) {
  const config = {
    method: options.method || 'GET',
    credentials: 'include',
    headers: {
      ...(options.body ? { 'Content-Type': 'application/json' } : {}),
      ...(options.headers || {}),
    },
  };

  if (options.body !== undefined) {
    config.body = typeof options.body === 'string' ? options.body : JSON.stringify(options.body);
  }

  const response = await fetch(`${API_BASE}${path}`, config);

  if (options.rawResponse) {
    if (!response.ok) {
      const errData = await response.json().catch(() => ({ message: 'Request failed' }));
      const err = new Error(errData.message || 'Request failed');
      err.status = response.status;
      throw err;
    }
    return response;
  }

  const data = await response.json().catch(() => ({
    success: false,
    message: 'Unexpected server response',
  }));

  if (!response.ok) {
    if (response.status === 401 && !options.skipAuthRedirect) {
      window.location.href = '/index.html';
    }
    const err = new Error(data.message || `HTTP Error ${response.status}`);
    err.status = response.status;
    err.details = data.details || null;
    throw err;
  }

  return data;
}

function getRoleDashboardPath(role) {
  switch (role) {
    case 'ADMIN':
      return '/admin.html';
    case 'CR':
    case 'GR':
      return '/cr-gr.html';
    case 'TEACHER':
      return '/teacher.html';
    case 'HOD':
      return '/hod.html';
    case 'STUDENT':
      return '/student.html';
    default:
      return '/index.html';
  }
}

window.apiRequest = apiRequest;
window.getRoleDashboardPath = getRoleDashboardPath;
