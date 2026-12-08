/**
 * API Client — pusat komunikasi frontend dengan Google Apps Script
 */
const API = (function() {
  const BASE = localStorage.getItem('dp3_api_url') || ''; // Set di pengaturan
  const TOKEN_KEY = 'dp3_token';

  function getToken() { return localStorage.getItem(TOKEN_KEY) || ''; }
  function setToken(t) { localStorage.setItem(TOKEN_KEY, t); }
  function clearToken() { localStorage.removeItem(TOKEN_KEY); }

  async function request(action, payload = {}) {
    if (!BASE) throw new Error('API URL belum dikonfigurasi');
    const body = { action, payload, token: getToken() };
    const res = await fetch(BASE, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(body),
      redirect: 'follow'
    });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (!data.ok) {
      if (data.code === 401 || data.error === 'SESSION_EXPIRED') {
        clearToken();
        window.location.href = 'login.html?expired=1';
        return;
      }
      throw new Error(data.error || 'Request failed');
    }
    return data;
  }

  return {
    BASE, getToken, setToken, clearToken, request,
    setBaseUrl(url) { localStorage.setItem('dp3_api_url', url); },
    // Auth
    login: (username, password) => request('login', { username, password }),
    logout: () => request('logout'),
    session: () => request('session'),
    // Users
    listUsers: (f) => request('list_users', f),
    createUser: (p) => request('create_user', p),
    updateUser: (p) => request('update_user', p),
    resetPassword: (id) => request('reset_password', { userId: id }),
    setUserStatus: (id, act) => request(act, { id }),
    // Roles, employees, units
    listRoles: () => request('list_roles'),
    listEmployees: (f) => request('list_employees', f),
    listUnits: () => request('list_units'),
    listPositions: () => request('list_positions'),
    // Periods
    listPeriods: () => request('list_periods'),
    createPeriod: (p) => request('create_period', p),
    setActivePeriod: (id) => request('set_active_period', { id }),
    // DP3
    listDP3: (f) => request('list_dp3', f),
    getDP3: (id) => request('get_dp3', { id }),
    createDP3: (p) => request('create_dp3', p),
    updateDP3: (p) => request('update_dp3', p),
    submitDP3: (id, notes) => request('submit_dp3', { id, notes }),
    signEmployee: (id) => request('sign_employee', { id }),
    signSupervisor: (id, notes) => request('sign_supervisor', { id, notes }),
    signDean: (id) => request('sign_dean', { id }),
    rejectDP3: (id, reason) => request('reject_dp3', { id, reason }),
    // Signature
    uploadSignature: (imageBase64) => request('upload_signature', { imageBase64 }),
    getSignature: () => request('get_signature'),
    // Dashboard
    dashboardStats: () => request('dashboard_stats'),
    progressSummary: () => request('dp3_progress'),
    // Notifications
    listNotifications: () => request('list_notifications'),
    markRead: (id) => request('mark_read', { id }),
    // Backup
    triggerBackup: () => request('trigger_backup'),
    backupHistory: () => request('backup_history'),
    // System
    systemHealth: () => request('system_health'),
  };
})();
