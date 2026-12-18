const path = require('path');
require('dotenv').config({ path: path.join(__dirname, '.env') });
const fs = require('fs');
const crypto = require('crypto');
const express = require('express');
const http = require('http');
const { Server } = require('socket.io');
const cors = require('cors');
const jwt = require('jsonwebtoken');
const { GoogleGenAI } = require('@google/genai');

// ==================== KONFIGURASI (dari environment variable) ====================

const isProd = process.env.NODE_ENV === 'production';
const PORT = process.env.PORT || 5000;

// Di production JWT_SECRET WAJIB diisi. Di lokal boleh pakai nilai bawaan agar mudah dicoba.
const JWT_SECRET = process.env.JWT_SECRET || (isProd ? null : 'dev_only_secret_k3_apar');
if (!JWT_SECRET) {
  console.error('FATAL: JWT_SECRET belum di-set. Isi environment variable JWT_SECRET (string acak panjang) lalu jalankan ulang.');
  process.exit(1);
}

const GEMINI_MODEL = process.env.GEMINI_MODEL || 'gemini-3.8-flash';

// CORS hanya perlu jika frontend di-host di domain berbeda dari backend.
// Contoh: CORS_ORIGIN=https://apar-frontend.example.com  (pisahkan dengan koma bila lebih dari satu)
const corsOrigins = (process.env.CORS_ORIGIN || '').split(',').map((s) => s.trim()).filter(Boolean);
const corsOptions = corsOrigins.length ? { origin: corsOrigins } : isProd ? { origin: false } : { origin: true };

const app = express();
const server = http.createServer(app);
const io = new Server(server, { cors: { ...corsOptions, methods: ['GET', 'POST'] } });

app.disable('x-powered-by');
app.set('trust proxy', 1); // di belakang reverse proxy platform hosting (Render, Railway, Nginx, dll)
app.use((req, res, next) => {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'DENY');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  next();
});
app.use(cors(corsOptions));
app.use(express.json());

// ==================== UTILITAS ====================

// Pembatas request sederhana (in-memory) agar login & chatbot tidak mudah disalahgunakan.
const rateLimit = ({ windowMs, max, message, keyFn = (req) => req.ip }) => {
  const hits = new Map();
  setInterval(() => {
    const now = Date.now();
    for (const [k, v] of hits) if (v.reset <= now) hits.delete(k);
  }, windowMs).unref();

  return (req, res, next) => {
    const now = Date.now();
    const key = keyFn(req);
    let entry = hits.get(key);
    if (!entry || entry.reset <= now) {
      entry = { count: 0, reset: now + windowMs };
      hits.set(key, entry);
    }
    entry.count += 1;
    if (entry.count > max) {
      res.setHeader('Retry-After', Math.ceil((entry.reset - now) / 1000));
      return res.status(429).json({ success: false, message });
    }
    next();
  };
};

// Perbandingan string yang tahan timing attack.
const safeEqual = (a, b) => {
  const ha = crypto.createHash('sha256').update(String(a)).digest();
  const hb = crypto.createHash('sha256').update(String(b)).digest();
  return crypto.timingSafeEqual(ha, hb);
};

// ==================== MIDDLEWARE AUTHENTICATION & AUTHORIZATION ====================

// 1. Verifikasi Token JWT
const authenticateToken = (req, res, next) => {
  const authHeader = req.headers['authorization'];
  const token = authHeader && authHeader.split(' ')[1];

  if (!token) return res.status(401).json({ success: false, message: 'Akses ditolak' });

  jwt.verify(token, JWT_SECRET, (err, user) => {
    if (err) return res.status(401).json({ success: false, message: 'Token tidak valid atau kedaluwarsa' });
    req.user = user;
    next();
  });
};

// 2. Verifikasi Hak Akses Role (RBAC)
const authorizeRole = (...allowedRoles) => {
  return (req, res, next) => {
    if (!req.user || !allowedRoles.includes(req.user.role)) {
      return res.status(403).json({
        success: false,
        message: `Akses dilarang. Fitur ini hanya untuk role: ${allowedRoles.join(', ')}`
      });
    }
    next();
  };
};

// ==================== DUMMY DATA ACCOUNTS & MASTER ====================

// Multi-User Demo Accounts Polinela.
// Password bawaan "123" bisa diganti lewat ADMIN_PASSWORD / PETUGAS_PASSWORD / PIMPINAN_PASSWORD.
const usersDemo = [
  { username: 'admin', password: process.env.ADMIN_PASSWORD || '123', nama: 'Subbag BMN & K3', role: 'Admin K3' },
  { username: 'petugas', password: process.env.PETUGAS_PASSWORD || '123', nama: 'Yuda Aditya (Laboran)', role: 'Petugas Inspeksi' },
  { username: 'pimpinan', password: process.env.PIMPINAN_PASSWORD || '123', nama: 'Dr. Ir. Kajur TI', role: 'Pimpinan' }
];

let aparList = [
  { id_apar: 'APAR-KOM-01', nama_gedung: 'Gedung Komputer', lantai: 1, posisi_spesifik: 'Samping Dapur / Kantin', jenis_apar: 'Dry Chemical Powder (3kg)', sisa_hari_kadaluarsa: 120, status_saat_ini: 'Siap Pakai' },
  { id_apar: 'APAR-KOM-02', nama_gedung: 'Gedung Komputer', lantai: 2, posisi_spesifik: 'Lab Networking', jenis_apar: 'CO2 (5kg)', sisa_hari_kadaluarsa: 45, status_saat_ini: 'Siap Pakai' },
  { id_apar: 'APAR-REK-01', nama_gedung: 'Gedung Rektorat', lantai: 1, posisi_spesifik: 'Lobi Utama', jenis_apar: 'Dry Chemical Powder (5kg)', sisa_hari_kadaluarsa: 0, status_saat_ini: 'Kadaluarsa' }
];

let logList = [
  { id_log: 1, waktu_log: new Date().toISOString(), id_apar: 'APAR-KOM-01', nama_gedung: 'Gedung Komputer', posisi_spesifik: 'Samping Dapur / Kantin', posisi_jarum: 'Hijau', persentase_tekanan: 90, kondisi_segel: 'Segel Utuh / Baik' }
];
let nextLogId = 2;

// ==================== ENDPOINTS WITH RBAC ====================

// Health check (dipakai platform hosting untuk memastikan server hidup)
app.get('/healthz', (req, res) => res.json({ status: 'ok' }));

// Login Multi-Role
app.post(
  '/api/login',
  rateLimit({ windowMs: 15 * 60 * 1000, max: 30, message: 'Terlalu banyak percobaan login. Coba lagi beberapa menit lagi.' }),
  (req, res) => {
    const { username, password } = req.body || {};
    if (typeof username !== 'string' || typeof password !== 'string') {
      return res.status(400).json({ success: false, message: 'Username dan password wajib diisi' });
    }

    const foundUser = usersDemo.find((u) => u.username === username && safeEqual(u.password, password));

    if (foundUser) {
      const userPayload = { nama: foundUser.nama, role: foundUser.role, username: foundUser.username };
      const token = jwt.sign(userPayload, JWT_SECRET, { expiresIn: '1d' });
      return res.json({ success: true, user: userPayload, token });
    }

    return res.status(401).json({ success: false, message: 'Username atau password salah' });
  }
);

// Master APAR: BISA DILIHAT SEMUA ROLE
app.get('/api/apar', authenticateToken, (req, res) => {
  res.json({ success: true, data: aparList });
});

// Kelola Master APAR (Tambah, Edit/Refill, Hapus): HANYA UNTUK 'Admin K3'
const STATUS_APAR_VALID = new Set(['Siap Pakai', 'Kritis', 'Kadaluarsa']);

app.post('/api/apar', authenticateToken, authorizeRole('Admin K3'), (req, res) => {
  const { id_apar, nama_gedung, lantai, posisi_spesifik, jenis_apar, sisa_hari_kadaluarsa, status_saat_ini } = req.body || {};

  const cleanId = typeof id_apar === 'string' ? id_apar.trim().toUpperCase() : '';
  const cleanGedung = typeof nama_gedung === 'string' ? nama_gedung.trim() : '';
  const cleanPosisi = typeof posisi_spesifik === 'string' ? posisi_spesifik.trim() : '';
  const cleanJenis = typeof jenis_apar === 'string' ? jenis_apar.trim() : '';
  const numLantai = Number(lantai);
  const numSisa = Number(sisa_hari_kadaluarsa);

  if (!cleanId || !cleanGedung || !cleanPosisi || !cleanJenis) {
    return res.status(400).json({ success: false, message: 'ID APAR, gedung, posisi, dan jenis APAR wajib diisi' });
  }
  if (!Number.isInteger(numLantai) || numLantai < 1 || numLantai > 50) {
    return res.status(400).json({ success: false, message: 'Lantai harus berupa angka bulat 1-50' });
  }
  if (!Number.isFinite(numSisa) || numSisa < 0 || numSisa > 3650) {
    return res.status(400).json({ success: false, message: 'Sisa hari kadaluarsa harus angka 0-3650' });
  }
  if (aparList.some((a) => a.id_apar.toLowerCase() === cleanId.toLowerCase())) {
    return res.status(409).json({ success: false, message: `Unit APAR ${cleanId} sudah terdaftar` });
  }

  const status = STATUS_APAR_VALID.has(status_saat_ini)
    ? status_saat_ini
    : (numSisa <= 0 ? 'Kadaluarsa' : 'Siap Pakai');

  const newApar = {
    id_apar: cleanId,
    nama_gedung: cleanGedung,
    lantai: numLantai,
    posisi_spesifik: cleanPosisi,
    jenis_apar: cleanJenis,
    sisa_hari_kadaluarsa: Math.round(numSisa),
    status_saat_ini: status
  };

  aparList.push(newApar);
  io.emit('update_apar_biasa', { pesan: `Unit baru ${cleanId} ditambahkan oleh ${req.user.nama}` });
  res.status(201).json({ success: true, data: newApar });
});

app.put('/api/apar/:id', authenticateToken, authorizeRole('Admin K3'), (req, res) => {
  const aparItem = aparList.find((a) => a.id_apar === req.params.id);
  if (!aparItem) {
    return res.status(404).json({ success: false, message: 'Unit APAR tidak ditemukan' });
  }

  const { nama_gedung, lantai, posisi_spesifik, jenis_apar, sisa_hari_kadaluarsa, status_saat_ini } = req.body || {};

  if (nama_gedung !== undefined) {
    if (typeof nama_gedung !== 'string' || !nama_gedung.trim()) {
      return res.status(400).json({ success: false, message: 'Nama gedung tidak valid' });
    }
    aparItem.nama_gedung = nama_gedung.trim();
  }
  if (lantai !== undefined) {
    const numLantai = Number(lantai);
    if (!Number.isInteger(numLantai) || numLantai < 1 || numLantai > 50) {
      return res.status(400).json({ success: false, message: 'Lantai harus berupa angka bulat 1-50' });
    }
    aparItem.lantai = numLantai;
  }
  if (posisi_spesifik !== undefined) {
    if (typeof posisi_spesifik !== 'string' || !posisi_spesifik.trim()) {
      return res.status(400).json({ success: false, message: 'Posisi spesifik tidak valid' });
    }
    aparItem.posisi_spesifik = posisi_spesifik.trim();
  }
  if (jenis_apar !== undefined) {
    if (typeof jenis_apar !== 'string' || !jenis_apar.trim()) {
      return res.status(400).json({ success: false, message: 'Jenis APAR tidak valid' });
    }
    aparItem.jenis_apar = jenis_apar.trim();
  }
  if (sisa_hari_kadaluarsa !== undefined) {
    const numSisa = Number(sisa_hari_kadaluarsa);
    if (!Number.isFinite(numSisa) || numSisa < 0 || numSisa > 3650) {
      return res.status(400).json({ success: false, message: 'Sisa hari kadaluarsa harus angka 0-3650' });
    }
    aparItem.sisa_hari_kadaluarsa = Math.round(numSisa);
  }
  if (status_saat_ini !== undefined) {
    if (!STATUS_APAR_VALID.has(status_saat_ini)) {
      return res.status(400).json({ success: false, message: 'Status APAR tidak valid' });
    }
    aparItem.status_saat_ini = status_saat_ini;
  }

  io.emit('update_apar_biasa', { pesan: `Data unit ${aparItem.id_apar} diperbarui oleh ${req.user.nama}` });
  res.json({ success: true, data: aparItem });
});

app.delete('/api/apar/:id', authenticateToken, authorizeRole('Admin K3'), (req, res) => {
  const idx = aparList.findIndex((a) => a.id_apar === req.params.id);
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'Unit APAR tidak ditemukan' });
  }

  const [removed] = aparList.splice(idx, 1);
  io.emit('update_apar_biasa', { pesan: `Unit ${removed.id_apar} dihapus oleh ${req.user.nama}` });
  res.json({ success: true, data: removed });
});

// Log Inspeksi: BISA DILIHAT SEMUA ROLE
app.get('/api/logs', authenticateToken, (req, res) => {
  const { posisiJarum, startDate, endDate } = req.query;
  let filtered = [...logList];

  if (posisiJarum && posisiJarum !== 'Semua') {
    filtered = filtered.filter(l => l.posisi_jarum.toLowerCase() === String(posisiJarum).toLowerCase());
  }
  if (startDate) {
    filtered = filtered.filter(l => new Date(l.waktu_log) >= new Date(startDate));
  }
  if (endDate) {
    filtered = filtered.filter(l => new Date(l.waktu_log) <= new Date(endDate + 'T23:59:59'));
  }

  res.json({ success: true, data: filtered });
});

// Hapus Log Inspeksi: HANYA UNTUK 'Admin K3'
app.delete('/api/logs/:id', authenticateToken, authorizeRole('Admin K3'), (req, res) => {
  const idLog = Number(req.params.id);
  const idx = logList.findIndex((l) => l.id_log === idLog);
  if (idx === -1) {
    return res.status(404).json({ success: false, message: 'Log inspeksi tidak ditemukan' });
  }

  const [removed] = logList.splice(idx, 1);
  io.emit('update_apar_biasa', { pesan: `Log inspeksi #${idLog} dihapus oleh ${req.user.nama}` });
  res.json({ success: true, data: removed });
});

// Input Inspeksi Lapangan: HANYA UNTUK 'Admin K3' DAN 'Petugas Inspeksi' (Pimpinan tidak bisa input)
const JARUM_VALID = { hijau: 'Hijau', merah: 'Merah', kritis: 'Kritis' };

app.post('/api/log-ai', authenticateToken, authorizeRole('Admin K3', 'Petugas Inspeksi'), (req, res) => {
  const { id_apar, posisi_jarum, persentase_tekanan, kondisi_segel } = req.body || {};

  // Validasi input
  const jarum = typeof posisi_jarum === 'string' ? JARUM_VALID[posisi_jarum.toLowerCase()] : undefined;
  if (!jarum) {
    return res.status(400).json({ success: false, message: 'posisi_jarum harus "Hijau" atau "Merah"' });
  }
  const tekanan = Number(persentase_tekanan);
  if (!Number.isFinite(tekanan) || tekanan < 0 || tekanan > 100) {
    return res.status(400).json({ success: false, message: 'persentase_tekanan harus berupa angka 0-100' });
  }
  const aparItem = aparList.find((a) => a.id_apar === id_apar);
  if (!aparItem) {
    return res.status(404).json({ success: false, message: 'Unit APAR tidak ditemukan' });
  }

  const isKritis = jarum === 'Merah' || jarum === 'Kritis';
  const segel = typeof kondisi_segel === 'string' && kondisi_segel.trim()
    ? kondisi_segel.trim().slice(0, 100)
    : (isKritis ? 'Segel Rusak / Bocor' : 'Segel Utuh / Baik');

  const newLog = {
    id_log: nextLogId++,
    waktu_log: new Date().toISOString(),
    id_apar: aparItem.id_apar,
    nama_gedung: aparItem.nama_gedung,
    posisi_spesifik: aparItem.posisi_spesifik,
    posisi_jarum: jarum,
    persentase_tekanan: tekanan,
    kondisi_segel: segel
  };

  logList.unshift(newLog);
  aparItem.status_saat_ini = isKritis ? 'Kritis' : 'Siap Pakai';

  if (isKritis) {
    io.emit('peringatan_apar_kritis', {
      pesan: `Petugas (${req.user.nama}) melaporkan APAR ${newLog.id_apar} KRITIS! Tekanan: ${tekanan}%`,
      id_apar: newLog.id_apar,
      persentase_tekanan: tekanan,
      waktu: new Date(newLog.waktu_log).toLocaleTimeString('id-ID', { timeZone: 'Asia/Jakarta' })
    });
  } else {
    io.emit('update_apar_biasa', { pesan: 'Log inspeksi rutin diperbarui' });
  }

  res.json({ success: true, data: newLog });
});

// Chatbot AI K3
app.post(
  '/api/chatbot',
  authenticateToken,
  rateLimit({ windowMs: 60 * 1000, max: 15, message: 'Terlalu banyak pertanyaan. Tunggu sebentar lalu coba lagi.', keyFn: (req) => req.user?.username || req.ip }),
  async (req, res) => {
    try {
      const { message } = req.body || {};
      if (typeof message !== 'string' || !message.trim()) {
        return res.status(400).json({ success: false, message: 'Pertanyaan tidak boleh kosong' });
      }
      if (message.length > 1000) {
        return res.status(400).json({ success: false, message: 'Pertanyaan terlalu panjang (maksimal 1000 karakter)' });
      }
      if (!process.env.GEMINI_API_KEY) return res.status(500).json({ success: false, message: 'GEMINI_API_KEY belum diisi' });

      const ai = new GoogleGenAI({ apiKey: process.env.GEMINI_API_KEY });
      const contextSOP = `
    Kamu adalah Asisten AI K3 Sistem Informasi Manajemen APAR Polinela.
    Role Pengguna Saat Ini: ${req.user.role} (${req.user.nama}).
    Sistem ini memantau APAR secara digital tanpa kertas (paperless).
    Jawab dengan ramah dan format poin tebal (**kata penting**).
    `;

      const response = await ai.models.generateContent({
        model: GEMINI_MODEL,
        contents: `${contextSOP}\n\nPertanyaan: ${message}`
      });

      res.json({ success: true, reply: response.text });
    } catch (err) {
      console.error('Chatbot error:', err);
      res.status(500).json({
        success: false,
        message: isProd ? 'Gagal memproses AI. Coba lagi nanti.' : 'Gagal memproses AI: ' + err.message
      });
    }
  }
);

// Endpoint /api/* yang tidak dikenal
app.use('/api', (req, res) => res.status(404).json({ success: false, message: 'Endpoint tidak ditemukan' }));

// ==================== MELAYANI FRONTEND (hasil `npm run build`) ====================

const distDir = process.env.FRONTEND_DIST || path.join(__dirname, '..', 'frontend-apar', 'dist');
if (fs.existsSync(path.join(distDir, 'index.html'))) {
  app.use(express.static(distDir, {
    setHeaders: (res, filePath) => {
      if (filePath.endsWith('index.html')) res.setHeader('Cache-Control', 'no-cache');
      else if (filePath.includes(`${path.sep}assets${path.sep}`)) res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    }
  }));
} else {
  console.warn(`Peringatan: frontend belum di-build (tidak ada ${distDir}). Hanya API yang aktif. Jalankan "npm run build" dulu.`);
  app.get('/', (req, res) => res.type('text').send('Backend APAR K3 berjalan, tetapi frontend belum di-build.'));
}

// Penanganan error terakhir (mis. JSON body rusak)
app.use((err, req, res, next) => {
  if (err.status && err.status < 500) {
    return res.status(err.status).json({ success: false, message: 'Request tidak valid' });
  }
  console.error(err);
  res.status(500).json({ success: false, message: 'Terjadi kesalahan pada server' });
});

io.on('connection', (socket) => console.log('Client connected:', socket.id));

server.listen(PORT, () => console.log(`Server running on port ${PORT} (${isProd ? 'production' : 'development'})`));

// Matikan server dengan rapi saat platform hosting mengirim sinyal berhenti
const shutdown = () => {
  io.close(() => process.exit(0));
  setTimeout(() => process.exit(0), 5000).unref();
};
process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);
