import React, { useState } from 'react';
import Icon from './icons';
import { API_URL } from './config';

/* Gauge statis untuk panel brand — motif manometer APAR. */
function BrandGauge() {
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
  // Jarum diam di 75% (zona hijau)
  const angle = 240 * 0.75 - 120;
  return (
    <svg className="login-gauge" viewBox="0 0 240 176" aria-hidden="true">
      <path d={arc(92, 210, 115.5)} stroke="#bb3226" strokeWidth="13" fill="none" />
      <path d={arc(92, 112.5, 43.5)} stroke="#9a6700" strokeWidth="13" fill="none" />
      <path d={arc(92, 40.5, -30)} stroke="#2e9e63" strokeWidth="13" fill="none" />
      <g style={{ transform: `rotate(${angle}deg)`, transformOrigin: '120px 118px' }}>
        <line x1="120" y1="132" x2="120" y2="52" stroke="#e8eaee" strokeWidth="3" strokeLinecap="round" />
      </g>
      <circle cx="120" cy="118" r="7" fill="#e8eaee" />
      <circle cx="120" cy="118" r="2.5" fill="#15171c" />
    </svg>
  );
}

function Login({ onLoginSuccess }) {
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);

    try {
      const res = await fetch(`${API_URL}/api/login`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username, password }),
      });

      const data = await res.json();

      if (res.ok && data.success) {
        localStorage.setItem('token', data.token);
        localStorage.setItem('user', JSON.stringify(data.user));

        if (onLoginSuccess) {
          onLoginSuccess(data.user, data.token);
        }
      } else {
        setError(data.message || 'Login gagal, periksa kredensial Anda.');
      }
    } catch (err) {
      setError('Gagal terhubung ke server backend.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="login-shell">
      <section className="login-brand">
        <div>
          <div className="login-brand-top">
            <span className="brand-mark"><Icon name="extinguisher" size={21} /></span>
            <div>
              <div className="brand-name">APAR K3</div>
              <div className="brand-sub">Politeknik Negeri Lampung</div>
            </div>
          </div>
          <h1 className="login-headline" style={{ marginTop: '40px' }}>
            Sistem Informasi Manajemen &amp; Monitoring APAR
          </h1>
          <p className="login-tagline">
            Inspeksi digital paperless, pemantauan masa kadaluarsa otomatis,
            dan peringatan kondisi kritis secara realtime.
          </p>
          <BrandGauge />
        </div>

        <div className="login-roles">
          <div className="login-roles-title">Akun demo (password: 123)</div>
          <div className="role-row">
            <Icon name="shield" size={15} />
            <span className="role-name">Admin K3</span>
            <span className="mono">admin</span>
          </div>
          <div className="role-row">
            <Icon name="report" size={15} />
            <span className="role-name">Petugas Inspeksi</span>
            <span className="mono">petugas</span>
          </div>
          <div className="role-row">
            <Icon name="user" size={15} />
            <span className="role-name">Pimpinan</span>
            <span className="mono">pimpinan</span>
          </div>
        </div>
      </section>

      <section className="login-panel">
        <div className="login-card">
          <h2 className="login-title">Masuk ke sistem</h2>
          <p className="login-sub">Gunakan akun yang terdaftar untuk mengakses dashboard monitoring.</p>

          {error && (
            <div className="login-error" role="alert" style={{ marginBottom: '16px' }}>
              <Icon name="alert" size={16} />
              {error}
            </div>
          )}

          <form className="login-form" onSubmit={handleSubmit}>
            <div className="field">
              <label className="field-label" htmlFor="login-username">Username</label>
              <input
                id="login-username"
                className="input"
                type="text"
                required
                autoComplete="username"
                placeholder="admin / petugas / pimpinan"
                value={username}
                onChange={(e) => setUsername(e.target.value)}
              />
            </div>
            <div className="field">
              <label className="field-label" htmlFor="login-password">Password</label>
              <input
                id="login-password"
                className="input"
                type="password"
                required
                autoComplete="current-password"
                placeholder="Masukkan password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
              />
            </div>
            <button type="submit" className="btn btn-primary btn-block" disabled={loading}>
              <Icon name="logout" size={15} style={{ transform: 'scaleX(-1)' }} />
              {loading ? 'Memproses...' : 'Masuk'}
            </button>
          </form>

          <div className="login-foot">
            Sistem Informasi Manajemen &amp; Monitoring APAR · Projek Pemrograman Basis Data
          </div>
        </div>
      </section>
    </div>
  );
}

export default Login;
