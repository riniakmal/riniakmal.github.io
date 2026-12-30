import { useEffect, useRef, useState } from 'react'
import { KeyRound, LogOut, UserRound } from 'lucide-react'
import { ROLE_LABEL } from '../lib/menu.js'
import { logout } from '../lib/settings.js'

const item = 'flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm font-medium focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500'

/** Avatar di kanan atas (HP) dengan pilihan Profil, Kata sandi, dan Keluar. */
export function AccountMenu({ profile }) {
  const [open, setOpen] = useState(false)
  const box = useRef(null)
  const toggle = useRef(null)
  useEffect(() => {
    if (!open) return
    const outside = (e) => { if (!box.current?.contains(e.target)) setOpen(false) }
    const escape = (e) => { if (e.key === 'Escape') { setOpen(false); toggle.current?.focus() } }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('keydown', escape)
    return () => { document.removeEventListener('pointerdown', outside); document.removeEventListener('keydown', escape) }
  }, [open])
  const close = () => setOpen(false)
  return (
    <div ref={box} className="relative shrink-0">
      <button ref={toggle} onClick={() => setOpen(!open)} aria-expanded={open} aria-label="Menu akun" className="-mr-1 flex h-11 w-11 items-center justify-center rounded-full focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
        <span className={`flex h-9 w-9 items-center justify-center rounded-full bg-sky-300 font-bold text-sky-950 ${open ? 'ring-2 ring-sky-500' : ''}`}>{(profile.full_name[0] || '?').toUpperCase()}</span>
      </button>
      {open && (
        <div className="absolute right-0 top-full mt-1.5 w-64 rounded-2xl border border-sky-100 bg-white p-1.5 shadow-xl shadow-sky-900/15">
          <div className="border-b border-sky-100 px-3 pb-2.5 pt-1.5">
            <p className="truncate text-sm font-semibold text-slate-900">{profile.full_name}</p>
            <p className="truncate text-xs text-slate-500">{profile.email}</p>
            <p className="mt-0.5 text-xs font-medium text-sky-800">{ROLE_LABEL[profile.role]}</p>
          </div>
          <a href="#/akun" onClick={close} className={`${item} mt-1.5 text-slate-700 hover:bg-sky-50`}><UserRound size={18} className="text-sky-600" /> Profil</a>
          <a href="#/akun/sandi" onClick={close} className={`${item} text-slate-700 hover:bg-sky-50`}><KeyRound size={18} className="text-sky-600" /> Kata sandi</a>
          <button onClick={logout} className={`${item} text-red-700 hover:bg-red-50`}><LogOut size={18} /> Keluar</button>
        </div>
      )}
    </div>
  )
}
