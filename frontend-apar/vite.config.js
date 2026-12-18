import { defineConfig } from 'vite';

// Hanya dipakai saat `npm run dev`: request /api dan /socket.io diteruskan ke backend lokal,
// sehingga frontend tidak perlu menulis alamat server secara manual.
export default defineConfig({
  server: {
    proxy: {
      '/api': 'http://localhost:5000',
      '/socket.io': { target: 'http://localhost:5000', ws: true },
    },
  },
});
