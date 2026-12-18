// Alamat backend.
// - Default (kosong)  : request dikirim ke domain yang sama dengan website
//                       (cocok saat backend yang melayani website, atau saat dev lewat proxy Vite).
// - VITE_API_URL=...  : isi hanya jika frontend dan backend di-host terpisah.
export const API_URL = (import.meta.env.VITE_API_URL || '').replace(/\/+$/, '');
