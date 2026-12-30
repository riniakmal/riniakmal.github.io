import { useSyncExternalStore } from 'react'
import { run, supabase } from './supabase.js'

// Pengaturan aplikasi (nama, ikon, foto). Salinannya disimpan di perangkat supaya nama dan ikon tidak berkedip saat dibuka.
const CACHE = 'catatan-keuangan.pengaturan'
export const DEFAULT_NAME = 'Catatan Keuangan'
const DEFAULTS = { app_name: DEFAULT_NAME, logo: null, icons: {}, photos: [] }
const MANIFEST = 'manifest.json'

const readCache = () => { try { return { ...DEFAULTS, ...JSON.parse(localStorage.getItem(CACHE)) } } catch { return DEFAULTS } }
let current = readCache()
const listeners = new Set()

export const assetUrl = (path) => supabase.storage.from('app-assets').getPublicUrl(path).data.publicUrl
const setHref = (rel, href) => document.querySelector(`link[rel="${rel}"]`)?.setAttribute('href', href)

/** Judul tab, ikon tab, dan data pemasangan di layar utama mengikuti pengaturan. */
function applyToPage({ app_name, logo }) {
  document.title = app_name
  if (app_name !== DEFAULT_NAME) document.querySelector('meta[name="apple-mobile-web-app-title"]')?.setAttribute('content', app_name)
  if (logo) {
    document.querySelector('link[rel="icon"]')?.removeAttribute('type')
    setHref('icon', assetUrl(logo))
    setHref('apple-touch-icon', assetUrl(logo))
  }
  if (logo || app_name !== DEFAULT_NAME) setHref('manifest', assetUrl(MANIFEST))
}

export function setSettings(next) {
  current = { ...current, ...next }
  try { localStorage.setItem(CACHE, JSON.stringify(current)) } catch { /* penyimpanan browser dimatikan */ }
  applyToPage(current)
  listeners.forEach((fn) => fn())
}
/** Sebelum login hanya nama dan ikon aplikasi yang boleh dibaca. */
export const loadSettings = async (signedIn) => setSettings(await run(supabase.from('app_settings').select(signedIn ? 'app_name,logo,icons,photos' : 'app_name,logo').single()))
export const saveSettings = async (patch) => setSettings(await run(supabase.from('app_settings').update(patch).eq('id', true).select('app_name,logo,icons,photos').single()))
export const useSettings = () => useSyncExternalStore((fn) => { listeners.add(fn); return () => listeners.delete(fn) }, () => current)

export async function upload(bucket, blob, name) {
  const path = name ?? `${crypto.randomUUID()}.${blob.type.split('/')[1]}`
  await run(supabase.storage.from(bucket).upload(path, blob, { contentType: blob.type, upsert: Boolean(name), cacheControl: name ? '60' : '31536000' }))
  return path
}
/** Berkas lama yang gagal dihapus tidak mengganggu, jadi kegagalannya diabaikan. */
export const discard = (bucket, path) => path && supabase.storage.from(bucket).remove([path]).catch(() => {})

/** Berkas pemasangan aplikasi untuk Android/laptop; alamatnya tetap supaya aplikasi yang terpasang bisa ikut diperbarui. */
export async function saveIdentity(app_name, logo) {
  const home = new URL('./', window.location.href).href
  const icon = (file, size, purpose = 'any') => ({ src: file.startsWith('http') ? file : home + file, sizes: `${size}x${size}`, type: 'image/png', purpose })
  const manifest = {
    id: home, name: app_name, short_name: app_name, lang: 'id', start_url: home, scope: home, display: 'standalone', background_color: '#f0f9ff', theme_color: '#e0f2fe',
    icons: logo ? [icon(assetUrl(logo), 512)] : [icon('icon-192.png', 192), icon('icon-512.png', 512), icon('icon-maskable-512.png', 512, 'maskable')],
  }
  await upload('app-assets', new Blob([JSON.stringify(manifest)], { type: 'application/json' }), MANIFEST)
  await saveSettings({ app_name, logo })
}

const LINKS = 'catatan-keuangan.foto'
const WEEK = 7 * 24 * 3600
/** Alamat foto berlaku 7 hari dan dipakai ulang, supaya foto yang sama tidak diunduh terus. */
export async function photoUrls(paths) {
  let known = {}
  try { known = JSON.parse(localStorage.getItem(LINKS)) ?? {} } catch { /* abaikan */ }
  const fresh = (p) => known[p]?.until > Date.now() + 3600e3
  const missing = paths.filter((p) => !fresh(p))
  if (missing.length) {
    for (const r of await run(supabase.storage.from('photos').createSignedUrls(missing, WEEK))) if (r.signedUrl) known[r.path] = { url: r.signedUrl, until: Date.now() + WEEK * 1000 }
  }
  known = Object.fromEntries(paths.filter((p) => known[p]).map((p) => [p, known[p]]))
  try { localStorage.setItem(LINKS, JSON.stringify(known)) } catch { /* abaikan */ }
  return paths.filter((p) => known[p]).map((p) => ({ path: p, url: known[p].url }))
}
/** Keluar dari perangkat ini saja; alamat foto yang tersimpan ikut dihapus. */
export function logout() {
  try { localStorage.removeItem(LINKS) } catch { /* abaikan */ }
  return supabase.auth.signOut({ scope: 'local' })
}

applyToPage(current)
