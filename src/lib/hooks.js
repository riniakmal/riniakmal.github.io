import { useCallback, useEffect, useRef, useState, useSyncExternalStore } from 'react'
import { errMsg, supabase } from './supabase.js'

/**
 * Memuat data saat `deps` berubah. Data lama tetap tampil selama memuat ulang,
 * dan jawaban yang datang terlambat dari permintaan lama diabaikan.
 */
export function useQuery(fn, deps) {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const latest = useRef(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async (silent = false) => {
    const id = ++latest.current
    if (!silent) setState((s) => ({ ...s, loading: true }))
    try {
      const data = await fn()
      if (id === latest.current) setState({ data, error: '', loading: false })
    } catch (e) {
      if (id === latest.current && !silent) setState((s) => ({ ...s, error: errMsg(e), loading: false }))
    }
  }, deps)
  useEffect(() => { load(); return () => { latest.current++ } }, [load])
  /** Mengubah data di layar tanpa memuat ulang; permintaan yang masih berjalan diabaikan. */
  const mutate = (change) => {
    latest.current++
    setState((s) => ({ ...s, data: change(s.data), loading: false }))
  }
  const reload = useCallback(() => load(), [load])
  /** Memuat ulang diam-diam: tanpa tanda memuat, dan kegagalan tidak mengganggu layar. */
  const refresh = useCallback(() => load(true), [load])
  return { ...state, reload, refresh, mutate }
}

/** Apakah layar memenuhi media query, mis. '(min-width: 768px)'. */
export function useMedia(media) {
  return useSyncExternalStore((onChange) => {
    const list = window.matchMedia(media)
    list.addEventListener('change', onChange)
    return () => list.removeEventListener('change', onChange)
  }, () => window.matchMedia(media).matches)
}

let channelNo = 0
/**
 * Memanggil `onChange` saat isi `tables` diubah dari perangkat mana pun, juga saat sambungan
 * pulih atau aplikasi dibuka lagi (perubahan selama HP tidur tidak dikirim ulang server).
 */
export function useLiveTables(tables, onChange) {
  const callback = useRef(onChange)
  useEffect(() => { callback.current = onChange })
  const key = tables.join(',')
  useEffect(() => {
    let timer
    const ping = () => { clearTimeout(timer); timer = setTimeout(() => callback.current(), 250) }
    const onVisible = () => { if (document.visibilityState === 'visible') ping() }
    const channel = supabase.channel(`live-${++channelNo}`)
    for (const table of key.split(',')) channel.on('postgres_changes', { event: '*', schema: 'public', table }, ping)
    channel.subscribe((status) => { if (status === 'SUBSCRIBED') ping() })
    document.addEventListener('visibilitychange', onVisible)
    return () => {
      clearTimeout(timer)
      document.removeEventListener('visibilitychange', onVisible)
      supabase.removeChannel(channel)
    }
  }, [key])
}

/** Alamat halaman berbasis hash, mis. #/transaksi. */
export function useRoute() {
  const read = () => window.location.hash.replace(/^#\/?/, '') || 'dashboard'
  const [route, setRoute] = useState(read)
  useEffect(() => {
    const on = () => { setRoute(read()); window.scrollTo(0, 0) }
    window.addEventListener('hashchange', on)
    return () => window.removeEventListener('hashchange', on)
  }, [])
  return route
}
