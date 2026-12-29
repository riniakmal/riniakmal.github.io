import { useState } from 'react'
import { ChevronLeft, ChevronRight, History, Pencil, Plus, Trash2 } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { formatDateTime } from '../lib/format.js'
import { Empty, Field, PageHeader, QueryView, btn, card, inputCls } from '../components/ui.jsx'

const PAGE_SIZE = 25
const AREAS = { transaksi: 'Transaksi', catatan: 'Catatan', saldo_awal: 'Saldo awal', pengguna: 'Pengguna' }
const ACTIONS = {
  insert: ['Tambah', Plus, 'bg-emerald-50 text-emerald-700'],
  update: ['Ubah', Pencil, 'bg-sky-100 text-sky-800'],
  delete: ['Hapus', Trash2, 'bg-rose-50 text-rose-700'],
}

function Row({ log }) {
  const [label, Icon, tone] = ACTIONS[log.action]
  return (
    <li className="flex gap-3 px-4 py-3">
      <span className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${tone}`} role="img" aria-label={label} title={label}><Icon size={17} /></span>
      <div className="min-w-0 flex-1">
        <p className="break-words text-sm font-semibold text-slate-900">{log.description}</p>
        {log.detail && <p className="mt-0.5 break-words text-sm text-slate-600">{log.detail}</p>}
        <p className="mt-1 text-xs text-slate-500">{formatDateTime(log.created_at)} • {log.actor_name || 'Sistem'} • {AREAS[log.area]}</p>
      </div>
    </li>
  )
}

/** Log semua penambahan, perubahan, dan penghapusan. Dicatat oleh trigger di database; khusus super admin. */
export default function ActivityPage({ members }) {
  const [f, setF] = useState({ from: '', to: '', area: '', actor: '' })
  const [page, setPage] = useState(0)
  const set = (patch) => { setF((v) => ({ ...v, ...patch })); setPage(0) }

  const query = useQuery(() => {
    let q = supabase.from('activity_logs').select('id,created_at,actor_name,area,action,description,detail', { count: 'exact' })
    // Batas hari memakai jam setempat, bukan UTC.
    if (f.from) q = q.gte('created_at', new Date(`${f.from}T00:00:00`).toISOString())
    if (f.to) q = q.lte('created_at', new Date(`${f.to}T23:59:59.999`).toISOString())
    if (f.area) q = q.eq('area', f.area)
    if (f.actor) q = q.eq('actor_id', f.actor)
    return run(q.order('created_at', { ascending: false }).order('id', { ascending: false }).range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1))
  }, [f, page])

  return (
    <>
      <PageHeader title="Aktivitas" sub="Semua yang ditambah, diubah, dan dihapus" />
      <div className={`${card} mb-4 grid grid-cols-2 gap-3 p-4 md:grid-cols-4`}>
        <Field label="Dari"><input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputCls} /></Field>
        <Field label="Sampai"><input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputCls} /></Field>
        <Field label="Menu">
          <select value={f.area} onChange={(e) => set({ area: e.target.value })} className={inputCls}><option value="">Semua menu</option>{Object.entries(AREAS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        </Field>
        <Field label="Oleh">
          <select value={f.actor} onChange={(e) => set({ actor: e.target.value })} className={inputCls}><option value="">Semua orang</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>
        </Field>
      </div>
      <QueryView query={query}>
        {({ rows, count }) => {
          const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))
          return (
            <>
              <div className={card}>
                <p className="border-b border-sky-100 px-4 py-3 text-sm text-slate-500">{count} aktivitas</p>
                {rows.length ? <ul className="divide-y divide-sky-50">{rows.map((log) => <Row key={log.id} log={log} />)}</ul> : <Empty icon={History}>Belum ada aktivitas yang cocok.</Empty>}
              </div>
              {pages > 1 && (
                <div className="mt-4 flex items-center justify-between text-sm">
                  <button className={btn.secondary} disabled={page === 0 || query.loading} onClick={() => setPage(page - 1)}><ChevronLeft size={16} /> Sebelumnya</button>
                  <span className="text-slate-500">{page + 1} / {pages}</span>
                  <button className={btn.secondary} disabled={page + 1 >= pages || query.loading} onClick={() => setPage(page + 1)}>Berikutnya <ChevronRight size={16} /></button>
                </div>
              )}
            </>
          )
        }}
      </QueryView>
    </>
  )
}
