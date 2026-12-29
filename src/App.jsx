import { useCallback, useEffect, useState } from 'react'
import { LogOut } from 'lucide-react'
import { run, supabase } from './lib/supabase.js'
import { useQuery, useRoute } from './lib/hooks.js'
import { Notice, Spinner, Toast, btn } from './components/ui.jsx'
import Layout, { canOpen } from './components/Layout.jsx'
import LoginPage from './pages/LoginPage.jsx'
import DashboardPage from './pages/DashboardPage.jsx'
import TransactionsPage from './pages/TransactionsPage.jsx'
import NotesPage from './pages/NotesPage.jsx'
import AdminPage from './pages/AdminPage.jsx'
import ActivityPage from './pages/ActivityPage.jsx'
import AccountPage from './pages/AccountPage.jsx'

const Center = ({ children }) => <div className="mx-auto flex min-h-dvh max-w-md flex-col items-center justify-center gap-4 p-4 text-sky-700">{children}</div>

const PAGES = { dashboard: DashboardPage, transaksi: TransactionsPage, catatan: NotesPage, admin: AdminPage, aktivitas: ActivityPage, akun: AccountPage }

function SignedIn({ userId }) {
  const route = useRoute()
  const [toast, setToast] = useState(null)
  const notify = useCallback((text, tone) => setToast({ text, tone }), [])
  const closeToast = useCallback(() => setToast(null), [])

  const base = useQuery(async () => {
    const profile = await run(supabase.from('profiles').select('*').eq('id', userId).maybeSingle())
    if (!profile) throw new Error('Profil akun tidak ditemukan. Pastikan supabase/schema.sql sudah dijalankan.')
    if (!profile.is_active) throw new Error('Akun Anda tidak aktif. Hubungi super admin.')
    const [categories, members, wallets] = await Promise.all([
      run(supabase.from('categories').select('*').order('name')),
      run(supabase.from('profiles').select('*').order('created_at')),
      run(supabase.from('wallets').select('*').order('is_shared', { ascending: false }).order('id')),
    ])
    return { profile, categories, members, wallets }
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
        ) : <Spinner size={32} />}
      </Center>
    )
  }

  const allowed = PAGES[route] && canOpen(route, base.data.profile.role)
  const current = allowed ? route : 'dashboard'
  const Page = PAGES[current]
  return (
    <Layout route={current} profile={base.data.profile}>
      <Page {...base.data} reloadBase={base.reload} notify={notify} />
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

  if (!supabase) return <Center><Notice>Supabase belum tersambung. Isi URL dan publishable key di src/lib/supabase.js (langkahnya ada di README.md).</Notice></Center>
  if (userId === undefined) return <Center><Spinner size={32} /></Center>
  return userId ? <SignedIn key={userId} userId={userId} /> : <LoginPage />
}
