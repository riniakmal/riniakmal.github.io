# Catatan Keuangan

Pencatatan uang masuk/keluar, dan catatan (checklist atau tulisan bebas) untuk keluarga. React + Vite + Tailwind, backend Supabase.

## Peran

| Peran | Bisa apa |
|---|---|
| **Super Admin** (1 akun) | Mendaftarkan dan mengelola pengguna, melihat dan mengubah semua transaksi termasuk yang pribadi, melihat log aktivitas |
| **Admin** | Mengelola saldo awal, tabungan, dan pos anggaran. Tidak bisa melihat catatan pribadi orang lain |
| **Anggota** | Mencatat transaksi dan catatan |

Semua transaksi dan catatan baru terlihat oleh seluruh anggota. Catatan lama yang ditandai Pribadi tetap hanya terlihat oleh pemilik dan super admin.
Transaksi hanya bisa diubah pemiliknya atau super admin; catatan boleh diisi, dicentang, dan diubah siapa saja, tetapi hanya dihapus pembuatnya atau super admin.
Catatan yang disematkan tampil paling atas bagi semua anggota.

## Aktivitas

Menu **Aktivitas** (khusus super admin) menampilkan semua penambahan, perubahan, dan penghapusan di Transaksi, Catatan, Saldo awal, Tabungan, Anggaran, dan Pengguna.
Pencatatannya dilakukan trigger di database, jadi tidak bisa dilewati atau diubah dari aplikasi. Super admin bisa menghapus log;
setiap penghapusan meninggalkan satu baris baru berisi siapa yang menghapus dan berapa banyak. Login dan isi kata sandi tidak dicatat.

## Pasang di layar utama

Menu **Akun** punya kartu "Pasang aplikasi": tombol langsung di Chrome/Edge, atau langkah manual di iPhone. Aplikasi tetap
memerlukan internet; sengaja tanpa *service worker* supaya versi terbaru selalu yang terbuka.
Ikon PNG di `public/` dibuat dari `public/icon.svg`.

## Transaksi dan saldo

- Transaksi hanya berisi jenis, jumlah, keterangan (wajib), dan tanggal. Transaksi baru selalu Bersama.
- **Saldo awal** (menu Admin) adalah uang yang sudah ada sebelum mulai mencatat. Menambah saldo, tidak dihitung sebagai uang masuk.
  Isinya dua: **Uang tersedia** dan **Tabungan**.
- **Tabungan** (kartu di Dashboard): Setor memindahkan uang dari uang tersedia, Ambil mengembalikannya. Keduanya bukan uang masuk/keluar,
  jadi total uang tidak berubah. Database menolak setoran atau pengambilan yang melebihi uangnya.
- **Anggaran bulanan** (kartu di Dashboard): rencana per pos, tidak mengubah saldo. Uang keluar boleh diberi pos. Pos dan jumlahnya berlaku
  terus sampai diubah; perubahan mulai berlaku bulan berjalan, bulan lalu tidak berubah. Lewat anggaran hanya diperingatkan, dan sisa tidak dibawa.
- Tabel `wallets`, `transfers`, `categories`, dan `tasks` masih ada di database tetapi tidak punya menu. Transaksi baru otomatis memakai
  dompet bersama pertama ("Kas Keluarga") dan kategori "Lainnya".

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
