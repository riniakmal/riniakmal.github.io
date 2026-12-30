# Catatan Keuangan

Pencatatan pemasukan, pengeluaran, tabungan, target, dan catatan untuk keluarga. React + Vite + Tailwind, backend Supabase.

## Peran

| Peran | Bisa apa |
|---|---|
| **Super Admin** (1 akun) | Semua hak admin, mengelola pengguna, melihat Aktivitas dan Arsip |
| **Admin** | Mengelola semua isian, target, tutup bulan, foto, ikon, dan nama aplikasi |
| **Anggota** | Mencatat pemasukan, pengeluaran (dan mengubah miliknya), serta catatan; melihat sisanya |

## Isian uang

- **Saldo** = Pemasukan - Pengeluaran. Tabungan, Bulan Depan, dan Target hanya pencatatan.
- **Tabungan** dibagi per jenis (mis. Uang, Emas). Jenis bersatuan gram juga mencatat beratnya. Jenis hanya bisa dihapus bila kosong.
- **Bulan Depan**: pemasukan yang baru dipakai bulan depan. Otomatis menjadi Pemasukan saat Tutup Bulan.
- **Tutup Bulan** (menu Admin): mengosongkan Pemasukan dan Pengeluaran, menyalin Bulan Depan ke Pemasukan, lalu mengosongkan Bulan Depan. Semua berhasil atau semua batal.
- Data yang dikosongkan masuk **Arsip** per bulan, lengkap dengan sisa saldonya, dan hanya bisa dilihat dan dihapus super admin.
- Semua perubahan dicatat trigger database di menu **Aktivitas** (khusus super admin). Menghapus log meninggalkan satu baris jejak.

## Pengaturan aplikasi

Foto Dashboard disimpan di bucket `photos` (hanya bisa dibuka setelah login). Ikon menu, ikon aplikasi, dan `manifest.json` di bucket `app-assets` (publik).
Ikon menu bawaan: Fluent Emoji, lisensi MIT (`public/menu/LICENSE.txt`).

## Pasang di layar utama

Menu **Akun** punya kartu "Pasang aplikasi": tombol langsung di Chrome/Edge, atau langkah manual di iPhone. Aplikasi tetap
memerlukan internet; sengaja tanpa *service worker* supaya versi terbaru selalu yang terbuka.
Ikon PNG di `public/` dibuat dari `public/icon.svg`.

Setiap kali `supabase/schema.sql` berubah, jalankan ulang seluruh isinya di SQL Editor. Aman dijalankan berulang.

## Pemasangan Supabase (sekali saja)

1. Buat project baru di [supabase.com](https://supabase.com/dashboard).
2. **SQL Editor** → tempel seluruh isi `supabase/schema.sql` → **Run**.
3. **Authentication → Sign In / Providers** → matikan **Allow new users to sign up**.
4. **Authentication → Users → Add user → Create new user**: isi email dan kata sandi Anda, centang **Auto Confirm User**.
   Akun pertama ini otomatis menjadi super admin.
5. **Edge Functions → Deploy a new function → Via Editor**: beri nama `kelola-pengguna`, tempel isi
   `supabase/functions/kelola-pengguna/index.ts`, lalu **Deploy**. Di pengaturan fungsi itu, matikan
   **Verify JWT** (fungsi memeriksa sendiri bahwa pemanggilnya super admin).
6. **Project Settings → API Keys**: salin Project URL dan *publishable key* ke `src/lib/supabase.js`.
   Jangan pernah memakai *secret* / *service_role key* di sana.

Bila super admin lupa kata sandi, ganti lewat Supabase Dashboard → Authentication → Users.

## Menjalankan

```bash
npm install
npm run dev
npm run build
```

`.github/workflows/deploy.yml` akan memasang aplikasi ke GitHub Pages setiap push ke `main`
(aktifkan dulu di repo: Settings → Pages → Source: GitHub Actions).
