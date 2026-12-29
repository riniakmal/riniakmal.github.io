import { ArrowLeftRight, History, LayoutDashboard, LogOut, NotebookPen, ShieldCheck, UserRound, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { iconBtn } from './ui.jsx'

export const ROLE_LABEL = { user: 'Anggota', admin: 'Admin', super_admin: 'Super Admin' }

const MENU = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['transaksi', 'Transaksi', ArrowLeftRight],
  ['catatan', 'Catatan', NotebookPen],
  ['admin', 'Admin', ShieldCheck],
  ['aktivitas', 'Aktivitas', History],
  ['akun', 'Akun', UserRound],
]
/** Menu Admin untuk admin & super admin, Aktivitas khusus super admin. */
export const canOpen = (route, role) => (route === 'aktivitas' ? role === 'super_admin' : route !== 'admin' || role !== 'user')

const Brand = () => (
  <div className="flex items-center gap-2.5">
    <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-sky-300 text-sky-950"><Wallet size={21} /></span>
    <span className="font-bold leading-tight text-sky-950">Catatan Keuangan</span>
  </div>
)

export default function Layout({ route, profile, children }) {
  const menu = MENU.filter(([k]) => canOpen(k, profile.role))
  const logout = () => supabase.auth.signOut({ scope: 'local' })
  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-sky-200 bg-sky-100 p-4 lg:flex">
        <Brand />
        <nav className="mt-7 flex-1 space-y-1">
          {menu.map(([k, label, Icon]) => (
            <a key={k} href={`#/${k}`} aria-current={route === k ? 'page' : undefined}
              className={`flex items-center gap-3 rounded-xl px-3 py-2.5 text-sm font-semibold transition ${route === k ? 'bg-white text-sky-900 shadow-sm' : 'text-sky-900/80 hover:bg-sky-200/70'}`}>
              <Icon size={19} className="text-sky-600" /> {label}
            </a>
          ))}
        </nav>
        <div className="flex items-center gap-2 border-t border-sky-200 pt-4">
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-semibold text-sky-950">{profile.full_name}</p>
            <p className="text-xs text-sky-900/70">{ROLE_LABEL[profile.role]}</p>
          </div>
          <button onClick={logout} className={iconBtn} aria-label="Keluar" title="Keluar"><LogOut size={18} /></button>
        </div>
      </aside>

      <header className="sticky top-0 z-20 flex items-center justify-between border-b border-sky-200 bg-sky-100 px-4 py-2.5 lg:hidden">
        <Brand />
        <button onClick={logout} className={iconBtn} aria-label="Keluar"><LogOut size={18} /></button>
      </header>

      <main className="mx-auto max-w-6xl px-4 pb-28 pt-5 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-sky-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {menu.map(([k, label, Icon]) => (
          <a key={k} href={`#/${k}`} aria-current={route === k ? 'page' : undefined} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${route === k ? 'text-sky-800' : 'text-slate-500'}`}>
            <span className={`rounded-full px-3.5 py-1 ${route === k ? 'bg-sky-200' : ''}`}><Icon size={19} /></span>{label}
          </a>
        ))}
      </nav>
    </div>
  )
}
