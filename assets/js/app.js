(function(){
  var state = { user:null, view:'dashboard', cache:{} };
  var $ = function(s,r){ return (r||document).querySelector(s); };
  var $$ = function(s,r){ return Array.from((r||document).querySelectorAll(s)); };
  var esc = function(s){ return String(s==null?'':s).replace(/[&<>"']/g,function(c){return{'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c];}); };

  var MENU = {
    SUPER_ADMIN: [
      ['dashboard','Dashboard'],['employees','Master Pegawai'],['users','Master Pengguna'],
      ['units','Unit Kerja'],['periods','Periode Penilaian'],['dp3','Manajemen DP3'],
      ['reports','Laporan'],['audit','Audit Trail'],['system','Sistem & Maintenance'],['profile','Profil']
    ],
    ADMIN_SDM: [
      ['dashboard','Dashboard SDM'],['employees','Data Pegawai'],['periods','Periode DP3'],
      ['dp3','Buat / Input DP3'],['reports','Laporan'],['profile','Profil']
    ],
    KARYAWAN: [
      ['dashboard','Dashboard Saya'],['dp3','Penilaian Saya'],['reports','Riwayat'],['profile','Profil']
    ],
    ATASAN: [
      ['dashboard','Dashboard Penilai'],['dp3','Daftar Pegawai'],['reports','Riwayat'],['profile','Profil']
    ],
    MENGETAHUI: [
      ['dashboard','Dashboard Pengesahan'],['dp3','Menunggu Pengesahan'],['reports','Laporan Unit'],['profile','Profil']
    ],
    DEKAN: [
      ['dashboard','Dashboard Unit'],['dp3','Daftar DP3 Unit'],['reports','Laporan Unit'],['profile','Profil']
    ]
  };

  function render() {
    var u = state.user;
    if (!u) { $('#login-view').style.display=''; $('#dash-view').style.display='none'; return; }
    $('#login-view').style.display='none'; $('#dash-view').style.display='';
    $('#user-info').innerHTML = '<b>'+esc(u.full_name)+'</b><br/><small>'+esc(u.role_label)+'</small>';
    var menu = MENU[u.role] || [];
    $('#menu').innerHTML = menu.map(function(m){
      return '<a href="#" data-view="'+m[0]+'" class="'+(state.view===m[0]?'active':'')+'">'+m[1]+'</a>';
    }).join('');
    $$('#menu a').forEach(function(a){ a.onclick = function(e){ e.preventDefault(); state.view = a.dataset.view; render(); }; });
    $('#page-title').textContent = (menu.find(function(m){return m[0]===state.view})||['','Dashboard'])[1];
    renderView();
  }

  async function renderView() {
    var v = state.view; var c = $('#content');
    c.innerHTML = '<div class="card">Memuat…</div>';
    try {
      if (v === 'dashboard') return renderDashboard();
      if (v === 'employees') return renderEmployees();
      if (v === 'users') return renderUsers();
      if (v === 'units') return renderUnits();
      if (v === 'periods') return renderPeriods();
      if (v === 'dp3') return renderDp3List();
      if (v === 'reports') return renderReports();
      if (v === 'audit') return renderAudit();
      if (v === 'system') return renderSystem();
      if (v === 'profile') return renderProfile();
    } catch(e) { c.innerHTML = '<div class="card" style="color:#c0392b">'+esc(e.message)+'</div>'; }
  }

  /* ============ DASHBOARD ============ */
  async function renderDashboard() {
    var stats = await API.call('reports.stats', { year: new Date().getFullYear() });
    var c = $('#content');
    c.innerHTML = '<div class="grid stats">' +
      statCard(stats.total,'Total DP3') + statCard(stats.done,'Selesai') +
      statCard(stats.wait_karyawan,'Menunggu Karyawan') + statCard(stats.wait_atasan,'Menunggu Atasan') +
      statCard(stats.wait_dekan,'Menunggu Dekan') + statCard(stats.rejected,'Dikembalikan') +
      statCard(stats.avg,'Rata-rata Nilai') + '</div>' +
      '<div class="card" style="margin-top:16px"><h2>Distribusi Kategori</h2>' +
      Object.keys(stats.distrib||{}).map(function(k){ return '<div>'+esc(k)+': <b>'+stats.distrib[k]+'</b></div>'; }).join('') +
      '</div>';
  }
  function statCard(v,l){ return '<div class="stat"><div class="v">'+esc(v||0)+'</div><div class="l">'+esc(l)+'</div></div>'; }

  /* ============ EMPLOYEES ============ */
  async function renderEmployees() {
    var emps = await API.call('employees.list', {});
    var units = await API.call('units.list', {}).catch(()=>({data:[]}));
    var unitList = Array.isArray(units) ? units : [];
    var c = $('#content');
    c.innerHTML = '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px">' +
      '<h2 style="margin:0">Master Pegawai</h2>' +
      '<button class="btn" id="btn-add-emp">+ Tambah Pegawai</button></div>' +
      '<div style="overflow:auto"><table><thead><tr><th>NIK</th><th>Nama</th><th>Jabatan</th><th>Unit</th><th>Status</th><th>Aksi</th></tr></thead><tbody>' +
      emps.map(function(e){ return '<tr><td>'+esc(e.nik)+'</td><td>'+esc(e.name)+'</td><td>'+esc(e.position)+'</td><td>'+esc(e.unit_id)+'</td>' +
        '<td>'+(String(e.active).toUpperCase()==='TRUE'?'Aktif':'Nonaktif')+'</td>' +
        '<td class="row"><button class="btn-ghost" data-edit="'+e.employee_id+'">Edit</button>' +
        '<button class="btn-ghost" data-del="'+e.employee_id+'">Hapus</button></td></tr>'; }).join('') +
      '</tbody></table></div></div>';

    $('#btn-add-emp').onclick = () => openEmployeeModal(null, unitList);
    $$('[data-edit]').forEach(function(b){ b.onclick = function(){
      var emp = emps.find(function(x){return x.employee_id===b.dataset.edit});
      openEmployeeModal(emp, unitList);
    }; });
    $$('[data-del]').forEach(function(b){ b.onclick = async function(){
      if (!confirm('Hapus pegawai ini?')) return;
      await API.call('employees.delete', { employee_id: b.dataset.del });
      renderView();
    }; });
  }

  function openEmployeeModal(emp, units) {
    emp = emp || {};
    var body = '<div class="card" style="box-shadow:none;padding:0">' +
      '<div class="grid" style="grid-template-columns:1fr 1fr">' +
      field('NIK','f_nik',emp.nik) + field('Nama','f_name',emp.name) +
      field('Jabatan','f_position',emp.position) + field('Rank/Gol','f_rank',emp.rank) +
      field('TMT','f_tmt',emp.tmt) + field('No HP','f_phone',emp.phone) +
      field('Email','f_email',emp.email) +
      '<div><label>Unit</label><select id="f_unit"><option value="">--</option>'+units.map(function(u){return '<option value="'+u.unit_id+'" '+(emp.unit_id===u.unit_id?'selected':'')+'>'+esc(u.name)+'</option>';}).join('')+'</select></div>' +
      '<div><label>Pejabat Struktural (untuk Kepemimpinan)</label><select id="f_leader"><option value="FALSE">Tidak</option><option value="TRUE" '+(String(emp.is_leader).toUpperCase()==='TRUE'?'selected':'')+'>Ya</option></select></div>' +
      '</div>' +
      '<div><label>Alamat</label><textarea id="f_address">'+esc(emp.address||'')+'</textarea></div>' +
      '</div>';
    openModal(emp.employee_id ? 'Edit Pegawai' : 'Tambah Pegawai', body, async function(){
      var data = {
        nik: $('#f_nik').value, name: $('#f_name').value, position: $('#f_position').value,
        rank: $('#f_rank').value, tmt: $('#f_tmt').value, phone: $('#f_phone').value,
        email: $('#f_email').value, unit_id: $('#f_unit').value,
        is_leader: $('#f_leader').value === 'TRUE', address: $('#f_address').value
      };
      if (emp.employee_id) { data.employee_id = emp.employee_id; await API.call('employees.update', data); }
      else { data.create_account = true; await API.call('employees.create', data); }
      closeModal(); renderView();
    });
  }

  function field(label,id,val){
    return '<div><label>'+label+'</label><input id="'+id+'" value="'+esc(val||'')+'"/></div>';
  }

  /* ============ USERS (Super Admin) ============ */
  async function renderUsers() {
    var users = await API.call('users.list', {});
    var c = $('#content');
    c.innerHTML = '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px">' +
      '<h2 style="margin:0">Master Pengguna</h2><button class="btn" id="btn-add-user">+ Tambah Pengguna</button></div>' +
      '<table><thead><tr><th>NIK</th><th>Nama</th><th>Role</th><th>Aktif</th><th>Aksi</th></tr></thead><tbody>' +
      users.map(function(u){return '<tr><td>'+esc(u.nik)+'</td><td>'+esc(u.full_name)+'</td><td>'+esc(u.role)+'</td>' +
        '<td>'+(String(u.active).toUpperCase()==='TRUE'?'Ya':'Tidak')+'</td>' +
        '<td class="row"><button class="btn-ghost" data-reset="'+u.user_id+'">Reset Pwd</button>' +
        '<button class="btn-ghost" data-del="'+u.user_id+'">Hapus</button></td></tr>';}).join('') +
      '</tbody></table></div>';
    $('#btn-add-user').onclick = () => openUserModal();
    $$('[data-reset]').forEach(function(b){ b.onclick = async function(){
      var np = prompt('Password baru (min 6 karakter):','12345678'); if (!np) return;
      await API.call('users.resetPassword', { user_id: b.dataset.reset, newPassword: np });
      alert('Password diperbarui'); };
    });
    $$('[data-del]').forEach(function(b){ b.onclick = async function(){
      if (!confirm('Hapus pengguna?')) return;
      await API.call('users.delete', { user_id: b.dataset.del }); renderView(); }; });
  }
  function openUserModal(){
    var roles = Object.keys(ROLE_LABEL);
    var body = '<div class="grid" style="grid-template-columns:1fr 1fr">' +
      field('NIK','u_nik') + field('Nama','u_name') +
      field('Email','u_email') + '<div><label>Role</label><select id="u_role">' +
      roles.map(function(r){return '<option value="'+r+'">'+r+' - '+ROLE_LABEL[r]+'</option>';}).join('') +
      '</select></div>' + field('Password Awal','u_pwd') + '</div>';
    openModal('Tambah Pengguna', body, async function(){
      await API.call('users.create', {
        nik: $('#u_nik').value, full_name: $('#u_name').value, email: $('#u_email').value,
        role: $('#u_role').value, password: $('#u_pwd').value || '12345678'
      });
      closeModal(); renderView();
    });
  }

  /* ============ UNITS / PERIODS ============ */
  async function renderUnits() {
    var units = await API.call('units.list', {});
    var c = $('#content');
    c.innerHTML = '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px">' +
      '<h2 style="margin:0">Unit Kerja</h2><button class="btn" id="btn-add-unit">+ Tambah Unit</button></div>' +
      '<table><thead><tr><th>Kode</th><th>Nama</th><th>Level</th><th>Aktif</th></tr></thead><tbody>' +
      units.map(function(u){return '<tr><td>'+esc(u.code)+'</td><td>'+esc(u.name)+'</td><td>'+esc(u.level)+'</td><td>'+esc(u.active)+'</td></tr>';}).join('') +
      '</tbody></table></div>';
    $('#btn-add-unit').onclick = function(){
      var body = field('Kode','un_code') + field('Nama','un_name') +
        '<div><label>Level</label><select id="un_level"><option value="fakultas">Fakultas</option><option value="unit">Unit</option><option value="bagian">Bagian</option></select></div>';
      openModal('Tambah Unit', body, async function(){
        await API.call('units.create', { code:$('#un_code').value, name:$('#un_name').value, level:$('#un_level').value });
        closeModal(); renderView();
      });
    };
  }

  async function renderPeriods() {
    var periods = await API.call('periods.list', {});
    var c = $('#content');
    c.innerHTML = '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px">' +
      '<h2 style="margin:0">Periode Penilaian</h2><button class="btn" id="btn-add-period">+ Buat Periode</button></div>' +
      '<table><thead><tr><th>Tahun</th><th>Nama</th><th>Mulai</th><th>Selesai</th><th>Status</th></tr></thead><tbody>' +
      periods.map(function(p){return '<tr><td>'+esc(p.year)+'</td><td>'+esc(p.name)+'</td><td>'+esc(p.start_date)+'</td><td>'+esc(p.end_date)+'</td><td>'+esc(p.status)+'</td></tr>';}).join('') +
      '</tbody></table></div>';
    $('#btn-add-period').onclick = function(){
      var body = field('Tahun','p_year', new Date().getFullYear()) + field('Nama','p_name', 'DP3 '+new Date().getFullYear()) +
        field('Mulai (YYYY-MM-DD)','p_start','2026-01-01') + field('Selesai (YYYY-MM-DD)','p_end','2026-12-31');
      openModal('Buat Periode', body, async function(){
        await API.call('periods.create', { year:$('#p_year').value, name:$('#p_name').value, start_date:$('#p_start').value, end_date:$('#p_end').value });
        closeModal(); renderView();
      });
    };
  }

  /* ============ DP3 LIST ============ */
  async function renderDp3List() {
    var year = new Date().getFullYear();
    var rows = await API.call('dp3.list', { year: year });
    var c = $('#content');
    var canCreate = state.user.role === 'SUPER_ADMIN' || state.user.role === 'ADMIN_SDM';
    c.innerHTML = '<div class="card"><div class="row" style="justify-content:space-between;margin-bottom:12px">' +
      '<h2 style="margin:0">Manajemen DP3 '+year+'</h2>' +
      (canCreate ? '<button class="btn" id="btn-add-dp3">+ Buat DP3</button>' : '') +
      '</div><div style="overflow:auto"><table><thead><tr><th>Nama</th><th>Jabatan</th><th>Unit</th><th>Status</th><th>Rata-rata</th><th>Kategori</th><th>Aksi</th></tr></thead><tbody>' +
      rows.map(function(r){
        var badge = r.status==='SELESAI'?'done':(r.status==='DIKEMBALIKAN'?'reject':(r.status==='DRAFT'?'draft':'wait'));
        return '<tr><td>'+esc(r.employee_name)+'</td><td>'+esc(r.employee_position)+'</td><td>'+esc(r.employee_unit)+'</td>' +
          '<td><span class="badge '+badge+'">'+esc(r.status)+'</span></td>' +
          '<td>'+esc(r.average_score||'-')+'</td><td>'+esc(r.category||'-')+'</td>' +
          '<td class="row"><button class="btn-ghost" data-view-id="'+r.dp3_id+'">Buka</button>' +
          '<button class="btn-ghost" data-print-id="'+r.dp3_id+'">PDF</button></td></tr>';
      }).join('') + '</tbody></table></div></div>';

    if ($('#btn-add-dp3')) $('#btn-add-dp3').onclick = () => openCreateDp3Modal(year);
    $$('[data-view-id]').forEach(function(b){ b.onclick = () => openDp3Detail(b.dataset.viewId, year); });
    $$('[data-print-id]').forEach(function(b){ b.onclick = () => openPrint(b.dataset.printId, year); });
  }

  async function openCreateDp3Modal(year) {
    var emps = await API.call('employees.list', {});
    var periods = await API.call('periods.list', {});
    var users = await API.call('users.list', {}).catch(()=>[]);
    var body = '<div class="grid" style="grid-template-columns:1fr 1fr">' +
      '<div><label>Pegawai</label><select id="c_emp">' + emps.map(function(e){return '<option value="'+e.employee_id+'">'+esc(e.name)+' ('+esc(e.nik)+')</option>';}).join('') + '</select></div>' +
      '<div><label>Periode</label><select id="c_period">' + periods.map(function(p){return '<option value="'+p.period_id+'">'+esc(p.name)+'</option>';}).join('') + '</select></div>' +
      '<div><label>Atasan Penilai</label><select id="c_atasan"><option value="">-- pilih --</option>' +
        (Array.isArray(users)?users:[]).map(function(u){return '<option value="'+u.user_id+'">'+esc(u.full_name)+' ('+esc(u.role)+')</option>';}).join('') + '</select></div>' +
      '<div><label>Dekan/Kepala Unit</label><select id="c_dekan"><option value="">-- pilih --</option>' +
        (Array.isArray(users)?users:[]).map(function(u){return '<option value="'+u.user_id+'">'+esc(u.full_name)+' ('+esc(u.role)+')</option>';}).join('') + '</select></div>' +
      '</div>';
    openModal('Buat DP3 Baru', body, async function(){
      await API.call('dp3.create', {
        employee_id: $('#c_emp').value, period_id: $('#c_period').value,
        assessor_user_id: $('#c_atasan').value, dekan_user_id: $('#c_dekan').value
      });
      closeModal(); renderView();
    });
  }

  async function openDp3Detail(dp3Id, year) {
    var d = await API.call('dp3.get', { dp3_id: dp3Id, year: year });
    var dp3 = d.dp3, scores = d.scores;
    var editable = (dp3.status === 'DRAFT' || dp3.status === 'DIKEMBALIKAN') &&
                   (state.user.role === 'SUPER_ADMIN' || state.user.role === 'ADMIN_SDM');
    var body = '<div class="card" style="box-shadow:none;padding:0"><h3>'+esc(dp3.employee_name)+'</h3>' +
      '<p style="color:#6a7382">'+esc(dp3.employee_position)+' • '+esc(dp3.employee_unit)+' • Status: <b>'+esc(dp3.status)+'</b></p>' +
      '<table><thead><tr><th>Unsur</th><th>Nilai</th><th>Sebutan</th><th>Keterangan</th></tr></thead><tbody>' +
      scores.map(function(s){
        var na = String(s.na_flag).toUpperCase()==='TRUE';
        if (editable) {
          return '<tr><td>'+esc(s.unsur)+'</td>' +
            '<td><input type="number" min="0" max="100" data-score="'+esc(s.unsur)+'" value="'+(na?'':esc(s.score))+'" '+(na?'disabled':'')+' style="width:80px"/>' +
            '<label style="font-size:12px;margin-left:8px"><input type="checkbox" data-na="'+esc(s.unsur)+'" '+(na?'checked':'')+'/> N/A</label></td>' +
            '<td>'+esc(s.sebutan)+'</td><td>'+esc(s.keterangan)+'</td></tr>';
        }
        return '<tr><td>'+esc(s.unsur)+'</td><td>'+(na?'N/A':esc(s.score))+'</td><td>'+esc(s.sebutan)+'</td><td>'+esc(s.keterangan)+'</td></tr>';
      }).join('') +
      '<tr><td><b>Jumlah</b></td><td colspan="3"><b>'+esc(dp3.total_score)+'</b></td></tr>' +
      '<tr><td><b>Rata-rata</b></td><td colspan="3"><b>'+esc(dp3.average_score)+' ('+esc(dp3.category)+')</b></td></tr>' +
      '</tbody></table>' +
      (editable ? '<div style="margin-top:10px" class="row"><button class="btn" id="btn-save-dp3">Simpan Nilai</button>' +
        '<button class="btn-ghost" id="btn-submit-dp3">Kirim ke Karyawan</button></div>' : '') +
      '</div>';
    openModal('Detail DP3', body, null, { hideFooter: true });

    if (editable) {
      $('#btn-save-dp3').onclick = async function(){
        var arr = scores.map(function(s){
          var na = $('[data-na="'+s.unsur+'"]').checked;
          var val = $('[data-score="'+s.unsur+'"]').value;
          return { unsur: s.unsur, score: na ? 0 : Number(val), na_flag: na };
        });
        await API.call('dp3.update', { dp3_id: dp3.dp3_id, year: year, scores: arr });
        alert('Tersimpan'); closeModal(); renderView();
      };
      $('#btn-submit-dp3').onclick = async function(){
        if (!confirm('Kirim DP3 ke karyawan untuk ditandatangani?')) return;
        await API.call('dp3.submit', { dp3_id: dp3.dp3_id, year: year });
        closeModal(); renderView();
      };
    }

    // tanda tangan (jika user adalah pemilik tahap)
    var step = workflowStep(state.user.role);
    var canSign = (step === 2 && dp3.status === 'MENUNGGU_KARYAWAN') ||
                  (step === 3 && dp3.status === 'MENUNGGU_ATASAN') ||
                  (step === 4 && dp3.status === 'MENUNGGU_DEKAN');
    if (canSign) {
      var signBody = '<p>Dengan menandatangani, Anda menyatakan telah membaca dan memahami isi penilaian.</p>' +
        '<canvas id="sig-canvas" class="sig-pad"></canvas>' +
        '<div class="row" style="margin-top:8px"><button class="btn-ghost" id="sig-clear">Hapus</button></div>' +
        '<div style="margin-top:10px"><input placeholder="Catatan (opsional)" id="sig-note"/></div>';
      openModal('Tanda Tangan Digital', signBody, async function(){
        var data = $('#sig-canvas').toDataURL('image/png');
        await API.call('workflow.sign', { dp3_id: dp3.dp3_id, year: year, signature_data: data, method:'pad', comment: $('#sig-note').value });
        closeModal(); renderView();
      }, { afterOpen: function(){
        initSigPad('#sig-canvas');
        $('#sig-clear').onclick = function(){ clearSigPad('#sig-canvas'); };
      }});
    } else if (state.user.role === 'ATASAN' || state.user.role === 'DEKAN' || state.user.role === 'MENGETAHUI') {
      // tombol reject
      var btns = document.querySelectorAll('.modal-head');
      if (btns.length) {
        var rejectBtn = document.createElement('button');
        rejectBtn.className = 'btn-ghost'; rejectBtn.textContent = 'Kembalikan';
        rejectBtn.onclick = async function(){
          var c = prompt('Alasan pengembalian:'); if (!c) return;
          await API.call('workflow.reject', { dp3_id: dp3.dp3_id, year: year, comment: c });
          closeModal(); renderView();
        };
        btns[0].querySelector('div').prepend(rejectBtn);
      }
    }
  }

  /* ============ PRINT / PDF ============ */
  async function openPrint(dp3Id, year) {
    var res = await API.call('pdf.render', { dp3_id: dp3Id, year: year });
    var iframe = $('#print-frame');
    iframe.srcdoc = res.html;
    $('#print-modal').style.display = 'flex';
    $('#btn-print').onclick = function(){ iframe.contentWindow.focus(); iframe.contentWindow.print(); };
    $('#btn-close-print').onclick = function(){ $('#print-modal').style.display='none'; };
  }

  /* ============ REPORTS / AUDIT / SYSTEM / PROFILE ============ */
  async function renderReports() {
    var stats = await API.call('reports.stats', { year: new Date().getFullYear() });
    var recap = await API.call('reports.recapUnit', { year: new Date().getFullYear() });
    $('#content').innerHTML = '<div class="grid stats">' +
      statCard(stats.total,'Total') + statCard(stats.done,'Selesai') + statCard(stats.avg,'Rata-rata') +
      '</div><div class="card" style="margin-top:14px"><h2>Rekapitulasi per Unit</h2>' +
      Object.keys(recap).map(function(k){return '<div>'+esc(k)+': <b>'+recap[k]+'</b></div>';}).join('') + '</div>';
  }
  async function renderAudit() {
    var logs = await API.call('audit.list', { limit: 300 });
    $('#content').innerHTML = '<div class="card"><h2>Audit Trail</h2><table><thead><tr><th>Waktu</th><th>User</th><th>Aksi</th><th>Entitas</th><th>Detail</th></tr></thead><tbody>' +
      logs.map(function(l){return '<tr><td>'+esc(l.timestamp)+'</td><td>'+esc(l.user_id)+'</td><td>'+esc(l.action)+'</td><td>'+esc(l.entity)+'</td><td>'+esc(l.details)+'</td></tr>';}).join('') +
      '</tbody></table></div>';
  }
  async function renderSystem() {
    var health = await API.call('system.health', {});
    var folders = await API.call('system.yearFolders', {});
    $('#content').innerHTML = '<div class="card"><h2>System Health</h2>' +
      '<pre style="background:#0f1d33;color:#d4e2f4;padding:12px;border-radius:8px;overflow:auto">'+esc(JSON.stringify(health,null,2))+'</pre></div>' +
      '<div class="card"><h2>Folder Tahunan</h2><table><thead><tr><th>Nama</th><th>URL</th></tr></thead><tbody>' +
      (Array.isArray(folders)?folders:[]).map(function(f){return '<tr><td>'+esc(f.name)+'</td><td><a target="_blank" href="'+esc(f.url)+'">Buka</a></td></tr>';}).join('') +
      '</tbody></table></div>' +
      '<div class="card"><h2>Maintenance & Backup</h2><div class="row">' +
      '<button class="btn-ghost" id="btn-maint-on">Aktifkan Maintenance</button>' +
      '<button class="btn-ghost" id="btn-maint-off">Matikan Maintenance</button>' +
      '<button class="btn-ghost" id="btn-backup">Backup Sekarang</button>' +
      '<button class="btn-ghost" id="btn-clean">Bersihkan Log Lama</button>' +
      '</div></div>';
    $('#btn-maint-on').onclick = async function(){ await API.call('system.maintenance',{enable:true}); alert('Maintenance aktif'); };
    $('#btn-maint-off').onclick = async function(){ await API.call('system.maintenance',{enable:false}); alert('Maintenance nonaktif'); };
    $('#btn-backup').onclick = async function(){ var r = await API.call('system.backup',{}); alert('Backup: '+r.url); };
    $('#btn-clean').onclick = async function(){ if(!confirm('Hapus log lama?')) return; await API.call('system.cleanLogs',{}); renderView(); };
  }
  async function renderProfile() {
    var me = await API.call('auth.me', {});
    $('#content').innerHTML = '<div class="card"><h2>Profil</h2>' +
      '<p><b>Nama:</b> '+esc(me.full_name)+'<br/><b>NIK:</b> '+esc(me.nik)+'<br/><b>Email:</b> '+esc(me.email)+'<br/><b>Role:</b> '+esc(me.role_label)+'</p>' +
      '<hr style="margin:14px 0"/><h3>Ganti Password</h3>' +
      '<div class="grid" style="grid-template-columns:1fr 1fr">' +
      '<div><label>Password lama</label><input type="password" id="p_old"/></div>' +
      '<div><label>Password baru</label><input type="password" id="p_new"/></div>' +
      '</div><button class="btn" style="margin-top:10px" id="btn-change-pwd">Simpan</button></div>';
    $('#btn-change-pwd').onclick = async function(){
      await API.call('auth.changePassword', { oldPassword:$('#p_old').value, newPassword:$('#p_new').value });
      alert('Password berhasil diubah'); $('#p_old').value=''; $('#p_new').value='';
    };
  }

  /* ============ MODAL & UTIL ============ */
  function openModal(title, bodyHtml, onSave, opts) {
    opts = opts || {};
    var html = '<div class="modal-overlay" id="modal-overlay"><div class="modal">' +
      '<div class="modal-head"><span>'+esc(title)+'</span><button class="btn-ghost" id="modal-x">✕</button></div>' +
      '<div class="modal-body">' + bodyHtml + '</div>';
    if (!opts.hideFooter) html += '<div class="modal-head" style="border-top:1px solid #eef1f6;border-bottom:none;justify-content:flex-end">' +
      '<button class="btn-ghost" id="modal-cancel">Batal</button>' +
      '<button class="btn" id="modal-save">Simpan</button></div>';
    html += '</div></div>';
    $('#modal-root').innerHTML = html;
    document.getElementById('modal-x').onclick = closeModal;
    if (document.getElementById('modal-cancel')) document.getElementById('modal-cancel').onclick = closeModal;
    if (document.getElementById('modal-save') && onSave) document.getElementById('modal-save').onclick = async function(){
      try { await onSave(); } catch(e){ alert(e.message); }
    };
    if (opts.afterOpen) opts.afterOpen();
  }
  function closeModal(){ $('#modal-root').innerHTML=''; }

  function workflowStep(role){ return role==='KARYAWAN'?2 : role==='ATASAN'?3 : (role==='DEKAN'||role==='MENGETAHUI')?4 : null; }
  function initSigPad(sel) {
    var cv = document.querySelector(sel); if (!cv) return;
    var ctx = cv.getContext('2d');
    cv.width = cv.offsetWidth; cv.height = 180;
    ctx.fillStyle = '#fff'; ctx.fillRect(0,0,cv.width,cv.height);
    ctx.strokeStyle = '#123a6b'; ctx.lineWidth = 2; ctx.lineCap='round';
    var drawing = false;
    function pos(e){ var r = cv.getBoundingClientRect(); var t = e.touches?e.touches[0]:e; return {x:t.clientX-r.left,y:t.clientY-r.top}; }
    cv.onpointerdown = cv.ontouchstart = function(e){ drawing=true; ctx.beginPath(); var p=pos(e); ctx.moveTo(p.x,p.y); e.preventDefault(); };
    cv.onpointermove = cv.ontouchmove = function(e){ if(!drawing)return; var p=pos(e); ctx.lineTo(p.x,p.y); ctx.stroke(); e.preventDefault(); };
    cv.onpointerup = cv.ontouchend = function(){ drawing=false; };
  }
  function clearSigPad(sel){ var cv = document.querySelector(sel); if (!cv) return; cv.getContext('2d').clearRect(0,0,cv.width,cv.height); }

  /* ============ BOOT ============ */
  $('#login-form').onsubmit = async function(e){
    e.preventDefault();
    $('#login-error').textContent = '';
    try {
      var res = await API.call('auth.login', { nik: $('#login-nik').value.trim(), password: $('#login-password').value });
      API.setToken(res.token); state.user = res.user;
      render();
    } catch(err) { $('#login-error').textContent = err.message; }
  };
  $('#btn-logout').onclick = async function(){
    try { await API.call('auth.logout', {}); } catch(e){}
    API.setToken(''); state.user = null; render();
  };
  $('#btn-menu').onclick = function(){ document.getElementById('sidebar').classList.toggle('open'); };

  (async function boot(){
    // auto-login jika token tersimpan
    try {
      var me = await API.call('auth.me', {});
      state.user = me; render();
    } catch(e) { render(); }
    // live refresh setiap N detik
    setInterval(function(){
      if (state.user && ['dashboard','dp3','reports'].indexOf(state.view) >= 0) {
        try { renderView(); } catch(e){}
      }
    }, APP_CONFIG.POLL_INTERVAL);
  })();
})();
