import React, { useEffect, useState } from 'react';
import { io } from 'socket.io-client';
import Login from './login';
import ChatbotK3 from './ChatbotK3';
import Icon from './icons';
import { API_URL } from './config';

// Tanpa argumen -> socket tersambung ke domain yang sama dengan website.
const socket = API_URL ? io(API_URL) : io();

const PAGE_META = {
  dashboard: { title: 'Dashboard Kesiapan', sub: 'Ringkasan kondisi APAR di seluruh gedung' },
  data: { title: 'Data Master APAR', sub: 'Ketersediaan unit, lokasi, dan masa berlaku' },
  riwayat: { title: 'Riwayat Inspeksi', sub: 'Log inspeksi rutin dari seluruh petugas' },
  lapor: { title: 'Lapor Inspeksi', sub: 'Kirim hasil pemeriksaan lapangan secara realtime' },
};

const NAV_ITEMS = [
  { key: 'dashboard', label: 'Dashboard', icon: 'dashboard' },
  { key: 'data', label: 'Data APAR', icon: 'table' },
  { key: 'riwayat', label: 'Riwayat Inspeksi', icon: 'history' },
  { key: 'lapor', label: 'Lapor Inspeksi', icon: 'report', restricted: true },
];

// Deep-link menu: #/dashboard, #/data, #/riwayat, #/lapor
const tabFromHash = () => {
  const h = window.location.hash.replace(/^#\/?/, '');
  return NAV_ITEMS.some((i) => i.key === h) ? h : 'dashboard';
};

/* ==================== KOMPONEN KECIL ==================== */

function Pill({ tone, children }) {
  return (
    <span className={`pill pill-${tone}`}>
      <span className="pill-dot" />
      {children}
    </span>
  );
}

function daysTone(sisa) {
  if (sisa <= 0) return 'danger';
  if (sisa <= 30) return 'warn';
  return 'ok';
}

function DaysCell({ sisa }) {
  const tone = daysTone(sisa);
  const pct = Math.max(0, Math.min(sisa, 180)) / 180 * 100;
  return (
    <div className="days-cell">
      <span className={`days-label tone-${tone} num`}>
        {sisa > 0 ? `${sisa} hari lagi` : 'Kadaluarsa'}
      </span>
      <div className="days-bar" role="img" aria-label={`Sisa masa berlaku ${sisa} hari`}>
        <div className={`days-bar-fill tone-${tone}`} style={{ width: `${pct}%` }} />
      </div>
    </div>
  );
}

function Stat({ label, value, unit, note, icon, tone }) {
  return (
    <div className="stat">
      <div className="stat-top">
        <span className="stat-label">{label}</span>
        <span className={`stat-icon tone-${tone}`}>
          <Icon name={icon} size={16} />
        </span>
      </div>
      <div className={`stat-value num${tone === 'ok' || tone === 'danger' ? ` tone-${tone}` : ''}`}>
        {value}
        {unit && <small>{unit}</small>}
      </div>
      {note && <div className="stat-note">{note}</div>}
    </div>
  );
}

/* Gauge kesiapan bergaya manometer APAR: zona merah-kuning-hijau,
   jarum bergerak sekali saat halaman dibuka. */
function ReadinessGauge({ siap, total }) {
  const [armed, setArmed] = useState(false);
  useEffect(() => {
    const id = requestAnimationFrame(() => setArmed(true));
    return () => cancelAnimationFrame(id);
  }, []);

  const value = total > 0 ? siap / total : 0;
  const angle = armed ? 240 * value - 120 : -120;

  const polar = (r, deg) => {
    const rad = (deg * Math.PI) / 180;
    return [120 + r * Math.cos(rad), 118 - r * Math.sin(rad)];
  };
  const arc = (r, a0, a1) => {
    const [x0, y0] = polar(r, a0);
    const [x1, y1] = polar(r, a1);
    const large = Math.abs(a0 - a1) > 180 ? 1 : 0;
    return `M ${x0.toFixed(2)} ${y0.toFixed(2)} A ${r} ${r} 0 ${large} 1 ${x1.toFixed(2)} ${y1.toFixed(2)}`;
  };

  const ticks = [];
  for (let i = 0; i <= 10; i++) {
    const deg = 210 - 24 * i;
    const major = i % 5 === 0;
    const [x0, y0] = polar(major ? 70 : 75, deg);
    const [x1, y1] = polar(80, deg);
    ticks.push(
      <line key={i} x1={x0} y1={y0} x2={x1} y2={y1}
        stroke="var(--faint)" strokeWidth={major ? 2 : 1} strokeLinecap="round" />
    );
    if (major) {
      const [tx, ty] = polar(58, deg);
      ticks.push(
        <text key={`t${i}`} x={tx} y={ty} textAnchor="middle" dominantBaseline="middle"
          fontSize="10" fontFamily="var(--font-mono)" fill="var(--faint)">
          {i * 10}
        </text>
      );
    }
  }

  return (
    <div className="card gauge-card">
      <div className="card-head">
        <h2 className="card-title">Kesiapan Armada APAR</h2>
        <Icon name="gauge" size={17} className="gauge-head-icon" />
      </div>
      <div className="gauge-body">
        <svg className="gauge-svg" viewBox="0 0 240 176" role="img"
          aria-label={`Kesiapan armada ${Math.round(value * 100)} persen, ${siap} dari ${total} unit siap pakai`}>
          <path d={arc(92, 210, 115.5)} stroke="var(--danger)" strokeWidth="13" fill="none" />
          <path d={arc(92, 112.5, 43.5)} stroke="var(--warn)" strokeWidth="13" fill="none" />
          <path d={arc(92, 40.5, -30)} stroke="var(--ok)" strokeWidth="13" fill="none" />
          {ticks}
          <g className="gauge-needle" style={{ transform: `rotate(${angle}deg)` }}>
            <line x1="120" y1="132" x2="120" y2="52" stroke="var(--ink)" strokeWidth="3" strokeLinecap="round" />
          </g>
          <circle cx="120" cy="118" r="7" fill="var(--ink)" />
          <circle cx="120" cy="118" r="2.5" fill="var(--surface)" />
          <text x="120" y="160" textAnchor="middle" fontSize="30" fontWeight="700"
            fontFamily="var(--font-display)" fill="var(--ink)" style={{ fontVariantNumeric: 'tabular-nums' }}>
            {total > 0 ? `${Math.round(value * 100)}%` : '—'}
          </text>
        </svg>
        <div className="gauge-caption">
          {total > 0 ? `${siap} dari ${total} unit dalam kondisi siap pakai` : 'Belum ada unit APAR terdaftar'}
        </div>
        <div className="gauge-legend">
          <span className="legend-item"><span className="legend-swatch" style={{ backgroundColor: 'var(--danger)' }} />Kritis &lt; 40%</span>
          <span className="legend-item"><span className="legend-swatch" style={{ backgroundColor: 'var(--warn)' }} />Waspada 40–69%</span>
          <span className="legend-item"><span className="legend-swatch" style={{ backgroundColor: 'var(--ok)' }} />Baik ≥ 70%</span>
        </div>
      </div>
    </div>
  );
}

function EmptyRow({ colSpan, icon, children }) {
  return (
    <tr>
      <td colSpan={colSpan}>
        <div className="table-empty">
          <Icon name={icon} size={22} />
          {children}
        </div>
      </td>
    </tr>
  );
}

/* ==================== APLIKASI ==================== */

function App() {
  const [user, setUser] = useState(() => {
    const savedUser = localStorage.getItem('user');
    return savedUser ? JSON.parse(savedUser) : null;
  });
  const [token, setToken] = useState(() => localStorage.getItem('token') || '');

  const [activeTab, setActiveTab] = useState(tabFromHash);
  const [aparList, setAparList] = useState([]);
  const [searchTerm, setSearchTerm] = useState('');
  const [filterGedung, setFilterGedung] = useState('Semua');
  const [loading, setLoading] = useState(true);

  const [logList, setLogList] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [startDate, setStartDate] = useState('');
  const [endDate, setEndDate] = useState('');
  const [filterJarum, setFilterJarum] = useState('Semua');

  const [activeAlert, setActiveAlert] = useState(null);
  const [socketOn, setSocketOn] = useState(socket.connected);
  const [submitting, setSubmitting] = useState(false);

  // State form lapor inspeksi
  const [laporUnit, setLaporUnit] = useState('APAR-KOM-02');
  const [laporJarum, setLaporJarum] = useState('Hijau');
  const [laporTekanan, setLaporTekanan] = useState(88);
  const [laporSegel, setLaporSegel] = useState('Segel Utuh / Baik');
  const [submitResult, setSubmitResult] = useState(null);

  const isAdmin = user?.role === 'Admin K3';
  const canLapor = user && ['Admin K3', 'Petugas Inspeksi'].includes(user.role);

  // State kelola Master APAR (khusus Admin K3)
  const [aparFormOpen, setAparFormOpen] = useState(false);
  const [aparFormMode, setAparFormMode] = useState('add');
  const [aparForm, setAparForm] = useState({
    id_apar: '',
    nama_gedung: '',
    lantai: 1,
    posisi_spesifik: '',
    jenis_apar: 'Dry Chemical Powder (3kg)',
    sisa_hari_kadaluarsa: 365,
    status_saat_ini: 'Siap Pakai'
  });
  const [aparFormError, setAparFormError] = useState('');
  const [aparNotice, setAparNotice] = useState(null);
  const [savingApar, setSavingApar] = useState(false);

  const handleLogout = () => {
    localStorage.removeItem('token');
    localStorage.removeItem('user');
    setUser(null);
    setToken('');
  };

  // Token kedaluwarsa / tidak valid (401) -> kembali ke halaman login.
  // Error role (403) -> lempar pesan tanpa logout.
  const handleAuthError = async (res) => {
    if (res.status === 401) {
      handleLogout();
      throw new Error('Sesi berakhir');
    }
    const data = await res.json();
    if (res.status === 403) {
      throw new Error(data.message || 'Akses ditolak untuk role Anda');
    }
    return data;
  };

  const fetchData = () => {
    if (!token) return;
    setLoading(true);
    fetch(`${API_URL}/api/apar`, {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(handleAuthError)
      .then((data) => {
        if (data.success) setAparList(data.data);
        setLoading(false);
      })
      .catch(() => setLoading(false));
  };

  const fetchLogs = () => {
    if (!token) return;
    setLoadingLogs(true);
    let url = `${API_URL}/api/logs?posisiJarum=${encodeURIComponent(filterJarum)}`;
    if (startDate) url += `&startDate=${startDate}`;
    if (endDate) url += `&endDate=${endDate}`;

    fetch(url, {
      headers: { 'Authorization': `Bearer ${token}` }
    })
      .then(handleAuthError)
      .then((data) => {
        if (data.success) setLogList(data.data);
        setLoadingLogs(false);
      })
      .catch(() => setLoadingLogs(false));
  };

  useEffect(() => {
    if (token) {
      fetchData();
      fetchLogs();
    }

    const onConnect = () => setSocketOn(true);
    const onDisconnect = () => setSocketOn(false);
    const onKritis = (data) => {
      setActiveAlert(data);
      if (token) {
        fetchData();
        fetchLogs();
      }
    };
    const onBiasa = () => {
      if (token) {
        fetchData();
        fetchLogs();
      }
    };

    socket.on('connect', onConnect);
    socket.on('disconnect', onDisconnect);
    socket.on('peringatan_apar_kritis', onKritis);
    socket.on('update_apar_biasa', onBiasa);

    return () => {
      socket.off('connect', onConnect);
      socket.off('disconnect', onDisconnect);
      socket.off('peringatan_apar_kritis', onKritis);
      socket.off('update_apar_biasa', onBiasa);
    };
  }, [token]);

  useEffect(() => {
    if ((activeTab === 'riwayat' || activeTab === 'dashboard') && token) {
      fetchLogs();
    }
  }, [startDate, endDate, filterJarum, activeTab, token]);

  // Sinkronkan menu dengan hash URL (deep-link + tombol back browser)
  useEffect(() => {
    const onHash = () => setActiveTab(tabFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (window.location.hash !== `#/${activeTab}`) {
      window.history.replaceState(null, '', `#/${activeTab}`);
    }
  }, [activeTab]);

  const pilihJarum = (jarum) => {
    setLaporJarum(jarum);
    setLaporTekanan(jarum === 'Hijau' ? 88 : 12);
    setLaporSegel(jarum === 'Hijau' ? 'Segel Utuh / Baik' : 'Segel Rusak / Bocor');
  };

  const handleKirimLaporan = (e) => {
    e.preventDefault();
    setSubmitting(true);
    setSubmitResult(null);
    fetch(`${API_URL}/api/log-ai`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Authorization': `Bearer ${token}`
      },
      body: JSON.stringify({
        id_apar: laporUnit,
        posisi_jarum: laporJarum,
        persentase_tekanan: Number(laporTekanan),
        kondisi_segel: laporSegel
      })
    })
      .then((res) => res.json())
      .then((data) => {
        setSubmitting(false);
        if (data.success) {
          setSubmitResult({ type: 'ok', text: `Laporan inspeksi ${laporUnit} terkirim. Data master dan riwayat diperbarui.` });
          fetchData();
          fetchLogs();
        } else {
          setSubmitResult({ type: 'err', text: data.message || 'Laporan gagal dikirim. Coba lagi.' });
        }
      })
      .catch(() => {
        setSubmitting(false);
        setSubmitResult({ type: 'err', text: 'Gagal terhubung ke server. Periksa koneksi backend.' });
      });
  };

  const openAddApar = () => {
    setAparFormMode('add');
    setAparForm({
      id_apar: '',
      nama_gedung: '',
      lantai: 1,
      posisi_spesifik: '',
      jenis_apar: 'Dry Chemical Powder (3kg)',
      sisa_hari_kadaluarsa: 365,
      status_saat_ini: 'Siap Pakai'
    });
    setAparFormError('');
    setAparFormOpen(true);
  };

  const openEditApar = (item) => {
    setAparFormMode('edit');
    setAparForm({
      id_apar: item.id_apar,
      nama_gedung: item.nama_gedung,
      lantai: item.lantai,
      posisi_spesifik: item.posisi_spesifik,
      jenis_apar: item.jenis_apar,
      sisa_hari_kadaluarsa: item.sisa_hari_kadaluarsa,
      status_saat_ini: item.status_saat_ini
    });
    setAparFormError('');
    setAparFormOpen(true);
  };

  const handleSaveApar = async (e) => {
    e.preventDefault();
    setSavingApar(true);
    setAparFormError('');
    setAparNotice(null);

    const isEdit = aparFormMode === 'edit';
    const url = isEdit
      ? `${API_URL}/api/apar/${encodeURIComponent(aparForm.id_apar)}`
      : `${API_URL}/api/apar`;

    try {
      const res = await fetch(url, {
        method: isEdit ? 'PUT' : 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({
          ...aparForm,
          lantai: Number(aparForm.lantai),
          sisa_hari_kadaluarsa: Number(aparForm.sisa_hari_kadaluarsa)
        })
      });
      const data = await handleAuthError(res);
      if (data.success) {
        setAparFormOpen(false);
        setAparNotice({
          type: 'ok',
          text: isEdit ? `Unit ${aparForm.id_apar} berhasil diperbarui.` : `Unit ${data.data.id_apar} berhasil ditambahkan.`
        });
        fetchData();
      } else {
        setAparFormError(data.message || 'Gagal menyimpan data APAR.');
      }
    } catch (err) {
      setAparFormError(err.message || 'Gagal terhubung ke server.');
    } finally {
      setSavingApar(false);
    }
  };

  const handleDeleteApar = async (idApar) => {
    if (!window.confirm(`Hapus unit ${idApar} dari data master?`)) return;
    setAparNotice(null);
    try {
      const res = await fetch(`${API_URL}/api/apar/${encodeURIComponent(idApar)}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await handleAuthError(res);
      if (data.success) {
        setAparNotice({ type: 'ok', text: `Unit ${idApar} berhasil dihapus.` });
        fetchData();
      } else {
        setAparNotice({ type: 'err', text: data.message || 'Gagal menghapus unit APAR.' });
      }
    } catch (err) {
      setAparNotice({ type: 'err', text: err.message || 'Gagal terhubung ke server.' });
    }
  };

  const handleDeleteLog = async (idLog) => {
    if (!window.confirm(`Hapus log inspeksi #${idLog}?`)) return;
    try {
      const res = await fetch(`${API_URL}/api/logs/${idLog}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await handleAuthError(res);
      if (data.success) fetchLogs();
    } catch {
      // Abaikan jika gagal
    }
  };

  if (!user || !token) {
    return (
      <Login
        onLoginSuccess={(userData, userToken) => {
          setUser(userData);
          setToken(userToken);
        }}
      />
    );
  }

  const totalApar = aparList.length;
  const totalSiapPakai = aparList.filter((i) => i.status_saat_ini === 'Siap Pakai' && i.sisa_hari_kadaluarsa > 0).length;
  const totalKadaluarsa = aparList.filter((i) => i.sisa_hari_kadaluarsa <= 0 || i.status_saat_ini === 'Kadaluarsa' || i.status_saat_ini === 'Kritis').length;

  const perhatianList = aparList
    .filter((i) => i.sisa_hari_kadaluarsa <= 30 || i.status_saat_ini === 'Kritis' || i.status_saat_ini === 'Kadaluarsa')
    .sort((a, b) => a.sisa_hari_kadaluarsa - b.sisa_hari_kadaluarsa);

  const recentLogs = [...logList]
    .sort((a, b) => new Date(b.waktu_log) - new Date(a.waktu_log))
    .slice(0, 5);

  const gedungOptions = ['Semua', ...Array.from(new Set(aparList.map((i) => i.nama_gedung)))];

  const filteredApar = aparList.filter((item) => {
    const matchSearch =
      item.id_apar.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.nama_gedung.toLowerCase().includes(searchTerm.toLowerCase()) ||
      item.posisi_spesifik.toLowerCase().includes(searchTerm.toLowerCase());
    const matchGedung = filterGedung === 'Semua' || item.nama_gedung === filterGedung;
    return matchSearch && matchGedung;
  });

  const initials = (user.nama || '?')
    .split(' ')
    .filter((w) => /^[A-Za-z]/.test(w))
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('') || '?';

  const meta = PAGE_META[activeTab] || PAGE_META.dashboard;

  return (
    <div className="app-shell">

      {/* ==================== SIDEBAR ==================== */}
      <aside className="sidebar">
        <div className="sidebar-brand">
          <span className="brand-mark"><Icon name="extinguisher" size={21} /></span>
          <div>
            <div className="brand-name">APAR K3</div>
            <div className="brand-sub">Monitoring Polinela</div>
          </div>
        </div>

        <nav className="nav" aria-label="Menu utama">
          {NAV_ITEMS.map((item) => {
            const locked = item.restricted && !canLapor;
            const active = activeTab === item.key;
            return (
              <button
                key={item.key}
                className={`nav-item${active ? ' is-active' : ''}${locked ? ' is-locked' : ''}`}
                onClick={() => !locked && setActiveTab(item.key)}
                disabled={locked}
                aria-current={active ? 'page' : undefined}
                title={locked ? 'Hanya untuk Admin K3 dan Petugas Inspeksi' : undefined}
              >
                <Icon name={item.icon} size={18} />
                {item.label}
                {item.key === 'dashboard' && perhatianList.length > 0 && (
                  <span className="nav-badge num" title={`${perhatianList.length} unit perlu perhatian`}>
                    {perhatianList.length}
                  </span>
                )}
                {locked && <span className="nav-lock"><Icon name="lock" size={14} /></span>}
              </button>
            );
          })}
        </nav>

        <div className="sidebar-foot">
          <div className="user-card">
            <span className="user-avatar">{initials}</span>
            <div className="user-meta">
              <div className="user-name">{user.nama}</div>
              <div className="user-role">{user.role}</div>
            </div>
          </div>
          <button className="btn-logout" onClick={handleLogout}>
            <Icon name="logout" size={15} />
            Keluar
          </button>
        </div>
      </aside>

      {/* ==================== AREA UTAMA ==================== */}
      <div className="main">
        <header className="topbar">
          <div>
            <h1 className="topbar-title">{meta.title}</h1>
            <p className="topbar-sub">{meta.sub}</p>
          </div>
          <div className="topbar-right">
            <span className={`conn-badge ${socketOn ? 'is-on' : 'is-off'}`} role="status">
              <span className="conn-dot" />
              <span className="conn-text">{socketOn ? 'Realtime terhubung' : 'Realtime terputus'}</span>
            </span>
            <button className="topbar-logout" onClick={handleLogout}>
              <Icon name="logout" size={14} />
              Keluar
            </button>
          </div>
        </header>

        <main className="content">

          {activeAlert && (
            <div className="alert-banner" role="alert">
              <div>
                <div className="alert-banner-title">
                  <Icon name="alert" size={17} />
                  Laporan K3 Masuk: {activeAlert.pesan}
                </div>
                <div className="alert-banner-detail">
                  Unit APAR: {activeAlert.id_apar} · Tekanan: {activeAlert.persentase_tekanan}% · Waktu lapor: {activeAlert.waktu}
                </div>
              </div>
              <button className="alert-close" onClick={() => setActiveAlert(null)}>
                Tutup
              </button>
            </div>
          )}

          {/* ==================== DASHBOARD ==================== */}
          {activeTab === 'dashboard' && (
            <>
              <div className="dash-grid">
                <ReadinessGauge siap={totalSiapPakai} total={totalApar} />
                <div className="stat-grid">
                  <Stat label="Total unit terdaftar" value={totalApar} unit="unit" icon="extinguisher" tone="neutral"
                    note={`${gedungOptions.length - 1} gedung terpantau`} />
                  <Stat label="Siap pakai (normal)" value={totalSiapPakai} unit="unit" icon="check" tone="ok"
                    note="Tekanan normal & masa berlaku aktif" />
                  <Stat label="Kadaluarsa / perlu refill" value={totalKadaluarsa} unit="unit" icon="alert" tone="danger"
                    note="Segera jadwalkan penggantian" />
                  <Stat label="Log inspeksi tercatat" value={logList.length} unit="log" icon="history" tone="info"
                    note="Seluruh riwayat pemeriksaan" />
                </div>
              </div>

              <div className="dash-lower">
                <div className="card">
                  <div className="card-head">
                    <h2 className="card-title">Perlu Perhatian</h2>
                    <button className="btn-link" onClick={() => setActiveTab('data')}>Lihat data master</button>
                  </div>
                  {perhatianList.length === 0 ? (
                    <div className="all-good">
                      <Icon name="check" size={26} />
                      Semua unit dalam kondisi baik.
                      <small>Tidak ada APAR kadaluarsa atau berstatus kritis.</small>
                    </div>
                  ) : (
                    <div className="attention-list">
                      {perhatianList.map((item) => (
                        <div className="attention-item" key={item.id_apar}>
                          <div>
                            <div className="attention-id">{item.id_apar}</div>
                            <div className="attention-loc">{item.nama_gedung} · Lantai {item.lantai} · {item.posisi_spesifik}</div>
                          </div>
                          <DaysCell sisa={item.sisa_hari_kadaluarsa} />
                          <Pill tone={item.sisa_hari_kadaluarsa <= 0 ? 'danger' : item.status_saat_ini === 'Kritis' ? 'danger' : 'warn'}>
                            {item.sisa_hari_kadaluarsa <= 0 ? 'Kadaluarsa' : item.status_saat_ini}
                          </Pill>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="card">
                  <div className="card-head">
                    <h2 className="card-title">Inspeksi Terakhir</h2>
                    <button className="btn-link" onClick={() => setActiveTab('riwayat')}>Lihat semua</button>
                  </div>
                  {recentLogs.length === 0 ? (
                    <div className="table-empty">
                      <Icon name="history" size={22} />
                      Belum ada log inspeksi.
                    </div>
                  ) : (
                    <div className="activity-list">
                      {recentLogs.map((log) => {
                        const isKritis = log.posisi_jarum.toLowerCase() === 'merah' || log.posisi_jarum.toLowerCase() === 'kritis';
                        return (
                          <div className="activity-item" key={log.id_log}>
                            <div className="activity-main">
                              <div className="activity-id">{log.id_apar}</div>
                              <div className="activity-loc">{log.nama_gedung || '-'} · {log.posisi_spesifik || '-'}</div>
                            </div>
                            <Pill tone={isKritis ? 'danger' : 'ok'}>{isKritis ? 'Merah' : 'Hijau'}</Pill>
                            <span className="activity-time num">
                              {new Date(log.waktu_log).toLocaleString('id-ID', { day: '2-digit', month: 'short', hour: '2-digit', minute: '2-digit' })}
                            </span>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              </div>
            </>
          )}

          {/* ==================== DATA MASTER ==================== */}
          {activeTab === 'data' && (
            <>
              <div className="card toolbar">
                <div className="search-wrap">
                  <Icon name="search" size={16} />
                  <input
                    className="input"
                    type="text"
                    placeholder="Cari ID APAR, gedung, atau lokasi spesifik..."
                    value={searchTerm}
                    onChange={(e) => setSearchTerm(e.target.value)}
                    aria-label="Cari unit APAR"
                  />
                </div>
                <select
                  className="select"
                  value={filterGedung}
                  onChange={(e) => setFilterGedung(e.target.value)}
                  aria-label="Filter gedung"
                >
                  {gedungOptions.map((g) => (
                    <option key={g} value={g}>{g === 'Semua' ? 'Semua gedung' : g}</option>
                  ))}
                </select>
                {isAdmin && (
                  <button className="btn btn-primary btn-sm" onClick={openAddApar}>
                    + Tambah Unit APAR
                  </button>
                )}
              </div>

              {aparNotice && (
                <div className={`notice notice-${aparNotice.type === 'ok' ? 'ok' : 'danger'}`} role="status" style={{ marginBottom: '14px' }}>
                  <Icon name={aparNotice.type === 'ok' ? 'check' : 'alert'} size={16} />
                  {aparNotice.text}
                </div>
              )}

              {isAdmin && aparFormOpen && (
                <div className="card" style={{ marginBottom: '16px' }}>
                  <div className="card-head">
                    <h2 className="card-title">
                      {aparFormMode === 'edit' ? `Edit Unit ${aparForm.id_apar}` : 'Tambah Unit APAR Baru'}
                    </h2>
                    <button className="btn btn-ghost btn-sm" type="button" onClick={() => setAparFormOpen(false)}>
                      <Icon name="x" size={14} /> Tutup
                    </button>
                  </div>
                  <div className="card-body">
                    <form onSubmit={handleSaveApar} className="form-stack">
                      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(190px, 1fr))', gap: '12px' }}>
                        <div className="field">
                          <label className="field-label" htmlFor="a-id">ID APAR</label>
                          <input
                            id="a-id"
                            className="input"
                            type="text"
                            placeholder="APAR-KOM-03"
                            value={aparForm.id_apar}
                            disabled={aparFormMode === 'edit'}
                            onChange={(e) => setAparForm({ ...aparForm, id_apar: e.target.value })}
                            required
                          />
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor="a-gedung">Nama Gedung</label>
                          <input
                            id="a-gedung"
                            className="input"
                            type="text"
                            placeholder="Gedung Komputer"
                            value={aparForm.nama_gedung}
                            onChange={(e) => setAparForm({ ...aparForm, nama_gedung: e.target.value })}
                            required
                          />
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor="a-lantai">Lantai</label>
                          <input
                            id="a-lantai"
                            className="input num"
                            type="number"
                            min="1"
                            max="50"
                            value={aparForm.lantai}
                            onChange={(e) => setAparForm({ ...aparForm, lantai: e.target.value })}
                            required
                          />
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor="a-posisi">Posisi Spesifik</label>
                          <input
                            id="a-posisi"
                            className="input"
                            type="text"
                            placeholder="Depan Lab RPL"
                            value={aparForm.posisi_spesifik}
                            onChange={(e) => setAparForm({ ...aparForm, posisi_spesifik: e.target.value })}
                            required
                          />
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor="a-jenis">Jenis Media</label>
                          <input
                            id="a-jenis"
                            className="input"
                            type="text"
                            placeholder="Dry Chemical Powder (3kg)"
                            value={aparForm.jenis_apar}
                            onChange={(e) => setAparForm({ ...aparForm, jenis_apar: e.target.value })}
                            required
                          />
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor="a-sisa">Sisa Masa Berlaku (hari)</label>
                          <input
                            id="a-sisa"
                            className="input num"
                            type="number"
                            min="0"
                            max="3650"
                            value={aparForm.sisa_hari_kadaluarsa}
                            onChange={(e) => setAparForm({ ...aparForm, sisa_hari_kadaluarsa: e.target.value })}
                            required
                          />
                        </div>
                        <div className="field">
                          <label className="field-label" htmlFor="a-status">Status Operasional</label>
                          <select
                            id="a-status"
                            className="select"
                            value={aparForm.status_saat_ini}
                            onChange={(e) => setAparForm({ ...aparForm, status_saat_ini: e.target.value })}
                          >
                            <option value="Siap Pakai">Siap Pakai</option>
                            <option value="Kritis">Kritis</option>
                            <option value="Kadaluarsa">Kadaluarsa</option>
                          </select>
                        </div>
                      </div>

                      {aparFormError && (
                        <div className="notice notice-danger" role="alert">
                          <Icon name="alert" size={16} />
                          {aparFormError}
                        </div>
                      )}

                      <div style={{ display: 'flex', gap: '8px', justifyContent: 'flex-end' }}>
                        <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAparFormOpen(false)}>
                          Batal
                        </button>
                        <button type="submit" className="btn btn-primary btn-sm" disabled={savingApar}>
                          {savingApar ? 'Menyimpan...' : (aparFormMode === 'edit' ? 'Simpan Perubahan' : 'Tambah Unit')}
                        </button>
                      </div>
                    </form>
                  </div>
                </div>
              )}

              <div className="card">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>ID APAR</th>
                        <th>Gedung</th>
                        <th>Lokasi spesifik</th>
                        <th>Jenis media</th>
                        <th>Sisa masa berlaku</th>
                        <th>Status operasional</th>
                        {isAdmin && <th>Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {loading ? (
                        <EmptyRow colSpan={isAdmin ? 7 : 6} icon="extinguisher">Memuat data ketersediaan APAR...</EmptyRow>
                      ) : filteredApar.length === 0 ? (
                        <EmptyRow colSpan={isAdmin ? 7 : 6} icon="search">Data tidak ditemukan. Ubah kata kunci atau filter gedung.</EmptyRow>
                      ) : (
                        filteredApar.map((item) => {
                          const isEmergency = item.sisa_hari_kadaluarsa <= 0 || item.status_saat_ini === 'Kritis' || item.status_saat_ini === 'Kadaluarsa';
                          return (
                            <tr key={item.id_apar}>
                              <td className="cell-id">{item.id_apar}</td>
                              <td>{item.nama_gedung}</td>
                              <td>
                                Lantai {item.lantai}
                                <div className="cell-sub">{item.posisi_spesifik}</div>
                              </td>
                              <td>{item.jenis_apar}</td>
                              <td><DaysCell sisa={item.sisa_hari_kadaluarsa} /></td>
                              <td>
                                <Pill tone={isEmergency ? 'danger' : 'ok'}>
                                  {item.sisa_hari_kadaluarsa <= 0 ? 'Kadaluarsa' : item.status_saat_ini}
                                </Pill>
                              </td>
                              {isAdmin && (
                                <td style={{ whiteSpace: 'nowrap' }}>
                                  <div style={{ display: 'flex', gap: '6px' }}>
                                    <button className="btn btn-ghost btn-sm" onClick={() => openEditApar(item)}>
                                      Edit
                                    </button>
                                    <button className="btn btn-danger-outline btn-sm" onClick={() => handleDeleteApar(item.id_apar)}>
                                      Hapus
                                    </button>
                                  </div>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="table-foot num">
                  Menampilkan {filteredApar.length} dari {totalApar} unit terdaftar
                  {!isAdmin && ' · Mode baca saja (kelola unit khusus Admin K3)'}
                </div>
              </div>
            </>
          )}

          {/* ==================== RIWAYAT ==================== */}
          {activeTab === 'riwayat' && (
            <>
              <div className="card toolbar">
                <div className="filter-group">
                  <div className="field">
                    <label className="field-label" htmlFor="f-start">Mulai tanggal</label>
                    <input id="f-start" className="input" type="date" value={startDate} onChange={(e) => setStartDate(e.target.value)} />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="f-end">Sampai tanggal</label>
                    <input id="f-end" className="input" type="date" value={endDate} onChange={(e) => setEndDate(e.target.value)} />
                  </div>
                  <div className="field">
                    <label className="field-label" htmlFor="f-jarum">Status manometer</label>
                    <select id="f-jarum" className="select" value={filterJarum} onChange={(e) => setFilterJarum(e.target.value)}>
                      <option value="Semua">Semua kondisi</option>
                      <option value="Merah">Tekanan abnormal (merah)</option>
                      <option value="Hijau">Tekanan normal (hijau)</option>
                    </select>
                  </div>
                  <button
                    className="btn btn-ghost btn-sm"
                    onClick={() => { setStartDate(''); setEndDate(''); setFilterJarum('Semua'); }}
                  >
                    <Icon name="x" size={14} />
                    Reset filter
                  </button>
                </div>
              </div>

              <div className="card">
                <div className="table-wrap">
                  <table className="data-table">
                    <thead>
                      <tr>
                        <th>ID log</th>
                        <th>Waktu inspeksi</th>
                        <th>ID APAR</th>
                        <th>Lokasi gedung</th>
                        <th>Status manometer</th>
                        <th className="cell-num">Tekanan</th>
                        <th>Kondisi segel &amp; fisik</th>
                        {isAdmin && <th>Aksi</th>}
                      </tr>
                    </thead>
                    <tbody>
                      {loadingLogs ? (
                        <EmptyRow colSpan={isAdmin ? 8 : 7} icon="history">Memuat riwayat inspeksi...</EmptyRow>
                      ) : logList.length === 0 ? (
                        <EmptyRow colSpan={isAdmin ? 8 : 7} icon="filter">Tidak ada log pada rentang filter ini.</EmptyRow>
                      ) : (
                        logList.map((log) => {
                          const isKritis = log.posisi_jarum.toLowerCase() === 'merah' || log.posisi_jarum.toLowerCase() === 'kritis';
                          return (
                            <tr key={log.id_log}>
                              <td className="cell-sub mono">#{log.id_log}</td>
                              <td className="num" style={{ whiteSpace: 'nowrap' }}>
                                {new Date(log.waktu_log).toLocaleString('id-ID', { day: '2-digit', month: 'short', year: 'numeric', hour: '2-digit', minute: '2-digit' })}
                              </td>
                              <td className="cell-id">{log.id_apar}</td>
                              <td>
                                {log.nama_gedung || '-'}
                                <div className="cell-sub">{log.posisi_spesifik || '-'}</div>
                              </td>
                              <td>
                                <Pill tone={isKritis ? 'danger' : 'ok'}>
                                  {isKritis ? 'Jarum merah (abnormal)' : 'Jarum hijau (normal)'}
                                </Pill>
                              </td>
                              <td className="cell-num mono" style={{ fontWeight: 600, color: isKritis ? 'var(--danger)' : 'var(--ok)' }}>
                                {log.persentase_tekanan}%
                              </td>
                              <td className="cell-sub" style={{ color: 'var(--muted)' }}>
                                {log.kondisi_segel || log.akurasi_ai || 'Segel Utuh / Baik'}
                              </td>
                              {isAdmin && (
                                <td>
                                  <button className="btn btn-danger-outline btn-sm" onClick={() => handleDeleteLog(log.id_log)}>
                                    Hapus
                                  </button>
                                </td>
                              )}
                            </tr>
                          );
                        })
                      )}
                    </tbody>
                  </table>
                </div>
                <div className="table-foot num">{logList.length} log inspeksi ditampilkan</div>
              </div>
            </>
          )}

          {/* ==================== LAPOR INSPEKSI ==================== */}
          {activeTab === 'lapor' && (
            canLapor ? (
              <div className="lapor-grid">
                <div className="card">
                  <div className="card-head">
                    <h2 className="card-title">Form Lapor Inspeksi</h2>
                    <Pill tone="neutral">{user.role}</Pill>
                  </div>
                  <div className="card-body">
                    <form className="form-stack" onSubmit={handleKirimLaporan}>
                      <div className="field">
                        <label className="field-label" htmlFor="l-unit">Unit APAR yang diperiksa</label>
                        <select id="l-unit" className="select" style={{ width: '100%' }} value={laporUnit} onChange={(e) => setLaporUnit(e.target.value)}>
                          {(aparList.length > 0 ? aparList : [{ id_apar: 'APAR-KOM-02', nama_gedung: 'Gedung Komputer', posisi_spesifik: 'Lab Networking' }]).map((a) => (
                            <option key={a.id_apar} value={a.id_apar}>
                              {a.id_apar} — {a.nama_gedung} · {a.posisi_spesifik}
                            </option>
                          ))}
                        </select>
                      </div>

                      <div className="field">
                        <span className="field-label" id="l-jarum-label">Posisi jarum manometer</span>
                        <div className="segmented" role="group" aria-labelledby="l-jarum-label">
                          <button type="button" className={`seg-option seg-ok${laporJarum === 'Hijau' ? ' is-selected' : ''}`}
                            aria-pressed={laporJarum === 'Hijau'} onClick={() => pilihJarum('Hijau')}>
                            <span className="seg-dot dot-ok" />
                            Hijau — normal
                          </button>
                          <button type="button" className={`seg-option seg-danger${laporJarum === 'Merah' ? ' is-selected' : ''}`}
                            aria-pressed={laporJarum === 'Merah'} onClick={() => pilihJarum('Merah')}>
                            <span className="seg-dot dot-danger" />
                            Merah — abnormal
                          </button>
                        </div>
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor="l-tekanan">Persentase tekanan</label>
                        <div className="range-row">
                          <input id="l-tekanan" type="range" min="0" max="100" value={laporTekanan}
                            onChange={(e) => setLaporTekanan(e.target.value)} />
                          <span className="range-value num">{laporTekanan}%</span>
                        </div>
                        <span className="field-hint">Geser untuk menyesuaikan, atau ketik angka pada kolom di bawah.</span>
                        <input className="input num" type="number" min="0" max="100" value={laporTekanan}
                          onChange={(e) => setLaporTekanan(e.target.value)} aria-label="Persentase tekanan (angka)" />
                      </div>

                      <div className="field">
                        <label className="field-label" htmlFor="l-segel">Kondisi segel &amp; fisik</label>
                        <select id="l-segel" className="select" style={{ width: '100%' }} value={laporSegel} onChange={(e) => setLaporSegel(e.target.value)}>
                          <option>Segel Utuh / Baik</option>
                          <option>Segel Rusak / Bocor</option>
                        </select>
                      </div>

                      {submitResult && (
                        <div className={`notice notice-${submitResult.type === 'ok' ? 'ok' : 'danger'}`} role="status">
                          <Icon name={submitResult.type === 'ok' ? 'check' : 'alert'} size={16} />
                          {submitResult.text}
                        </div>
                      )}

                      <button type="submit" className="btn btn-primary btn-block" disabled={submitting}>
                        <Icon name="send" size={15} />
                        {submitting ? 'Mengirim laporan...' : 'Kirim laporan inspeksi'}
                      </button>
                    </form>
                  </div>
                </div>

                <div className="card">
                  <div className="card-head">
                    <h2 className="card-title">Alur Laporan</h2>
                  </div>
                  <div className="card-body">
                    <div className="steps">
                      <div className="step">
                        <span className="step-num" />
                        <span><strong>Periksa fisik unit.</strong> Pastikan segel, selang, dan tabung tidak rusak, lalu baca posisi jarum manometer.</span>
                      </div>
                      <div className="step">
                        <span className="step-num" />
                        <span><strong>Isi form sesuai kondisi.</strong> Jarum hijau berarti tekanan normal; jarum merah berarti tekanan abnormal dan unit perlu tindakan.</span>
                      </div>
                      <div className="step">
                        <span className="step-num" />
                        <span><strong>Kirim laporan.</strong> Data master dan riwayat langsung diperbarui untuk semua pengguna.</span>
                      </div>
                    </div>
                    <div className="notice notice-info" style={{ marginTop: '16px' }}>
                      <Icon name="alert" size={16} />
                      Laporan berstatus kritis memicu peringatan realtime ke seluruh dashboard yang sedang terbuka.
                    </div>
                  </div>
                </div>
              </div>
            ) : (
              <div className="notice notice-neutral">
                <Icon name="lock" size={18} />
                Mode pantau eksekutif. Role Pimpinan hanya dapat melihat dashboard, data master, dan riwayat inspeksi.
              </div>
            )
          )}

        </main>
      </div>

      <ChatbotK3 token={token} />
    </div>
  );
}

export default App;
