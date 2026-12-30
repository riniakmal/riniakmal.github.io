import { useCallback, useEffect, useState } from 'react'
import { LogOut } from 'lucide-react'
import { run, supabase } from './lib/supabase.js'
import { useQuery, useRoute } from './lib/hooks.js'
import { HeartLoader, Notice, Toast, btn } from './components/ui.jsx'
import { canOpen } from './lib/menu.js'
import { loadSettings } from './lib/settings.js'
import Layout from './components/Layout.jsx'
import LoginPage from './pages/LoginPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import EntriesPage from './pages/EntriesPage.jsx'
import SavingsPage from './pages/SavingsPage.jsx'
import TargetsPage from './pages/TargetsPage.jsx'
import NotesPage from './pages/NotesPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import ArchivePage from './pages/ArchivePage.jsx'
import ActivityPage from './pages/ActivityPage.jsx'
import AccountPage from './pages/AccountPage.jsx'

const Center = ({ children }) => <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-4 text-sky-700">{children}</div>

const PAGES = {
  dashboard: [DashboardPage], pemasukan: [EntriesPage, { kind: 'in' }], pengeluaran: [EntriesPage, { kind: 'out' }], tabungan: [SavingsPage], 'bulan-depan': [EntriesPage, { kind: 'next' }],
  target: [TargetsPage], catatan: [NotesPage], admin: [AdminPage], arsip: [ArchivePage], aktivitas: [ActivityPage], akun: [AccountPage],
}

function SignedIn({ userId }) {
  const [route, part] = useRoute().split('/') // mis. akun/sandi
  const [toast, setToast] = useState(null)
  const notify = useCallback((text, tone) => setToast({ text, tone }), [])
  const closeToast = useCallback(() => setToast(null), [])

  const base = useQuery(async () => {
    const profile = await run(supabase.from('profiles').select('*').eq('id', userId).maybeSingle())
    if (!profile) throw new Error('Profil akun tidak ditemukan. Pastikan supabase/schema.sql sudah dijalankan.')
    if (!profile.is_active) throw new Error('Akun Anda tidak aktif. Hubungi super admin.')
    const [members] = await Promise.all([run(supabase.from('profiles').select('*').order('created_at')), loadSettings(true)])
    return { profile, members }
  }, [userId])

  if (!base.data) {
    return (
      <Center>
        {base.error ? (
          <>
            <Notice>{base.error}</Notice>
            <div className="flex gap-2">
              <button className={btn.secondary} onClick={() => supabase.auth.signOut({ scope: 'local' })}><LogOut size={16} /> Keluar</button>
              <button className={btn.primary} onClick={base.reload}>Coba lagi</button>
            </div>
          </>
        ) : <HeartLoader />}
      </Center>
    )
  }

  const allowed = PAGES[route] && canOpen(route, base.data.profile.role)
  const current = allowed ? route : 'dashboard'
  const [Page, props] = PAGES[current]
  return (
    <Layout route={current} profile={base.data.profile}>
      <Page key={current} {...props} {...base.data} part={part} reloadBase={base.reload} notify={notify} />
      <Toast toast={toast} onClose={closeToast} />
    </Layout>
  )
}

export default function App() {
  const [userId, setUserId] = useState(undefined) // undefined = sedang memeriksa sesi

  useEffect(() => {
    if (!supabase) return
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id ?? null))
    return () => data.subscription.unsubscribe()
  }, [])

  // Nama dan ikon di halaman login; bila gagal dimuat, yang tersimpan di perangkat tetap dipakai.
  useEffect(() => { if (userId === null) loadSettings(false).catch(() => {}) }, [userId])

  if (!supabase) return <Center><Notice>Supabase belum tersambung. Isi URL dan publishable key di src/lib/supabase.js (langkahnya ada di README.md).</Notice></Center>
  if (userId === undefined) return <Center><HeartLoader /></Center>
  return userId ? <SignedIn key={userId} userId={userId} /> : <LoginPage />
}
