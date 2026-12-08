/**
 * APP.JS — Main application logic
 * Real-time polling, role-based views, DP3 workflows
 */

const State = {
  user: null,
  permissions: {},
  session: null,
  currentView: 'dashboard',
  pollingTimer: null,
  notifications: [],
  cache: {}
};

const ROLES = {
  SUPER_ADMIN: { label: 'Super Admin', nav: [
    { id: 'dashboard', icon: '📊', label: 'Dashboard' },
    { id: 'users', icon: '👥', label: 'Manajemen Pengguna' },
    { id: 'roles', icon: '🔐', label: 'Role & Permission' },
    { id: 'employees', icon: '🎓', label: 'Master Pegawai' },
    { id: 'periods', icon: '📅', label: 'Periode DP3' },
    { id: 'dp3', icon: '📄', label: 'Manajemen DP3' },
    { id: 'workflow', icon: '🔄', label: 'Monitoring Workflow' },
    { id: 'reports', icon: '📈', label: 'Laporan & Analitik' },
    { id: 'audit', icon: '📋', label: 'Audit Trail' },
    { id: 'backup', icon: '💾', label: 'Backup & Restore' },
    { id: 'settings', icon: '⚙️', label: 'Pengaturan Sistem' },
  ]},
  ADMIN_USERS: { label: 'Admin Pengguna', nav: [
    { id: 'dashboard', icon: '📊', label: 'Dashboard' },
    { id: 'users', icon: '👥', label: 'Data Pengguna' },
    { id: 'employees', icon: '🎓', label: 'Master Pegawai' },
    { id: 'audit', icon: '📋', label: 'Riwayat Aktivitas' },
  ]},
  EMPLOYEE: { label: 'Karyawan', nav: [
    { id: 'dashboard', icon: '📊', label: 'Dashboard Saya' },
    { id: 'my_dp3', icon: '📄', label: 'Penilaian Saya' },
    { id: 'final_docs', icon: '📁', label: 'Dokumen Final' },
  ]},
  DIRECT_SUPERVISOR: { label: 'Atasan Langsung', nav: [
    { id: 'dashboard', icon: '📊', label: 'Dashboard Penilai' },
    { id: 'dp3', icon: '📄', label: 'Daftar Pegawai' },
    { id: 'workflow', icon: '🔄', label: 'Menunggu Pemeriksaan' },
  ]},
  DEAN_UNIT_HEAD: { label: 'Dekan/Kepala Unit', nav: [
    { id: 'dashboard', icon: '📊', label: 'Dashboard Unit' },
    { id: 'dp3', icon: '📄', label: 'Data Pegawai Unit' },
    { id: 'workflow', icon: '🔄', label: 'Menunggu Pengesahan' },
  ]}
};


/* ============= INIT — FIXED ============= */
(async function init() {

  // Theme
  const theme = localStorage.getItem('dp3_theme') || 'light';
  document.documentElement.setAttribute('data-theme', theme);

  // Auth check
  if (!API.getToken()) {
    window.location.replace('login.html');
    return;
  }

  try {
    // Validasi sesi ke server
    const res = await API.session();

    if (!res || !res.user) {
      throw new Error('Data sesi pengguna tidak valid.');
    }

    State.user = res.user;
    State.permissions = res.permissions || {};
    State.session = res;

    // Render navigasi dan identitas
    renderShell();

    // FIX: Dashboard sudah terdaftar pada VIEWS.dashboard.
    // Fungsi loadDashboard() sebelumnya tidak pernah dibuat.
    await navigateToInitialDashboard();

    // Jalankan polling setelah dashboard berhasil dimuat
    startPolling();

  } catch (err) {

    console.error('[DP3 INIT ERROR]', err);

    // Jangan menghapus token akibat gangguan jaringan.
    // Penghapusan token hanya dilakukan oleh API saat menerima
    // respons SESSION_EXPIRED / HTTP API code 401.

    const message = String(err.message || '');

    if (
      message.includes('Sesi telah berakhir') ||
      message.includes('SESSION_EXPIRED')
    ) {
      API.clearToken();
      window.location.replace('login.html?expired=1');
      return;
    }

    const main = document.getElementById('mainContent');

    if (main) {
      main.innerHTML = errorState(
        'Gagal memuat aplikasi: ' + message
      );
    }
  }
})();

/* Dashboard awal */
async function navigateToInitialDashboard() {
  State.currentView = 'dashboard';

  document.querySelectorAll('#mainNav a').forEach(a => {
    a.classList.toggle('active', a.dataset.view === 'dashboard');
  });

  document.getElementById('breadcrumb').innerHTML =
    '<strong>Dashboard</strong>';

  await VIEWS.dashboard();
}


/* ============= SHELL ============= */
function renderShell() {
  const u = State.user;
  document.getElementById('userNama').textContent = u.nama;
  document.getElementById('userRole').textContent = ROLES[u.role]?.label || u.role;
  document.getElementById('userAvatar').textContent = (u.nama || '?').charAt(0).toUpperCase();

  const nav = ROLES[u.role]?.nav || [];
  const navEl = document.getElementById('mainNav');
  navEl.innerHTML = nav.map(item =>
    `<a href="#${item.id}" data-view="${item.id}">
      <span class="icon">${item.icon}</span>
      <span class="nav-label">${item.label}</span>
    </a>`
  ).join('');

  navEl.querySelectorAll('a').forEach(a => {
    a.addEventListener('click', (e) => {
      e.preventDefault();
      navigateTo(a.dataset.view);
    });
  });
}

function navigateTo(view) {
  State.currentView = view;
  document.querySelectorAll('#mainNav a').forEach(a => {
    a.classList.toggle('active', a.dataset.view === view);
  });
  document.getElementById('breadcrumb').innerHTML = `<strong>${currentLabel(view)}</strong>`;
  const renderer = VIEWS[view];
  if (renderer) renderer();
  else document.getElementById('mainContent').innerHTML =
    `<div class="empty-state"><div class="icon">🚧</div><h3>Halaman dalam pengembangan</h3></div>`;
  // close mobile sidebar
  document.getElementById('sidebar').classList.remove('open');
}

function currentLabel(view) {
  for (const r of Object.values(ROLES)) {
    const item = r.nav.find(n => n.id === view);
    if (item) return item.label;
  }
  return 'Dashboard';
}

/* ============= VIEWS ============= */
const VIEWS = {};

VIEWS.dashboard = async function() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `<div class="loading-skeleton" style="height:120px;margin-bottom:16px"></div>
    <div class="loading-skeleton" style="height:300px"></div>`;
  try {
    const stats = await API.dashboardStats();
    const s = stats.stats;
    let cards = '';
    if (State.user.role === 'SUPER_ADMIN' || State.user.role === 'ADMIN_USERS') {
      cards = `
        ${card('Total Pegawai', s.totalEmployees, '')}
        ${card('Total Pengguna', s.totalUsers, '')}
        ${card('Pengguna Aktif', s.activeUsers, 'success')}
        ${card('Pengguna Nonaktif', s.inactiveUsers, 'warning')}
        ${card('Total DP3', s.totalDP3, 'accent')}
        ${card('DP3 Selesai', s.dp3Selesai, 'success')}
        ${card('Menunggu TTD Karyawan', s.dp3MenungguKaryawan, 'warning')}
        ${card('Menunggu TTD Atasan', s.dp3MenungguAtasan, 'warning')}
        ${card('Menunggu TTD Dekan', s.dp3MenungguDekan, 'warning')}
        ${card('Periode Aktif', s.activePeriod, 'accent')}
      `;
    } else if (State.user.role === 'EMPLOYEE') {
      const dp3 = await API.listDP3({});
      const mine = dp3.dp3 || [];
      const pending = mine.filter(d => d.status_workflow === 'WAITING_EMPLOYEE').length;
      const done = mine.filter(d => d.status_workflow === 'COMPLETED').length;
      cards = `
        ${card('Total DP3 Saya', mine.length, 'accent')}
        ${card('Menunggu TTD', pending, 'warning')}
        ${card('Selesai', done, 'success')}
      `;
    } else {
      const dp3 = await API.listDP3({});
      const mine = dp3.dp3 || [];
      const pending = mine.filter(d =>
  String(d.status_workflow || '').startsWith('WAITING')
).length;
      cards = `
        ${card('Total DP3', mine.length, 'accent')}
        ${card('Menunggu Tindakan', pending, 'warning')}
        ${card('Selesai', mine.filter(d => d.status_workflow === 'COMPLETED').length, 'success')}
      `;
    }

    main.innerHTML = `
      <div class="page-header">
        <div><h1>Selamat datang, ${State.user.nama}</h1>
        <p>${new Date().toLocaleDateString('id-ID', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })}</p></div>
      </div>
      <div class="stats-grid">${cards}</div>
      <div class="card">
        <div class="card-header"><h3>DP3 Terbaru</h3>
          <button class="btn sm secondary" onclick="navigateTo('${State.user.role === 'EMPLOYEE' ? 'my_dp3' : 'dp3'}')">Lihat Semua</button>
        </div>
        <div class="card-body" id="recentDP3"><div class="empty-state">Memuat...</div></div>
      </div>
    `;
    loadRecentDP3();
  } catch (err) {
    main.innerHTML = errorState(err.message);
  }
};

VIEWS.dp3 = VIEWS.my_dp3 = VIEWS.final_docs = async function() {
  const main = document.getElementById('mainContent');
  const isEmployee = State.user.role === 'EMPLOYEE';
  const isFinal = State.currentView === 'final_docs';
  main.innerHTML = `
    <div class="page-header">
      <div><h1>${isFinal ? 'Dokumen Final' : 'Daftar DP3'}</h1>
      <p>Kelola dan pantau status DP3</p></div>
      ${['SUPER_ADMIN','DIRECT_SUPERVISOR','ADMIN_USERS'].includes(State.user.role) ?
        `<div class="actions"><button class="btn" onclick="openCreateDP3()">+ Buat DP3 Baru</button></div>` : ''}
    </div>
    <div class="card">
      <div class="table-toolbar">
        <input type="text" id="dp3Search" placeholder="Cari nama / nomor dokumen…" style="flex:1;min-width:180px">
        <select id="dp3StatusFilter">
          <option value="">Semua Status</option>
          <option value="DRAFT">Draft</option>
          <option value="WAITING_EMPLOYEE">Menunggu Karyawan</option>
          <option value="WAITING_SUPERVISOR">Menunggu Atasan</option>
          <option value="WAITING_DEAN">Menunggu Dekan</option>
          <option value="COMPLETED">Selesai</option>
          <option value="REJECTED">Dikembalikan</option>
        </select>
      </div>
      <div class="table-wrap" id="dp3Table"><div class="empty-state">Memuat...</div></div>
    </div>
  `;
  document.getElementById('dp3Search').addEventListener('input', debounce(loadDP3Table, 300));
  document.getElementById('dp3StatusFilter').addEventListener('change', loadDP3Table);
  loadDP3Table();
};

VIEWS.users = async function() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header">
      <div><h1>Manajemen Pengguna</h1><p>Kelola akun pengguna sistem</p></div>
      <div class="actions"><button class="btn" onclick="openCreateUser()">+ Tambah Pengguna</button></div>
    </div>
    <div class="card">
      <div class="table-toolbar">
        <input type="text" id="userSearch" placeholder="Cari nama / username…" style="flex:1;min-width:180px">
        <select id="roleFilter">
          <option value="">Semua Role</option>
          <option value="SUPER_ADMIN">Super Admin</option>
          <option value="ADMIN_USERS">Admin Users</option>
          <option value="EMPLOYEE">Karyawan</option>
          <option value="DIRECT_SUPERVISOR">Atasan Langsung</option>
          <option value="DEAN_UNIT_HEAD">Dekan</option>
        </select>
        <select id="statusFilter">
          <option value="">Semua Status</option>
          <option value="AKTIF">Aktif</option>
          <option value="NONAKTIF">Nonaktif</option>
        </select>
      </div>
      <div class="table-wrap" id="usersTable"><div class="empty-state">Memuat...</div></div>
    </div>
  `;
  document.getElementById('userSearch').addEventListener('input', debounce(loadUsersTable, 300));
  document.getElementById('roleFilter').addEventListener('change', loadUsersTable);
  document.getElementById('statusFilter').addEventListener('change', loadUsersTable);
  loadUsersTable();
};

VIEWS.employees = async function() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header"><div><h1>Master Pegawai</h1><p>Data pegawai untuk DP3</p></div></div>
    <div class="card"><div class="table-wrap" id="empTable"><div class="empty-state">Memuat...</div></div></div>
  `;
  try {
    const res = await API.listEmployees({});
    const rows = res.employees || [];
    document.getElementById('empTable').innerHTML = rows.length === 0
      ? `<div class="empty-state"><div class="icon">👤</div><p>Belum ada data pegawai</p></div>`
      : `<table class="data"><thead><tr>
          <th>Nama</th><th>NIK</th><th>Jabatan</th><th>Pangkat/Gol</th><th>Unit</th>
        </tr></thead><tbody>${rows.map(e => `
          <tr>
            <td data-label="Nama">${escapeHtml(e.nama)}</td>
            <td data-label="NIK">${escapeHtml(e.nik)}</td>
            <td data-label="Jabatan">${escapeHtml(e.jabatan)}</td>
            <td data-label="Pangkat/Gol">${escapeHtml(e.pangkat)} / ${escapeHtml(e.golongan)}</td>
            <td data-label="Unit">${escapeHtml(e.unit_id)}</td>
          </tr>`).join('')}</tbody></table>`;
  } catch (err) {
    document.getElementById('empTable').innerHTML = errorState(err.message);
  }
};

VIEWS.periods = async function() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header">
      <div><h1>Periode DP3</h1><p>Kelola periode penilaian tahunan</p></div>
      <div class="actions"><button class="btn" onclick="openCreatePeriod()">+ Tambah Periode</button></div>
    </div>
    <div class="card"><div class="table-wrap" id="periodsTable"><div class="empty-state">Memuat...</div></div></div>
  `;
  loadPeriodsTable();
};

VIEWS.workflow = async function() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header"><div><h1>Monitoring Workflow</h1><p>Pantau alur persetujuan DP3</p></div></div>
    <div class="card"><div class="table-wrap" id="wfTable"><div class="empty-state">Memuat...</div></div></div>
  `;
  try {
    const res = await API.listDP3({});
    const rows = res.dp3 || [];
    const groups = {};
    rows.forEach(r => {
      const s = r.status_workflow || 'DRAFT';
      groups[s] = (groups[s] || 0) + 1;
    });
    document.getElementById('wfTable').innerHTML = `
      <div style="padding:20px;display:grid;grid-template-columns:repeat(auto-fit,minmax(200px,1fr));gap:12px">
        ${Object.entries(groups).map(([k, v]) => `
          <div class="stat-card"><div class="label">${statusLabel(k)}</div>
            <div class="value accent">${v}</div></div>`).join('')}
      </div>
    `;
  } catch (err) { document.getElementById('wfTable').innerHTML = errorState(err.message); }
};

VIEWS.roles = async function() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header"><div><h1>Role & Permission</h1><p>Kelola role dan hak akses</p></div></div>
    <div class="card"><div class="table-wrap" id="rolesTable"><div class="empty-state">Memuat...</div></div></div>
  `;
  try {
    const res = await API.listRoles();
    const rows = res.roles || [];
    document.getElementById('rolesTable').innerHTML = `
      <table class="data"><thead><tr><th>ID</th><th>Nama</th><th>Deskripsi</th><th>Aksi</th></tr></thead>
      <tbody>${rows.map(r => `<tr>
        <td data-label="ID"><code>${r.id}</code></td>
        <td data-label="Nama">${escapeHtml(r.name)}</td>
        <td data-label="Deskripsi">${escapeHtml(r.description)}</td>
        <td data-label="Aksi"><button class="btn sm secondary" onclick="showPermissions('${r.id}')">Lihat Permission</button></td>
      </tr>`).join('')}</tbody></table>
    `;
  } catch (err) { document.getElementById('rolesTable').innerHTML = errorState(err.message); }
};

VIEWS.audit = async function() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header"><div><h1>Audit Trail</h1><p>Riwayat aktivitas sistem</p></div></div>
    <div class="card"><div class="table-wrap" id="auditTable"><div class="empty-state">Memuat...</div></div></div>
  `;
  try {
    const res = await API.request('audit_logs', {});
    const rows = res.logs || [];
    document.getElementById('auditTable').innerHTML = rows.length === 0
      ? '<div class="empty-state"><div class="icon">📋</div><p>Belum ada aktivitas</p></div>'
      : `<table class="data"><thead><tr>
          <th>Waktu</th><th>User</th><th>Modul</th><th>Aksi</th><th>Status</th>
        </tr></thead><tbody>${rows.slice(0, 200).map(r => `<tr>
          <td data-label="Waktu">${formatDate(r.timestamp)}</td>
          <td data-label="User">${escapeHtml(r.username)}</td>
          <td data-label="Modul">${escapeHtml(r.module)}</td>
          <td data-label="Aksi">${escapeHtml(r.action)}</td>
          <td data-label="Status"><span class="badge ${r.status === 'OK' ? 'success' : 'danger'}">${r.status}</span></td>
        </tr>`).join('')}</tbody></table>`;
  } catch (err) { document.getElementById('auditTable').innerHTML = errorState(err.message); }
};

VIEWS.backup = async function() {
  const main = document.getElementById('mainContent');
  main.innerHTML = `
    <div class="page-header">
      <div><h1>Backup & Restore</h1><p>Backup nilai master per tahun</p></div>
      <div class="actions"><button class="btn" id="runBackupBtn">💾 Jalankan Backup Sekarang</button></div>
    </div>
    <div class="card"><div class="card-header"><h3>Riwayat Backup</h3></div>
      <div class="card-body" id="backupHistory"><div class="empty-state">Memuat...</div></div></div>
  `;
  document.getElementById('runBackupBtn').addEventListener('click', async (e) => {
    e.target.disabled = true; e.target.textContent = 'Memproses...';
    try {
      const res = await API.triggerBackup();
      toast('Backup selesai: ' + (res.results || []).length + ' tahun diproses', 'success');
      loadBackupHistory();
    } catch (err) { toast(err.message, 'error'); }
    finally { e.target.disabled = false; e.target.textContent = '💾 Jalankan Backup Sekarang'; }
  });
  loadBackupHistory();
};

VIEWS.settings = async function() {
  document.getElementById('mainContent').innerHTML = `
    <div class="page-header"><div><h1>Pengaturan Sistem</h1><p>Konfigurasi aplikasi</p></div></div>
    <div class="card"><div class="card-body" style="padding:20px">
      <div class="form-grid">
        <div class="form-field full">
          <label>API URL (Google Apps Script)</label>
          <input type="text" id="apiUrlInput" value="${escapeHtml(API.BASE)}">
        </div>
        <div class="form-field full">
          <label>Zona Waktu</label>
          <input type="text" value="Asia/Jakarta" disabled>
        </div>
        <div class="form-field full">
          <button class="btn" onclick="saveSettings()">Simpan Pengaturan</button>
        </div>
      </div>
    </div></div>
  `;
};

async function loadBackupHistory() {
  try {
    const res = await API.backupHistory();
    const rows = res.backups || [];
    document.getElementById('backupHistory').innerHTML = rows.length === 0
      ? '<div class="empty-state"><div class="icon">💾</div><p>Belum ada backup</p></div>'
      : `<div style="padding:16px">${rows.map(b => `
        <div class="card" style="margin-bottom:8px">
          <div class="card-header"><h3>${b.folder}</h3></div>
          <div class="card-body" style="padding:12px 20px">
            ${b.files.length === 0 ? '<p style="color:var(--text-2)">Tidak ada file</p>' :
              b.files.map(f => `<a href="${f.url}" target="_blank" class="btn sm secondary" style="margin-right:6px">📄 ${escapeHtml(f.name)}</a>`).join('')}
          </div>
        </div>
      `).join('')}</div>`;
  } catch (err) {
    document.getElementById('backupHistory').innerHTML = errorState(err.message);
  }
}

/* ============= TABLE LOADERS ============= */
async function loadRecentDP3() {
  const el = document.getElementById('recentDP3');
  try {
    const res = await API.listDP3({});
    const rows = (res.dp3 || []).slice(0, 5);
    if (rows.length === 0) {
      el.innerHTML = `<div class="empty-state"><div class="icon">📄</div><p>Belum ada DP3</p></div>`;
      return;
    }
    el.innerHTML = `<table class="data"><thead><tr>
        <th>No. Dokumen</th><th>Pegawai</th><th>Periode</th><th>Rata-rata</th><th>Status</th><th>Aksi</th>
      </tr></thead><tbody>${rows.map(d => `
        <tr>
          <td data-label="No."><code>${escapeHtml(d.nomor_dokumen)}</code></td>
          <td data-label="Pegawai">${escapeHtml(d.employee_nama)}</td>
          <td data-label="Periode">${escapeHtml(d.period_id)}</td>
          <td data-label="Rata-rata">${d.rata_rata}</td>
          <td data-label="Status">${statusBadge(d.status_workflow)}</td>
          <td data-label="Aksi"><button class="btn sm secondary" onclick="viewDP3('${d.id}')">Lihat</button></td>
        </tr>`).join('')}</tbody></table>`;
  } catch (err) { el.innerHTML = errorState(err.message); }
}

async function loadDP3Table() {
  const el = document.getElementById('dp3Table');
  if (!el) return;
  const f = {
    q: document.getElementById('dp3Search')?.value || '',
    status: document.getElementById('dp3StatusFilter')?.value || ''
  };
  try {
    const res = await API.listDP3(f);
    const rows = res.dp3 || [];
    if (rows.length === 0) {
      el.innerHTML = `<div class="empty-state"><div class="icon">📄</div><p>Tidak ada DP3</p></div>`;
      return;
    }
    el.innerHTML = `<table class="data"><thead><tr>
        <th>No. Dokumen</th><th>Pegawai</th><th>Jabatan</th><th>Periode</th>
        <th>Rata-rata</th><th>Status</th><th>Aksi</th>
      </tr></thead><tbody>${rows.map(d => `
        <tr>
          <td data-label="No."><code>${escapeHtml(d.nomor_dokumen)}</code></td>
          <td data-label="Pegawai">${escapeHtml(d.employee_nama || '-')}</td>
          <td data-label="Jabatan">${escapeHtml(d.employee_jabatan || '-')}</td>
          <td data-label="Periode">${escapeHtml(d.period_id || '-')}</td>
          <td data-label="Rata-rata"><strong>${d.rata_rata}</strong> <span class="badge info">${escapeHtml(d.kategori)}</span></td>
          <td data-label="Status">${statusBadge(d.status_workflow)}</td>
          <td data-label="Aksi"><div class="actions">
            <button class="btn sm secondary" onclick="viewDP3('${d.id}')">Detail</button>
            ${actionButtonFor(d)}
          </div></td>
        </tr>`).join('')}</tbody></table>`;
  } catch (err) { el.innerHTML = errorState(err.message); }
}

async function loadUsersTable() {
  const el = document.getElementById('usersTable');
  if (!el) return;
  const f = {
    q: document.getElementById('userSearch')?.value || '',
    role: document.getElementById('roleFilter')?.value || '',
    status: document.getElementById('statusFilter')?.value || ''
  };
  try {
    const res = await API.listUsers(f);
    const rows = res.users || [];
    if (rows.length === 0) {
      el.innerHTML = '<div class="empty-state"><div class="icon">👥</div><p>Tidak ada pengguna</p></div>';
      return;
    }
    el.innerHTML = `<table class="data"><thead><tr>
        <th>Nama</th><th>Username</th><th>Email</th><th>Role</th><th>Status</th><th>Login Terakhir</th><th>Aksi</th>
      </tr></thead><tbody>${rows.map(u => `
        <tr>
          <td data-label="Nama">${escapeHtml(u.nama)}</td>
          <td data-label="Username"><code>${escapeHtml(u.username)}</code></td>
          <td data-label="Email">${escapeHtml(u.email || '-')}</td>
          <td data-label="Role"><span class="badge info">${escapeHtml(u.role)}</span></td>
          <td data-label="Status">${u.status === 'AKTIF' ? '<span class="badge success">Aktif</span>' : '<span class="badge gray">Nonaktif</span>'}</td>
          <td data-label="Login">${u.last_login ? formatDate(u.last_login) : '-'}</td>
          <td data-label="Aksi"><div class="actions">
            <button class="btn sm secondary" onclick="openEditUser('${u.id}')">Edit</button>
            <button class="btn sm secondary" onclick="resetUserPassword('${u.id}')">Reset</button>
            <button class="btn sm ${u.status === 'AKTIF' ? 'danger' : 'success'}" onclick="toggleUserStatus('${u.id}', '${u.status}')">${u.status === 'AKTIF' ? 'Nonaktifkan' : 'Aktifkan'}</button>
          </div></td>
        </tr>`).join('')}</tbody></table>`;
  } catch (err) { el.innerHTML = errorState(err.message); }
}

async function loadPeriodsTable() {
  const el = document.getElementById('periodsTable');
  try {
    const res = await API.listPeriods();
    const rows = res.periods || [];
    el.innerHTML = rows.length === 0
      ? '<div class="empty-state"><div class="icon">📅</div><p>Belum ada periode</p></div>'
      : `<table class="data"><thead><tr>
          <th>Tahun</th><th>Nama</th><th>Mulai</th><th>Selesai</th><th>Status</th><th>Aksi</th>
        </tr></thead><tbody>${rows.map(p => `<tr>
          <td data-label="Tahun">${p.tahun}</td>
          <td data-label="Nama">${escapeHtml(p.nama)}</td>
          <td data-label="Mulai">${formatDate(p.tanggal_mulai)}</td>
          <td data-label="Selesai">${formatDate(p.tanggal_selesai)}</td>
          <td data-label="Status">${p.aktif ? '<span class="badge success">Aktif</span>' : '<span class="badge gray">Tidak Aktif</span>'}</td>
          <td data-label="Aksi">${!p.aktif ? `<button class="btn sm secondary" onclick="activatePeriod('${p.id}')">Aktifkan</button>` : '-'}</td>
        </tr>`).join('')}</tbody></table>`;
  } catch (err) { el.innerHTML = errorState(err.message); }
}

/* ============= ACTIONS ============= */
function actionButtonFor(d) {
  const u = State.user;
  if (d.status_workflow === 'DRAFT' && ['SUPER_ADMIN', 'DIRECT_SUPERVISOR'].includes(u.role))
    return `<button class="btn sm accent" onclick="submitDP3('${d.id}')">Kirim</button>`;
  if (d.status_workflow === 'WAITING_EMPLOYEE' && u.role === 'EMPLOYEE')
    return `<button class="btn sm success" onclick="signEmployee('${d.id}')">Tanda Tangan</button>`;
  if (d.status_workflow === 'WAITING_SUPERVISOR' && u.role === 'DIRECT_SUPERVISOR')
    return `<button class="btn sm success" onclick="signSupervisor('${d.id}')">Tanda Tangan</button>`;
  if (d.status_workflow === 'WAITING_DEAN' && u.role === 'DEAN_UNIT_HEAD')
    return `<button class="btn sm success" onclick="signDean('${d.id}')">Sahkan</button>`;
  if (d.status_workflow === 'COMPLETED')
    return `<button class="btn sm secondary" onclick="viewDP3('${d.id}')">Cetak PDF</button>`;
  return '';
}

async function viewDP3(id) {
  openModal('Detail DP3', '<div class="loading-skeleton" style="height:200px"></div>');
  try {
    const res = await API.getDP3(id);
    const d = res.dp3, emp = res.employee, ev = res.evaluator, period = res.period;
    const nilaiLabels = ['Kesetiaan','Kinerja','Tanggung Jawab','Disiplin','Prakarsa','Kerjasama','Kejujuran','Kepemimpinan'];
    const rowsNilai = nilaiLabels.map((label, i) => {
      const v = d['nilai_' + (i+1)] || 0;
      return `<tr><td>${i+1}. ${label}</td><td style="text-align:center">${v}</td>
        <td style="text-align:center">${angkaKeKata(v)}</td></tr>`;
    }).join('');
    openModal('DP3 — ' + d.nomor_dokumen, `
      <div style="margin-bottom:12px"><strong>Status:</strong> ${statusBadge(d.status_workflow)}</div>
      <table class="data" style="margin-bottom:16px">
        <tr><th>Pegawai</th><td>${escapeHtml(emp.nama)}</td></tr>
        <tr><th>NIK</th><td>${escapeHtml(emp.nik)}</td></tr>
        <tr><th>Jabatan</th><td>${escapeHtml(emp.jabatan)}</td></tr>
        <tr><th>Periode</th><td>${escapeHtml(period.nama || '')}</td></tr>
      </table>
      <h4>Nilai Unsur</h4>
      <table class="data"><thead><tr><th>Unsur</th><th>Angka</th><th>Sebutan</th></tr></thead>
      <tbody>${rowsNilai}</tbody>
      <tfoot>
        <tr><th>Rata-rata</th><th style="text-align:center">${d.rata_rata}</th><th>${escapeHtml(d.kategori)}</th></tr>
      </tfoot></table>
      <p style="margin-top:16px"><strong>Catatan:</strong> ${escapeHtml(d.catatan_kelebihan || '-')}</p>
    `, [
      { label: 'Tutup', secondary: true, onclick: closeModal },
      { label: 'Cetak / PDF', onclick: () => printDP3(d, emp, ev, period) }
    ]);
  } catch (err) { toast(err.message, 'error'); closeModal(); }
}

async function submitDP3(id) {
  if (!confirm('Kirim DP3 ini ke karyawan untuk ditandatangani?')) return;
  try { await API.submitDP3(id, ''); toast('DP3 dikirim', 'success'); refreshView(); }
  catch (err) { toast(err.message, 'error'); }
}

async function signEmployee(id) {
  if (!confirm('Tandatangani DP3 ini sebagai karyawan?')) return;
  try { await API.signEmployee(id); toast('Berhasil ditandatangani', 'success'); refreshView(); }
  catch (err) { toast(err.message, 'error'); }
}

async function signSupervisor(id) {
  if (!confirm('Tandatangani DP3 ini sebagai atasan langsung?')) return;
  try { await API.signSupervisor(id, ''); toast('Berhasil ditandatangani', 'success'); refreshView(); }
  catch (err) { toast(err.message, 'error'); }
}

async function signDean(id) {
  if (!confirm('Sahkan DP3 ini?')) return;
  try { await API.signDean(id); toast('DP3 telah disahkan', 'success'); refreshView(); }
  catch (err) { toast(err.message, 'error'); }
}

function openCreateUser() {
  openModal('Tambah Pengguna', `
    <div class="form-grid">
      <div class="form-field"><label>Nama Lengkap *</label><input id="cu_nama"></div>
      <div class="form-field"><label>Username *</label><input id="cu_username"></div>
      <div class="form-field"><label>Password *</label><input id="cu_password" type="text" value="Temp@${Math.floor(100000 + Math.random()*900000)}"></div>
      <div class="form-field"><label>Email</label><input id="cu_email" type="email"></div>
      <div class="form-field"><label>No. WhatsApp</label><input id="cu_phone"></div>
      <div class="form-field"><label>NIK</label><input id="cu_nik"></div>
      <div class="form-field"><label>Role *</label><select id="cu_role">
        <option value="EMPLOYEE">Karyawan</option>
        <option value="DIRECT_SUPERVISOR">Atasan Langsung</option>
        <option value="DEAN_UNIT_HEAD">Dekan/Kepala Unit</option>
        <option value="ADMIN_USERS">Admin Users</option>
      </select></div>
      <div class="form-field"><label>Jabatan</label><input id="cu_jabatan"></div>
    </div>
  `, [
    { label: 'Batal', secondary: true, onclick: closeModal },
    { label: 'Simpan', onclick: async () => {
      try {
        await API.createUser({
          nama: val('cu_nama'), username: val('cu_username'), password: val('cu_password'),
          email: val('cu_email'), phone: val('cu_phone'), nik: val('cu_nik'),
          role: val('cu_role'), jabatan: val('cu_jabatan')
        });
        toast('Pengguna dibuat', 'success'); closeModal(); loadUsersTable();
      } catch (err) { toast(err.message, 'error'); }
    }}
  ]);
}

async function openEditUser(id) {
  const res = await API.request('get_user', { id });
  const u = res.user;
  openModal('Edit Pengguna', `
    <div class="form-grid">
      <div class="form-field"><label>Nama</label><input id="eu_nama" value="${escapeHtml(u.nama)}"></div>
      <div class="form-field"><label>Email</label><input id="eu_email" value="${escapeHtml(u.email || '')}"></div>
      <div class="form-field"><label>Role</label><select id="eu_role">
        ${['SUPER_ADMIN','ADMIN_USERS','EMPLOYEE','DIRECT_SUPERVISOR','DEAN_UNIT_HEAD'].map(r =>
          `<option value="${r}" ${r === u.role ? 'selected' : ''}>${r}</option>`).join('')}
      </select></div>
      <div class="form-field"><label>Jabatan</label><input id="eu_jabatan" value="${escapeHtml(u.jabatan || '')}"></div>
    </div>
  `, [
    { label: 'Batal', secondary: true, onclick: closeModal },
    { label: 'Simpan', onclick: async () => {
      try {
        await API.updateUser({ id, nama: val('eu_nama'), email: val('eu_email'), role: val('eu_role'), jabatan: val('eu_jabatan') });
        toast('Pengguna diperbarui', 'success'); closeModal(); loadUsersTable();
      } catch (err) { toast(err.message, 'error'); }
    }}
  ]);
}

async function resetUserPassword(id) {
  if (!confirm('Reset password pengguna ini?')) return;
  try {
    const res = await API.resetPassword(id);
    alert('Password baru: ' + res.temporaryPassword + '\n\nCatat dan berikan ke pengguna.');
  } catch (err) { toast(err.message, 'error'); }
}

async function toggleUserStatus(id, current) {
  try {
    const action = current === 'AKTIF' ? 'deactivate_user' : 'activate_user';
    await API.setUserStatus(id, action);
    toast('Status diperbarui', 'success'); loadUsersTable();
  } catch (err) { toast(err.message, 'error'); }
}

function openCreatePeriod() {
  const year = new Date().getFullYear();
  openModal('Tambah Periode', `
    <div class="form-grid">
      <div class="form-field"><label>Tahun</label><input id="cp_tahun" type="number" value="${year}"></div>
      <div class="form-field"><label>Nama</label><input id="cp_nama" value="DP3 ${year}"></div>
      <div class="form-field"><label>Tanggal Mulai</label><input id="cp_mulai" type="date" value="${year}-01-01"></div>
      <div class="form-field"><label>Tanggal Selesai</label><input id="cp_selesai" type="date" value="${year}-12-31"></div>
    </div>
  `, [
    { label: 'Batal', secondary: true, onclick: closeModal },
    { label: 'Simpan', onclick: async () => {
      try {
        await API.createPeriod({
          tahun: Number(val('cp_tahun')), nama: val('cp_nama'),
          tanggal_mulai: val('cp_mulai'), tanggal_selesai: val('cp_selesai'),
          batas_pengisian: val('cp_selesai'), batas_pengesahan: val('cp_selesai')
        });
        toast('Periode dibuat', 'success'); closeModal(); loadPeriodsTable();
      } catch (err) { toast(err.message, 'error'); }
    }}
  ]);
}

async function activatePeriod(id) {
  try { await API.setActivePeriod(id); toast('Periode diaktifkan', 'success'); loadPeriodsTable(); }
  catch (err) { toast(err.message, 'error'); }
}

async function openCreateDP3() {
  const emps = await API.listEmployees({});
  const periods = await API.listPeriods();
  const activeP = (periods.periods || []).find(p => p.aktif);
  openModal('Buat DP3 Baru', `
    <div class="form-grid">
      <div class="form-field full"><label>Pegawai yang Dinilai</label>
        <select id="cd_emp">${(emps.employees || []).map(e =>
          `<option value="${e.id}">${escapeHtml(e.nama)} (${escapeHtml(e.jabatan)})</option>`).join('')}
        </select></div>
      <div class="form-field full"><label>Periode</label>
        <select id="cd_period">${(periods.periods || []).map(p =>
          `<option value="${p.id}" ${activeP && p.id === activeP.id ? 'selected' : ''}>${escapeHtml(p.nama)}</option>`).join('')}
        </select></div>
      ${[1,2,3,4,5,6,7,8].map(i => {
        const labels = ['Kesetiaan','Kinerja','Tanggung Jawab','Disiplin','Prakarsa','Kerjasama','Kejujuran','Kepemimpinan'];
        return `<div class="form-field"><label>${i}. ${labels[i-1]}</label>
          <input id="cd_n${i}" type="number" min="0" max="100" value="85" onchange="calcPreview()"></div>`;
      }).join('')}
      <div class="form-field full">
        <label>Rata-rata (otomatis)</label>
        <div id="cd_preview" style="font-size:20px;font-weight:700;color:var(--accent)">-</div>
      </div>
      <div class="form-field full"><label>Catatan Kelebihan</label><textarea id="cd_kelebihan" rows="2"></textarea></div>
      <div class="form-field full"><label>Hal Perlu Ditingkatkan</label><textarea id="cd_perbaikan" rows="2"></textarea></div>
      <div class="form-field full"><label>Rekomendasi</label><textarea id="cd_rekomendasi" rows="2"></textarea></div>
    </div>
  `, [
    { label: 'Batal', secondary: true, onclick: closeModal },
    { label: 'Simpan sebagai Draft', onclick: async () => {
      try {
        const nilai = {};
        for (let i = 1; i <= 8; i++) nilai['nilai_' + i] = Number(val('cd_n' + i)) || 0;
        await API.createDP3({
          employee_id: val('cd_emp'), period_id: val('cd_period'),
          nilai,
          catatan_kelebihan: val('cd_kelebihan'),
          catatan_perbaikan: val('cd_perbaikan'),
          rekomendasi: val('cd_rekomendasi')
        });
        toast('DP3 dibuat', 'success'); closeModal(); refreshView();
      } catch (err) { toast(err.message, 'error'); }
    }}
  ]);
  setTimeout(calcPreview, 50);
}

function calcPreview() {
  let sum = 0;
  for (let i = 1; i <= 8; i++) sum += Number(val('cd_n' + i)) || 0;
  const avg = (sum / 8).toFixed(2);
  const el = document.getElementById('cd_preview');
  if (el) el.textContent = avg + ' — ' + kategoriNilai(Number(avg));
}

function saveSettings() {
  const url = document.getElementById('apiUrlInput').value.trim();
  if (url) { API.setBaseUrl(url); toast('Pengaturan disimpan. Reload...', 'success'); setTimeout(() => location.reload(), 800); }
}

/* ============= PRINT ============= */
function printDP3(d, emp, ev, period) {
  const labels = ['Kesetiaan','Kinerja','Tanggung Jawab','Disiplin','Prakarsa','Kerjasama','Kejujuran','Kepemimpinan'];
  const total = labels.reduce((sum, _, i) => sum + Number(d['nilai_' + (i+1)] || 0), 0);
  const rows = labels.map((label, i) => {
    const v = Number(d['nilai_' + (i+1)] || 0);
    return `<tr><td style="text-align:center">${i+1}.</td><td>${label}</td>
      <td style="text-align:center">${v}</td><td>${angkaKeKata(v)}</td>
      <td>(${kategoriNilai(v)})</td></tr>`;
  }).join('');

  const html = `<!DOCTYPE html><html><head><meta charset="utf-8"><title>DP3 ${d.nomor_dokumen}</title>
  <style>
    @page { size: A4; margin: 2cm 2cm 2cm 2.5cm; }
    body { font-family: 'Times New Roman', serif; font-size: 11pt; color: #000; }
    .print-header-bar { background: #1a4d80; color: #fff; padding: 6px 10px; text-align: center; font-weight: bold; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    table { width: 100%; border-collapse: collapse; margin-top: 6px; }
    td { padding: 4px 6px; vertical-align: top; }
    .print-section-title { background: #dbe9f5; font-weight: bold; -webkit-print-color-adjust: exact; print-color-adjust: exact; }
    .num { width: 4%; }
    .label { width: 30%; }
    .val-col { width: 18%; text-align: center; }
    .signature-row td { text-align: center; padding-top: 40px; }
    .small { font-size: 9pt; }
  </style></head><body>
  <div class="print-header-bar">JANGKA WAKTU PENILAIAN 1 JANUARI ${period.tahun} S.D. 31 DESEMBER ${period.tahun}</div>
  <table>
    <tr><td class="num">1.</td><td colspan="3" class="print-section-title">YANG DINILAI</td></tr>
    <tr><td></td><td class="label">a. Nama</td><td colspan="2">: ${escapeHtml(emp.nama || '')}</td></tr>
    <tr><td></td><td class="label">b. NIK/NIDN/SERDOS</td><td colspan="2">: ${escapeHtml(emp.nik || '')}${emp.nidn ? ' / ' + emp.nidn : ''}${emp.serdos ? ' / ' + emp.serdos : ''}</td></tr>
    <tr><td></td><td class="label">c. Pangkat, Golongan ruang, TMT</td><td colspan="2">: ${escapeHtml(emp.pangkat || '')} / ${escapeHtml(emp.golongan || '')} / ${escapeHtml(emp.tmt || '')}</td></tr>
    <tr><td></td><td class="label">d. Jabatan</td><td colspan="2">: ${escapeHtml(emp.jabatan || '')}</td></tr>
    <tr><td></td><td class="label">e. Alamat</td><td colspan="2">: ${escapeHtml(emp.alamat || '')}</td></tr>

    <tr><td class="num">2.</td><td colspan="3" class="print-section-title">PEJABAT PENILAI</td></tr>
    <tr><td></td><td class="label">a. Nama</td><td colspan="2">: ${escapeHtml(ev.nama || '')}</td></tr>
    <tr><td></td><td class="label">b. NIK/NIDN/SERDOS</td><td colspan="2">: ${escapeHtml(ev.nik || '')}</td></tr>
    <tr><td></td><td class="label">c. Pangkat, Golongan ruang, TMT</td><td colspan="2">: -</td></tr>
    <tr><td></td><td class="label">d. Jabatan</td><td colspan="2">: ${escapeHtml(ev.jabatan || '')}</td></tr>
    <tr><td></td><td class="label">e. Unit Organisasi</td><td colspan="2">: FIKOM UPDM (B)</td></tr>

    <tr><td class="num">3.</td><td colspan="3" class="print-section-title">UNSUR YANG DINILAI</td></tr>
    <tr style="background:#f0f0f0"><td></td><td>Unsur</td>
      <td class="val-col">Angka</td><td>Sebutan / Keterangan</td></tr>
    ${rows}
    <tr style="font-weight:bold;background:#f7f7f7"><td></td><td style="text-align:right">Jumlah</td>
      <td style="text-align:center">${total}</td><td>${angkaKeKata(total)}</td></tr>
    <tr style="font-weight:bold;background:#f7f7f7"><td></td><td style="text-align:right">Nilai Rata-rata</td>
      <td style="text-align:center">${d.rata_rata}</td><td>(${d.kategori})</td></tr>

    <tr><td class="num">4.</td><td colspan="3" class="print-section-title">CATATAN DAN REKOMENDASI ATASAN</td></tr>
    <tr><td></td><td colspan="3">A. Kelebihan/Pencapaian: ${escapeHtml(d.catatan_kelebihan || '-')}</td></tr>
    <tr><td></td><td colspan="3">B. Hal yang Perlu Ditingkatkan: ${escapeHtml(d.catatan_perbaikan || '-')}</td></tr>
    <tr><td></td><td colspan="3">C. Rekomendasi Atasan: ${escapeHtml(d.rekomendasi || '-')}</td></tr>

    <tr><td class="num">5.</td><td colspan="3" class="print-section-title">KESIMPULAN HASIL PENILAIAN</td></tr>
    <tr><td></td><td colspan="3">Nilai Akhir: <b>${d.rata_rata}</b> &nbsp;&nbsp; Kategori: <b>${d.kategori}</b></td></tr>
  </table>

  <table style="margin-top:20px">
    <tr class="signature-row">
      <td width="50%">Yang Dinilai<br>${escapeHtml(emp.jabatan || '')}<br><br><br><br>
        <b><u>${escapeHtml(emp.nama || '')}</u></b><br>
        <span class="small">${escapeHtml(emp.nik || '')}</span><br>
        Tanggal: ${d.ttd_karyawan_at ? d.ttd_karyawan_at.split('T')[0] : '-'}
      </td>
      <td width="50%">Pejabat Penilai<br>${escapeHtml(ev.jabatan || '')}<br><br><br><br>
        <b><u>${escapeHtml(ev.nama || '')}</u></b><br>
        <span class="small">${escapeHtml(ev.nik || '')}</span><br>
        Tanggal: ${d.ttd_dekan_at ? d.ttd_dekan_at.split('T')[0] : '-'}
      </td>
    </tr>
  </table>
  <p style="text-align:center;font-size:9pt;color:#666;margin-top:30px">
    Dokumen dihasilkan Sistem Informasi DP3 — Yayasan Universitas Prof. Dr. Moestopo (Beragama) · ${d.nomor_dokumen || ''}
  </p>
  </body></html>`;

  const w = window.open('', '_blank');
  w.document.write(html);
  w.document.close();
  setTimeout(() => w.print(), 300);
}

/* ============= MODAL HELPERS ============= */
function openModal(title, bodyHtml, buttons) {
  document.getElementById('modalTitle').textContent = title;
  document.getElementById('modalBody').innerHTML = bodyHtml;
  const footer = document.getElementById('modalFooter');
  footer.innerHTML = '';
  (buttons || []).forEach(b => {
    const btn = document.createElement('button');
    btn.className = 'btn' + (b.secondary ? ' secondary' : '');
    btn.textContent = b.label;
    btn.addEventListener('click', b.onclick);
    footer.appendChild(btn);
  });
  document.getElementById('modalBackdrop').classList.add('open');
}

function closeModal() { document.getElementById('modalBackdrop').classList.remove('open'); }

/* ============= TOAST ============= */
function toast(msg, type = 'info') {
  const c = document.getElementById('toastContainer');
  const t = document.createElement('div');
  t.className = 'toast ' + type;
  t.textContent = msg;
  c.appendChild(t);
  setTimeout(() => t.remove(), 4000);
}

/* ============= HELPERS ============= */
function card(label, value, color) {
  return `<div class="stat-card"><div class="label">${label}</div>
    <div class="value ${color || ''}">${value}</div></div>`;
}
function statusBadge(s) {
  const map = {
    DRAFT: 'gray', WAITING_EMPLOYEE: 'warning', WAITING_SUPERVISOR: 'warning',
    WAITING_DEAN: 'warning', COMPLETED: 'success', REJECTED: 'danger'
  };
  return `<span class="badge ${map[s] || 'gray'}">${statusLabel(s)}</span>`;
}
function statusLabel(s) {
  return ({
    DRAFT: 'Draft', WAITING_EMPLOYEE: 'Menunggu Karyawan',
    WAITING_SUPERVISOR: 'Menunggu Atasan', WAITING_DEAN: 'Menunggu Dekan',
    COMPLETED: 'Selesai', REJECTED: 'Dikembalikan'
  })[s] || s;
}
function formatDate(iso) {
  if (!iso) return '-';
  try {
    const d = new Date(iso);
    return d.toLocaleDateString('id-ID', { day: '2-digit', month: 'short', year: 'numeric' });
  } catch { return iso; }
}
function escapeHtml(s) {
  if (s === null || s === undefined) return '';
  return String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
}
function val(id) { return document.getElementById(id)?.value || ''; }
function debounce(fn, ms) {
  let t;
  return function(...args) { clearTimeout(t); t = setTimeout(() => fn.apply(this, args), ms); };
}
function refreshView() { navigateTo(State.currentView); }
function errorState(msg) {
  return `<div class="empty-state"><div class="icon">⚠️</div><h3>Terjadi Kesalahan</h3><p>${escapeHtml(msg)}</p></div>`;
}
function kategoriNilai(v) {
  if (v >= 91) return 'Sangat Baik';
  if (v >= 76) return 'Baik';
  if (v >= 61) return 'Cukup';
  if (v >= 51) return 'Kurang';
  return 'Sangat Kurang';
}
function angkaKeKata(n) {
  n = parseInt(n);
  if (isNaN(n)) return '';
  if (n === 0) return 'Nol';
  const satuan = ['', 'Satu', 'Dua', 'Tiga', 'Empat', 'Lima', 'Enam', 'Tujuh', 'Delapan', 'Sembilan', 'Sepuluh', 'Sebelas'];
  if (n < 12) return satuan[n];
  if (n < 20) return satuan[n - 10] + ' Belas';
  if (n < 100) return satuan[Math.floor(n / 10)] + ' Puluh' + (n % 10 ? ' ' + satuan[n % 10] : '');
  if (n < 200) return 'Seratus' + (n % 100 ? ' ' + angkaKeKata(n % 100) : '');
  if (n < 1000) return satuan[Math.floor(n / 100)] + ' Ratus' + (n % 100 ? ' ' + angkaKeKata(n % 100) : '');
  if (n < 2000) return 'Seribu' + (n % 1000 ? ' ' + angkaKeKata(n % 1000) : '');
  return satuan[Math.floor(n / 1000)] + ' Ribu' + (n % 1000 ? ' ' + angkaKeKata(n % 1000) : '');
}


/* ============= REAL-TIME POLLING — FIXED ============= */

let notificationPollingBusy = false;
let visibilityHandlerRegistered = false;

function startPolling() {

  if (State.pollingTimer) {
    clearInterval(State.pollingTimer);
    State.pollingTimer = null;
  }

  State.pollingTimer = setInterval(async () => {

    if (document.hidden || notificationPollingBusy) return;

    notificationPollingBusy = true;

    try {
      const res = await API.listNotifications();

      State.notifications = res.notifications || [];

      const unread = State.notifications.filter(
        n => !n.is_read
      ).length;

      const dot = document.getElementById('notifDot');

      if (dot) {
        dot.style.display = unread > 0 ? 'block' : 'none';
      }

    } catch (err) {
      // Gangguan polling tidak boleh menghentikan aplikasi.
      console.warn('[DP3 POLLING]', err.message);

    } finally {
      notificationPollingBusy = false;
    }

  }, 8000);

  // Hindari pemasangan event listener berulang.
  if (!visibilityHandlerRegistered) {

    document.addEventListener('visibilitychange', () => {

      if (!document.hidden && State.user) {
        refreshView();
      }

    });

    visibilityHandlerRegistered = true;
  }
}


/* ============= TOPBAR ACTIONS ============= */
document.getElementById('collapseBtn').addEventListener('click', () => {
  if (window.innerWidth <= 900) {
    document.getElementById('sidebar').classList.toggle('open');
  } else {
    document.getElementById('appShell').classList.toggle('collapsed');
  }
});
document.getElementById('themeToggle').addEventListener('click', () => {
  const cur = document.documentElement.getAttribute('data-theme') || 'light';
  const next = cur === 'light' ? 'dark' : 'light';
  document.documentElement.setAttribute('data-theme', next);
  localStorage.setItem('dp3_theme', next);
});
document.getElementById('notifBtn').addEventListener('click', async () => {
  const res = await API.listNotifications();
  const items = res.notifications || [];
  openModal('Notifikasi', items.length === 0
    ? '<p style="text-align:center;color:var(--text-2)">Tidak ada notifikasi</p>'
    : `<div>${items.map(n => `
      <div style="padding:12px;border-bottom:1px solid var(--border)">
        <strong>${escapeHtml(n.title)}</strong>
        <div style="font-size:13px;color:var(--text-2);margin:4px 0">${escapeHtml(n.message)}</div>
        <small style="color:var(--text-2)">${formatDate(n.created_at)}</small>
      </div>`).join('')}</div>`, [
      { label: 'Tutup', secondary: true, onclick: closeModal }
    ]);
});
document.getElementById('logoutBtn').addEventListener('click', async () => {
  if (!confirm('Keluar dari sistem?')) return;
  try { await API.logout(); } catch (_) {}
  API.clearToken();
  window.location.href = 'login.html';
});
document.getElementById('modalClose').addEventListener('click', closeModal);
document.getElementById('modalBackdrop').addEventListener('click', (e) => {
  if (e.target === document.getElementById('modalBackdrop')) closeModal();
});
