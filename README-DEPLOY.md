# Panduan Deploy — Monitoring APAR K3

Proyek ini di-deploy sebagai **satu layanan**: backend Node.js (Express + Socket.IO) yang sekaligus
melayani hasil build frontend React. Jadi cukup satu server, satu alamat, dan tidak perlu mengatur CORS.

```
Browser ──► Server Node.js ──┬─ /            → website (hasil build Vite)
                             ├─ /api/*       → API (login, APAR, log, chatbot)
                             ├─ /socket.io   → peringatan realtime
                             └─ /healthz     → pengecekan server hidup
```

## Variabel lingkungan (environment variables)

| Nama | Wajib | Keterangan |
|---|---|---|
| `NODE_ENV` | ya | Isi `production` di server. |
| `JWT_SECRET` | **ya** | String acak panjang. Server menolak start di production jika kosong. Buat dengan `node -e "console.log(require('crypto').randomBytes(48).toString('hex'))"` |
| `GEMINI_API_KEY` | untuk chatbot | Dari https://aistudio.google.com/apikey |
| `GEMINI_MODEL` | tidak | Bawaan `gemini-3.8-flash`. |
| `ADMIN_PASSWORD`, `PETUGAS_PASSWORD`, `PIMPINAN_PASSWORD` | disarankan | Bawaan `123`. **Ganti di server publik.** |
| `PORT` | tidak | Biasanya diisi otomatis oleh platform. |
| `CORS_ORIGIN` | tidak | Hanya jika frontend di domain terpisah. |

## Opsi A — Render (paling mudah, ada paket gratis)

1. Upload folder proyek ini ke repository GitHub (file `.gitignore` sudah mencegah `node_modules` dan `.env` ikut terunggah).
2. Di Render: **New → Blueprint**, pilih repository tersebut. Render membaca `render.yaml` otomatis.
3. Saat diminta, isi `GEMINI_API_KEY` dan password akun demo. `JWT_SECRET` dibuat otomatis.
4. Tunggu build selesai, lalu buka alamat `https://nama-layanan.onrender.com`.

Tanpa Blueprint (manual): buat **Web Service**, Build Command `npm run build`, Start Command `npm start`,
lalu isi environment variable di atas.

## Opsi B — Docker (VPS, Railway, Fly.io, dll.)

```bash
docker build -t apar-k3 .
docker run -d -p 80:5000 --restart unless-stopped \
  -e JWT_SECRET=isi-string-acak \
  -e GEMINI_API_KEY=isi-api-key \
  -e ADMIN_PASSWORD=... -e PETUGAS_PASSWORD=... -e PIMPINAN_PASSWORD=... \
  apar-k3
```

Untuk HTTPS di VPS, taruh Nginx atau Caddy di depan container dan teruskan juga koneksi WebSocket (`/socket.io`).
Railway dan Fly.io akan mendeteksi `Dockerfile` secara otomatis.

> **Tidak cocok** untuk Vercel/Netlify (serverless): server ini memakai koneksi WebSocket yang terus terbuka.

## Menjalankan di komputer sendiri

Pengembangan (dua terminal):

```bash
# Terminal 1
cd backend-apar && npm install
cp .env.example .env        # lalu isi GEMINI_API_KEY
npm run dev

# Terminal 2
cd frontend-apar && npm install
npm run dev                 # buka http://localhost:5173
```

Uji tampilan produksi (satu server):

```bash
npm run build
NODE_ENV=production JWT_SECRET=coba-saja npm start     # buka http://localhost:5000
```

## Yang perlu Anda ketahui

- **Data belum disimpan di database.** Daftar APAR dan log inspeksi ada di memori server, jadi
  **kembali ke data awal setiap server restart atau redeploy** (di paket gratis Render, server juga
  "tidur" saat sepi lalu restart). Untuk pemakaian sungguhan, data perlu dipindah ke database (MySQL/PostgreSQL).
- **Akun demo.** Halaman login menampilkan hint `password: 123`. Jika Anda mengganti password lewat
  environment variable, ubah juga teks hint di `frontend-apar/src/login.jsx`.
- **Jangan masukkan `.env` atau API key ke Git.** Jika key pernah terunggah ke tempat publik, buat ulang di Google AI Studio.
- Setelah redeploy dengan `JWT_SECRET` baru, token lama tidak berlaku; aplikasi otomatis mengembalikan pengguna ke halaman login.

## Jika ada masalah

| Gejala | Penyebab umum |
|---|---|
| Server langsung berhenti, log berisi `FATAL: JWT_SECRET belum di-set` | Isi `JWT_SECRET` di environment variable. |
| Halaman tampil teks "frontend belum di-build" | `npm run build` belum berjalan. Pastikan Build Command diisi. |
| Chatbot membalas "GEMINI_API_KEY belum diisi" | Isi `GEMINI_API_KEY`. |
| Chatbot gagal padahal key diisi | Periksa log server; pastikan nama model di `GEMINI_MODEL` valid dan key aktif. |
| Badge "Realtime terputus" | Reverse proxy belum meneruskan WebSocket di `/socket.io`. |
