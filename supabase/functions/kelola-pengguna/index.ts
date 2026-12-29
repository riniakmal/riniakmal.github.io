// Edge Function "kelola-pengguna": membuat akun & mereset kata sandi. Khusus super admin.
// Kunci rahasia hanya dipakai di server ini, tidak pernah dikirim ke browser.
import { createClient } from 'npm:@supabase/supabase-js@2'

const cors = {
  'Access-Control-Allow-Origin': '*',
  'Access-Control-Allow-Methods': 'POST, OPTIONS',
}

Deno.serve(async (req) => {
  const headers = {
    ...cors,
    'Access-Control-Allow-Headers':
      req.headers.get('Access-Control-Request-Headers') ?? 'authorization, x-client-info, apikey, content-type',
    'Content-Type': 'application/json',
  }
  if (req.method === 'OPTIONS') return new Response('ok', { headers })
  const reply = (status: number, body: unknown) => new Response(JSON.stringify(body), { status, headers })

  try {
    const admin = createClient(Deno.env.get('SUPABASE_URL')!, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!, {
      auth: { persistSession: false, autoRefreshToken: false },
    })

    // Pastikan pemanggil benar-benar super admin yang aktif.
    const token = (req.headers.get('Authorization') ?? '').replace(/^Bearer\s+/i, '')
    const { data: who, error: whoErr } = await admin.auth.getUser(token)
    if (whoErr || !who.user) return reply(401, { error: 'Sesi login berakhir. Silakan masuk kembali.' })
    const { data: me, error: meErr } = await admin.from('profiles').select('role, is_active').eq('id', who.user.id).maybeSingle()
    if (meErr) throw meErr
    if (!me?.is_active || me.role !== 'super_admin') return reply(403, { error: 'Khusus super admin.' })

    const body = await req.json()
    const password = String(body.password ?? '')
    if (password.length < 8 || password.length > 72) return reply(400, { error: 'Kata sandi harus 8–72 karakter.' })

    if (body.action === 'create') {
      const email = String(body.email ?? '').trim().toLowerCase()
      const fullName = String(body.full_name ?? '').trim().slice(0, 80)
      const role = body.role === 'admin' ? 'admin' : 'user'
      if (!email || !fullName) return reply(400, { error: 'Nama dan email wajib diisi.' })

      const { data, error } = await admin.auth.admin.createUser({
        email, password, email_confirm: true, user_metadata: { full_name: fullName },
      })
      if (error) return reply(400, { error: error.message })

      const { data: prof, error: upErr } = await admin.from('profiles')
        .update({ full_name: fullName, role, is_active: true }).eq('id', data.user.id).select('id').maybeSingle()
      if (upErr || !prof) {
        await admin.auth.admin.deleteUser(data.user.id) // jangan tinggalkan akun setengah jadi
        throw upErr ?? new Error('Profil gagal dibuat. Pastikan schema.sql sudah dijalankan.')
      }
      return reply(200, { id: data.user.id })
    }

    if (body.action === 'reset_password') {
      if (body.user_id === who.user.id) return reply(400, { error: 'Untuk akun sendiri, gunakan menu Akun.' })
      const { error } = await admin.auth.admin.updateUserById(String(body.user_id ?? ''), { password })
      if (error) return reply(400, { error: error.message })
      return reply(200, { ok: true })
    }

    return reply(400, { error: 'Aksi tidak dikenal.' })
  } catch (e) {
    console.error(e)
    return reply(500, { error: 'Terjadi kesalahan di server. Coba lagi.' })
  }
})
