import { createClient } from '@supabase/supabase-js'

// Isi dua nilai ini dari Supabase → Project Settings → API Keys.
// Keduanya memang boleh publik; data dijaga oleh RLS di database.
// JANGAN pernah menaruh secret / service_role key di sini.
const SUPABASE_URL = 'https://pkcxvcytkjccfcxulpmd.supabase.co'
const SUPABASE_PUBLISHABLE_KEY = 'sb_publishable_bjazHyc2NZZGwoC5uCbFHQ_jIAhBKWr'

const url = import.meta.env.VITE_SUPABASE_URL || SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || SUPABASE_PUBLISHABLE_KEY

export const supabase = url && key
  ? createClient(url, key, { auth: { storageKey: 'catatan-keuangan.auth' } })
  : null

const MESSAGES = [
  [/invalid login credentials/i, 'Email atau kata sandi salah.'],
  [/already (been )?registered/i, 'Email ini sudah terdaftar.'],
  [/password.*(weak|pwned|leaked)/i, 'Kata sandi terlalu lemah atau pernah bocor. Gunakan yang lain.'],
  [/should be different|same_password/i, 'Kata sandi baru harus berbeda dari yang lama.'],
  [/rate limit|too many requests|security purposes/i, 'Terlalu banyak percobaan. Tunggu sebentar lalu coba lagi.'],
  [/validate email|invalid email|email address .* is invalid/i, 'Format email tidak valid.'],
  [/failed to send a request to the edge function/i, 'Fungsi "kelola-pengguna" belum bisa dihubungi. Pastikan sudah dipasang di Supabase.'],
  [/failed to fetch|network|load failed/i, 'Tidak dapat terhubung ke server. Periksa koneksi internet Anda.'],
  [/jwt expired|invalid jwt|refresh token/i, 'Sesi login berakhir. Silakan masuk kembali.'],
  [/categories_kind_name_key/i, 'Kategori dengan nama itu sudah ada.'],
  [/schema cache/i, 'Database belum diperbarui. Jalankan ulang supabase/schema.sql di Supabase.'],
  [/row-level security|permission denied/i, 'Anda tidak memiliki izin untuk melakukan ini.'],
]

/** Pesan galat berbahasa Indonesia. */
export function errMsg(e) {
  const raw = String(e?.message || e || 'Terjadi kesalahan.')
  return MESSAGES.find(([re]) => re.test(raw))?.[1] ?? raw
}

/** Menjalankan kueri/RPC Supabase; melempar galat bila gagal. */
export async function run(query) {
  const { data, error, count } = await query
  if (error) throw error
  return count == null ? data : { rows: data, count }
}

/** Pola ilike "mengandung kata ini"; tanda khusus di dalamnya dicari apa adanya. */
export const likePattern = (term) => `%${term.replace(/[\\%_]/g, '\\$&')}%`
/** Filter .or(): kata ada di salah satu kolom. Dikutip supaya koma dan kurung aman. */
export const anyColumnLike = (columns, term) => {
  const quoted = `"${likePattern(term).replace(/[\\"]/g, '\\$&')}"`
  return columns.map((c) => `${c}.ilike.${quoted}`).join(',')
}

/** Mengambil semua baris; server membatasi 1.000 baris per permintaan. `build` harus memakai urutan yang pasti. */
export async function fetchAll(build) {
  const all = []
  for (let from = 0; ; from += 1000) {
    const part = await run(build().range(from, from + 999))
    all.push(...part)
    if (part.length < 1000) return all
  }
}

/** Memanggil Edge Function khusus super admin. */
export async function manageUser(body) {
  const { data, error } = await supabase.functions.invoke('kelola-pengguna', { body })
  if (!error) return data
  const detail = await error.context?.json?.().catch(() => null)
  throw new Error(detail?.error || detail?.message || error.message)
}
