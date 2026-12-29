import { useSyncExternalStore } from 'react'
import { useMedia } from './hooks.js'

// Browser mengirim beforeinstallprompt sekali, tak lama setelah halaman dibuka, jadi ditangkap sebelum React tampil.
let prompt = null
let installed = false
const listeners = new Set()
const set = (nextPrompt, nextInstalled) => {
  prompt = nextPrompt
  installed = nextInstalled
  listeners.forEach((fn) => fn())
}
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); set(e, false) })
window.addEventListener('appinstalled', () => set(null, true))

const subscribe = (fn) => { listeners.add(fn); return () => listeners.delete(fn) }

// iPad modern menyamar sebagai Mac, tetapi punya layar sentuh.
const isApple = /iphone|ipad|ipod/i.test(navigator.userAgent) || (/macintosh/i.test(navigator.userAgent) && navigator.maxTouchPoints > 1)

const install = async () => {
  const e = prompt
  set(null, installed) // hanya bisa dipakai sekali; browser mengirim yang baru bila dibatalkan
  await e.prompt()
}

/** `opened`: sedang dibuka sebagai aplikasi. `install`: null bila browser tidak menyediakan tombol pasang. */
export function useInstall() {
  const standalone = useMedia('(display-mode: standalone)')
  const canPrompt = useSyncExternalStore(subscribe, () => prompt !== null)
  const justInstalled = useSyncExternalStore(subscribe, () => installed)
  return { opened: standalone || navigator.standalone === true, installed: justInstalled, install: canPrompt ? install : null, isApple }
}
