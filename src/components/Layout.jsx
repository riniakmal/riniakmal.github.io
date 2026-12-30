import { LogOut, Wallet } from 'lucide-react'
import { supabase } from '../lib/supabase.js'
import { HOME_MENU, MAIN_MENU, canOpen } from '../lib/menu.js'
import { assetUrl, forgetPhotos, useSettings } from '../lib/settings.js'
import { iconBtn } from './ui.jsx'

export const ROLE_LABEL = { user: 'Anggota', admin: 'Admin', super_admin: 'Super Admin' }

/** Ikon aplikasi dari pengaturan, atau dompet bila belum diganti. */
export function Logo({ className, size }) {
  const { logo } = useSettings()
  return logo ? <img src={assetUrl(logo)} alt="" className={`shrink-0 object-cover ${className}`} /> : <span className={`inline-flex shrink-0 items-center justify-center bg-sky-300 text-sky-950 ${className}`}><Wallet size={size} /></span>
}
/** Ikon dan nama aplikasi; ditekan = kembali ke Dashboard paling atas. */
const Brand = () => (
  <a href="#/dashboard" onClick={() => window.scrollTo(0, 0)} title="Ke Dashboard" className="flex min-w-0 items-center gap-2.5 rounded-xl focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
    <Logo className="h-10 w-10 rounded-xl" size={21} />
    <span className="min-w-0 break-words font-bold leading-tight text-sky-950">{useSettings().app_name}</span>
  </a>
)

export default function Layout({ route, profile, children }) {
  const main = MAIN_MENU.filter(([k]) => canOpen(k, profile.role))
  const side = [main[0], ...HOME_MENU, ...main.slice(1)]
  // Di HP, halaman di luar menu bawah ditandai sebagai bagian dari Dashboard (atau Admin untuk Arsip).
  const tab = main.some(([k]) => k === route) ? route : route === 'arsip' ? 'admin' : 'dashboard'
  const logout = () => { forgetPhotos(); supabase.auth.signOut({ scope: 'local' }) }
  return (
    <div className="min-h-dvh lg:pl-60">
      <aside className="fixed inset-y-0 left-0 hidden w-60 flex-col border-r border-sky-200 bg-sky-100 p-4 lg:flex">
        <Brand />
        <nav className="mt-7 flex-1 space-y-1 overflow-y-auto">
          {side.map(([k, label, Icon]) => (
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

      <main className="mx-auto max-w-6xl px-4 pb-[calc(5rem+env(safe-area-inset-bottom))] pt-5 lg:px-8 lg:pb-10 lg:pt-8">{children}</main>

      <nav className="fixed inset-x-0 bottom-0 z-20 flex border-t border-sky-200 bg-white pb-[env(safe-area-inset-bottom)] lg:hidden">
        {main.map(([k, label, Icon]) => (
          <a key={k} href={`#/${k}`} aria-current={tab === k ? 'page' : undefined} className={`flex flex-1 flex-col items-center gap-0.5 py-2 text-[11px] font-semibold ${tab === k ? 'text-sky-800' : 'text-slate-500'}`}>
            <span className={`rounded-full px-3.5 py-1 ${tab === k ? 'bg-sky-200' : ''}`}><Icon size={19} /></span>{label}
          </a>
        ))}
      </nav>
    </div>
  )
}
