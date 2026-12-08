
/**
 * API Client — DP3 UPDM (B)
 * Logic diperbaiki:
 * - URL API selalu dibaca dari localStorage terbaru.
 * - Penanganan respons Google Apps Script.
 * - Penanganan error jaringan dan JSON.
 * - Tidak menggunakan AbortController yang dapat membatalkan request.
 * - Tidak melakukan retry otomatis pada transaksi POST.
 * - Penanganan sesi kedaluwarsa lebih akurat.
 */
const API = (function() {
  const TOKEN_KEY = 'dp3_token';
  const URL_KEY = 'dp3_api_url';

  function getBase() {
    return (localStorage.getItem(URL_KEY) || '').trim();
  }

  function getToken() {
    return localStorage.getItem(TOKEN_KEY) || '';
  }

  function setToken(t) {
    localStorage.setItem(TOKEN_KEY, t);
  }

  function clearToken() {
    localStorage.removeItem(TOKEN_KEY);
  }

  async function request(action, payload = {}) {
    const BASE = getBase();

    if (!BASE) {
      throw new Error('API URL belum dikonfigurasi. Periksa Pengaturan Sistem.');
    }

    if (typeof action !== 'string' || !action.trim()) {
      throw new Error('Nama action API tidak valid.');
    }

    const body = {
      action: action.trim(),
      payload: payload || {},
      token: getToken()
    };

    let res;

    try {
      res = await fetch(BASE, {
        method: 'POST',
        headers: {
          'Content-Type': 'text/plain;charset=utf-8'
        },
        body: JSON.stringify(body),
        redirect: 'follow',
        cache: 'no-store',
        credentials: 'omit',
        mode: 'cors'
      });
    } catch (err) {
      if (err.name === 'AbortError') {
        throw new Error('Request dibatalkan oleh browser. Silakan coba kembali.');
      }

      throw new Error(
        'Tidak dapat menghubungi server DP3. Periksa koneksi internet dan URL Google Apps Script. Detail: ' +
        (err.message || 'Network error')
      );
    }

    if (!res.ok) {
      throw new Error('Server API mengembalikan HTTP ' + res.status);
    }

    let data;

    try {
      data = await res.json();
    } catch (_) {
      throw new Error(
        'Respons server bukan JSON yang valid. Periksa deployment Google Apps Script dan pastikan URL menggunakan /exec.'
      );
    }

    if (!data || typeof data !== 'object') {
      throw new Error('Format respons API tidak valid.');
    }

    if (data.ok !== true) {
      const code = Number(data.code || 0);

      if (code === 401 || data.error === 'SESSION_EXPIRED') {
        clearToken();

        if (!window.location.pathname.endsWith('/login.html')) {
          window.location.replace('login.html?expired=1');
        }

        throw new Error('Sesi telah berakhir. Silakan login kembali.');
      }

      if (code === 403) {
        throw new Error('Anda tidak memiliki izin untuk melakukan tindakan ini.');
      }

      throw new Error(data.error || 'Permintaan API gagal.');
    }

    return data;
  }

  return {
    get BASE() {
      return getBase();
    },

    getToken,
    setToken,
    clearToken,
    request,

    setBaseUrl(url) {
      const value = String(url || '').trim();

      if (value && !/^https:\/\/script\.google\.com\/macros\/s\/[^/]+\/exec\/?$/.test(value)) {
        throw new Error('URL Google Apps Script tidak valid. Gunakan URL deployment /exec.');
      }

      localStorage.setItem(URL_KEY, value.replace(/\/$/, ''));
    },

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
    systemHealth: () => request('system_health')
  };
})();
