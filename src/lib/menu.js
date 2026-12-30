import { ArrowDownLeft, ArrowUpRight, CalendarClock, Goal, History, LayoutDashboard, NotebookPen, Settings, UserRound, Vault } from 'lucide-react'
import { assetUrl } from './settings.js'

/** Enam menu bergambar di Dashboard. Kunci = alamat halaman = nama berkas di public/menu. */
export const HOME_MENU = [
  ['pemasukan', 'Pemasukan', ArrowDownLeft],
  ['pengeluaran', 'Pengeluaran', ArrowUpRight],
  ['tabungan', 'Tabungan', Vault],
  ['bulan-depan', 'Bulan Depan', CalendarClock],
  ['target', 'Target', Goal],
  ['catatan', 'Catatan', NotebookPen],
]
/** Menu tetap: di HP tampil di bawah. */
export const MAIN_MENU = [
  ['dashboard', 'Dashboard', LayoutDashboard],
  ['admin', 'Admin', Settings],
  ['aktivitas', 'Aktivitas', History],
  ['akun', 'Akun', UserRound],
]
export const ROLE_LABEL = { user: 'Anggota', admin: 'Admin', super_admin: 'Super Admin' }
export const isAdmin = (role) => role !== 'user'
/** Admin untuk admin & super admin; Aktivitas dan Arsip khusus super admin. */
export const canOpen = (route, role) => (['aktivitas', 'arsip'].includes(route) ? role === 'super_admin' : route !== 'admin' || isAdmin(role))
export const menuIcon = (icons, key) => (icons[key] ? assetUrl(icons[key]) : `${import.meta.env.BASE_URL}menu/${key}.webp`)
