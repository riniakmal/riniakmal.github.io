# Catatan Keuangan

Pencatatan uang masuk/keluar, beberapa dompet, dan checklist tugas untuk keluarga. React + Vite + Tailwind, backend Supabase.

## Peran

| Peran | Bisa apa |
|---|---|
| **Super Admin** (1 akun) | Mendaftarkan dan mengelola pengguna, melihat dan mengubah semua transaksi termasuk yang pribadi |
| **Admin** | Mengelola kategori. Tidak bisa melihat catatan pribadi orang lain |
| **Anggota** | Mencatat transaksi dan tugas |

Tiap transaksi dan tugas bersifat **Bersama** (terlihat semua anggota) atau **Pribadi** (hanya pemilik dan super admin).
Transaksi bersama hanya bisa diubah pemiliknya atau super admin; tugas bersama boleh dicentang dan diubah siapa saja.

## Dompet

- Formulir transaksi hanya berisi jenis, jumlah, keterangan (wajib), dan tanggal. Transaksi baru selalu Bersama, masuk ke dompet
  bersama pertama ("Kas Keluarga") dengan kategori "Lainnya". Transfer antar dompet tidak dihitung sebagai uang masuk/keluar.
- Dompet **bersama** dipakai semua anggota, dan semua transaksinya terlihat bersama. Dompet **pribadi** hanya dipakai pemiliknya;
  transaksinya boleh ditandai Bersama atau Pribadi. Jenis ini tidak bisa diubah setelah dompet dibuat.
- Belanja Bersama yang dibayar dari dompet pribadi anggota lain tetap masuk pengeluaran keluarga, tetapi tidak mengurangi total saldo yang Anda lihat.
- Isi awal dompet dicatat di **Saldo awal** dompet, bukan sebagai uang masuk.

Memperbarui dari tahap 1: jalankan ulang seluruh `supabase/schema.sql` di SQL Editor. Transaksi lama masuk ke dompet
"Kas Keluarga" (bersama) atau "Dompet Pribadi" (pribadi).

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
