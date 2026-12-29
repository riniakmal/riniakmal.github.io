import { useCallback, useEffect, useRef, useState } from 'react'
import { errMsg } from './supabase.js'

/**
 * Memuat data saat `deps` berubah. Data lama tetap tampil selama memuat ulang,
 * dan jawaban yang datang terlambat dari permintaan lama diabaikan.
 */
export function useQuery(fn, deps) {
  const [state, setState] = useState({ data: null, error: '', loading: true })
  const latest = useRef(0)
  // eslint-disable-next-line react-hooks/exhaustive-deps
  const load = useCallback(async () => {
    const id = ++latest.current
    setState((s) => ({ ...s, loading: true }))
    try {
      const data = await fn()
      if (id === latest.current) setState({ data, error: '', loading: false })
    } catch (e) {
      if (id === latest.current) setState((s) => ({ ...s, error: errMsg(e), loading: false }))
    }
  }, deps)
  useEffect(() => { load(); return () => { latest.current++ } }, [load])
  /** Mengubah data di layar tanpa memuat ulang; permintaan yang masih berjalan diabaikan. */
  const mutate = (change) => {
    latest.current++
    setState((s) => ({ ...s, data: change(s.data), loading: false }))
  }
  return { ...state, reload: load, mutate }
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
