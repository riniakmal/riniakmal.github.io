import { useState } from 'react'
import { History, Pencil, Plus, Trash2 } from 'lucide-react'
import { anyColumnLike, run, supabase } from '../lib/supabase.js'
import { useMedia, useQuery } from '../lib/hooks.js'
import { formatDateTime } from '../lib/format.js'
import { Empty, Field, FormModal, PageHeader, Pager, QueryView, btn, card, iconBtn, inputCls } from '../components/ui.jsx'
import { QuickDates, SIZES, SearchField, SortSelect, SortTh, headCls, useList } from '../components/table.jsx'

const AREAS = {
  pemasukan: 'Pemasukan', pengeluaran: 'Pengeluaran', tabungan: 'Tabungan', bulan_depan: 'Bulan Depan', target: 'Target', catatan: 'Catatan',
  pengaturan: 'Pengaturan', pengguna: 'Pengguna', aktivitas: 'Aktivitas',
  transaksi: 'Transaksi (lama)', saldo_awal: 'Saldo awal (lama)', anggaran: 'Anggaran (lama)', // log dari versi sebelumnya
}
const ACTIONS = {
  insert: ['Tambah', Plus, 'bg-emerald-50 text-emerald-700'],
  update: ['Ubah', Pencil, 'bg-sky-100 text-sky-800'],
  delete: ['Hapus', Trash2, 'bg-rose-50 text-rose-700'],
}

// kunci, judul, kolom database, arah saat pertama diklik, lebar
const COLUMNS = [
  ['date', 'Waktu', 'created_at', 'desc', 'w-32'],
  ['action', 'Jenis', 'action', 'asc', 'w-28'],
  ['text', 'Aktivitas', 'description', 'asc', ''],
  ['area', 'Menu', 'area', 'asc', 'w-28'],
  ['by', 'Oleh', 'actor_name', 'asc', 'w-32'],
]
// Jenis tersimpan sebagai delete/insert/update; urutannya sama dengan Hapus/Tambah/Ubah.
const SORT_OPTIONS = [
  ['date:desc', 'Terbaru'], ['date:asc', 'Terlama'], ['action:asc', 'Jenis A–Z'], ['action:desc', 'Jenis Z–A'], ['text:asc', 'Aktivitas A–Z'], ['text:desc', 'Aktivitas Z–A'],
  ['area:asc', 'Menu A–Z'], ['area:desc', 'Menu Z–A'], ['by:asc', 'Oleh A–Z'], ['by:desc', 'Oleh Z–A'],
]

/** Bagian yang berbeda dari dua tulisan, dengan sedikit teks di sekitarnya supaya konteksnya terbaca. */
function changedParts(before, after) {
  const max = Math.min(before.length, after.length)
  let start = 0
  while (start < max && before[start] === after[start]) start++
  let end = 0
  while (end < max - start && before[before.length - 1 - end] === after[after.length - 1 - end]) end++
  const from = Math.max(0, start - 40)
  return [before, after].map((text) => {
    const to = Math.min(text.length, text.length - end + 40)
    return `${from > 0 ? '…' : ''}${text.slice(from, to).trim()}${to < text.length ? '…' : ''}`
  })
}

function BeforeAfter({ before, after }) {
  const parts = changedParts(before, after)
  return (
    <dl className="mt-1.5 grid gap-1.5 text-sm">
      {[['Sebelum', 'bg-rose-50'], ['Sesudah', 'bg-emerald-50']].map(([label, tone], i) => (
        <div key={label} className={`min-w-0 rounded-lg px-3 py-2 ${tone}`}>
          <dt className="text-xs font-semibold text-slate-600">{label}</dt>
          <dd className="line-clamp-5 whitespace-pre-line break-words text-slate-800">{parts[i] || '(kosong)'}</dd>
        </div>
      ))}
    </dl>
  )
}

const Badge = ({ action }) => {
  const [label, Icon, tone] = ACTIONS[action]
  return <span className={`inline-flex items-center gap-1 whitespace-nowrap rounded-md px-2 py-1 text-xs font-medium ${tone}`}><Icon size={13} /> {label}</span>
}

const Content = ({ log }) => (
  <>
    <p className="break-words text-sm font-semibold text-slate-900">{log.description}</p>
    {log.detail && <p className="mt-0.5 break-words text-sm text-slate-600">{log.detail}</p>}
    {log.new_text != null && log.old_text !== log.new_text && <BeforeAfter before={log.old_text} after={log.new_text} />}
  </>
)

const actor = (log) => log.actor_name || 'Sistem'
const DeleteButton = ({ log, onDelete }) => <button className={iconBtn} onClick={() => onDelete(log)} aria-label="Hapus log" title="Hapus log"><Trash2 size={16} /></button>
/** Kotak centang dengan area tekan yang lebih besar dari kotaknya. */
function Tick({ label, checked, partial = false, onChange }) {
  return (
    <label className="-m-1 inline-flex cursor-pointer p-3">
      <input type="checkbox" aria-label={label} checked={checked} ref={(el) => { if (el) el.indeterminate = partial }} onChange={onChange} className="h-[18px] w-[18px] cursor-pointer accent-sky-600" />
    </label>
  )
}

function LogTable({ rows, sort, onSort, picked, onPick, selectAll, onDelete }) {
  return (
    <table className="w-full table-fixed text-left text-sm">
      <thead>
        <tr>
          <th scope="col" className={`${headCls} w-14 pl-2`}>{selectAll}</th>
          {COLUMNS.map(([k, label, , first, width]) => <SortTh key={k} id={k} label={label} first={first} sort={sort} onSort={onSort} className={width} />)}
          <th scope="col" className={`${headCls} w-14`}><span className="sr-only">Hapus</span></th>
        </tr>
      </thead>
      <tbody className="divide-y divide-sky-50">
        {rows.map((log) => (
          <tr key={log.id} className={`align-top transition ${picked.has(log.id) ? 'bg-sky-100/70' : 'hover:bg-sky-50/60'}`}>
            <td className="py-1 pl-2"><Tick label={`Pilih ${log.description}`} checked={picked.has(log.id)} onChange={() => onPick(log.id)} /></td>
            <td className="px-4 py-3 text-slate-600">{formatDateTime(log.created_at)}</td>
            <td className="px-4 py-2.5"><Badge action={log.action} /></td>
            <td className="px-4 py-3"><Content log={log} /></td>
            <td className="px-4 py-3 text-slate-600">{AREAS[log.area]}</td>
            <td className="break-words px-4 py-3 text-slate-600">{actor(log)}</td>
            <td className="py-1.5 pr-2 text-right"><DeleteButton log={log} onDelete={onDelete} /></td>
          </tr>
        ))}
      </tbody>
    </table>
  )
}

function LogList({ rows, picked, onPick, onDelete }) {
  return (
    <ul className="divide-y divide-sky-50">
      {rows.map((log) => (
        <li key={log.id} className={`flex gap-1 py-2 pl-2 pr-2 ${picked.has(log.id) ? 'bg-sky-100/70' : ''}`}>
          <span><Tick label={`Pilih ${log.description}`} checked={picked.has(log.id)} onChange={() => onPick(log.id)} /></span>
          <div className="min-w-0 flex-1 py-1.5">
            <Content log={log} />
            <p className="mt-1.5 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-xs text-slate-500"><Badge action={log.action} /> {formatDateTime(log.created_at)} • {actor(log)} • {AREAS[log.area]}</p>
          </div>
          <DeleteButton log={log} onDelete={onDelete} />
        </li>
      ))}
    </ul>
  )
}

const NONE = { ids: new Set(), all: false }

/** Log semua penambahan, perubahan, dan penghapusan. Dicatat oleh trigger di database; khusus super admin. */
export default function ActivityPage({ members, notify }) {
  const [f, setF] = useState({ from: '', to: '', area: '', actor: '' })
  const list = useList({ sizeKey: 'catatan-keuangan.baris-aktivitas', defaultSort: 'date:desc' })
  const { term, page, setPage, size, sort } = list
  const wide = useMedia('(min-width: 1100px)')
  const set = (patch) => { setF((v) => ({ ...v, ...patch })); setPage(0) }

  /** Menerapkan semua filter di layar; dipakai daftar dan "pilih semua" supaya yang terhapus sama dengan yang terlihat. */
  const filter = (q) => {
    // Batas hari memakai jam setempat, bukan UTC.
    if (f.from) q = q.gte('created_at', new Date(`${f.from}T00:00:00`).toISOString())
    if (f.to) q = q.lte('created_at', new Date(`${f.to}T23:59:59.999`).toISOString())
    if (f.area) q = q.eq('area', f.area)
    if (f.actor) q = q.eq('actor_id', f.actor)
    if (term) q = q.or(anyColumnLike(['description', 'detail', 'old_text', 'new_text', 'actor_name'], term))
    return q
  }
  const query = useQuery(() => list.load(() => {
    const [key, dir] = sort.split(':')
    let q = filter(supabase.from('activity_logs').select('*', { count: 'exact' }))
    if (key !== 'date') q = q.order(COLUMNS.find(([k]) => k === key)[2], { ascending: dir === 'asc' })
    const ascending = sort === 'date:asc'
    return q.order('created_at', { ascending }).order('id', { ascending })
  }), [f, term, page, size, sort])

  // Pilihan hanya berlaku untuk tampilan saat ini: ganti filter, urutan, atau halaman mengosongkannya.
  const view = JSON.stringify([f, term, page, size, sort])
  const [choice, setChoice] = useState({ ...NONE, view })
  if (choice.view !== view) setChoice({ ...NONE, view })
  const current = choice.view === view ? choice : NONE
  const [deleting, setDeleting] = useState(null) // { count, log } atau { count, ids } atau { count, all }

  const remove = async () => {
    const q = supabase.from('activity_logs').delete({ count: 'exact' })
    const { count } = await run(deleting.all ? filter(q.gt('id', 0)) : q.in('id', deleting.ids))
    setDeleting(null)
    setChoice({ ...NONE, view })
    notify(`${count} log aktivitas dihapus.`)
    query.reload()
  }

  return (
    <>
      <PageHeader title="Aktivitas" sub="Semua yang ditambah, diubah, dan dihapus" />
      <div className={`${card} mb-4 grid grid-cols-2 gap-3 p-4 md:grid-cols-3 xl:grid-cols-5`}>
        <div className="col-span-full sm:max-w-md"><QuickDates from={f.from} to={f.to} onChange={set} /></div>
        <Field label="Dari"><input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputCls} /></Field>
        <Field label="Sampai"><input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputCls} /></Field>
        <Field label="Menu">
          <select value={f.area} onChange={(e) => set({ area: e.target.value })} className={inputCls}><option value="">Semua menu</option>{Object.entries(AREAS).map(([k, label]) => <option key={k} value={k}>{label}</option>)}</select>
        </Field>
        <Field label="Oleh">
          <select value={f.actor} onChange={(e) => set({ actor: e.target.value })} className={inputCls}><option value="">Semua orang</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>
        </Field>
        <div className="col-span-2 md:col-span-1"><SearchField label="Cari aktivitas" placeholder="Mis. belanja" list={list} /></div>
      </div>
      <QueryView query={query}>
        {({ rows, count }) => {
          const picked = new Set(rows.filter((r) => current.all || current.ids.has(r.id)).map((r) => r.id))
          const full = rows.length > 0 && picked.size === rows.length
          const total = current.all ? count : picked.size
          const pick = (ids) => setChoice({ ids, all: false, view })
          const toggle = (id) => { const next = new Set(picked); if (!next.delete(id)) next.add(id); pick(next) }
          const selectAll = rows.length > 0 && <Tick label="Pilih semua di halaman ini" checked={full} partial={picked.size > 0 && !full} onChange={() => pick(full ? new Set() : new Set(rows.map((r) => r.id)))} />
          const shared = { rows, picked, onPick: toggle, onDelete: (log) => setDeleting({ count: 1, ids: [log.id], log }) }
          return (
            <div ref={list.ref} className={`${card} scroll-mt-20 lg:scroll-mt-4`}>
              <div className={`flex min-h-14 flex-wrap items-center gap-x-3 gap-y-1 border-b border-sky-100 py-1.5 pr-4 text-sm text-slate-500 ${wide ? 'pl-4' : 'pl-2'}`}>
                {!wide && selectAll}
                {total === 0 ? (
                  <>
                    <p className="flex-1">{count} aktivitas</p>
                    {!wide && rows.length > 1 && <SortSelect sort={sort} onSort={list.onSort} options={SORT_OPTIONS} />}
                  </>
                ) : (
                  <>
                    <p className="font-semibold text-sky-900">{total} dipilih</p>
                    {full && !current.all && count > rows.length && <button className="rounded font-semibold text-sky-700 underline underline-offset-2 hover:text-sky-900" onClick={() => setChoice({ ...NONE, all: true, view })}>Pilih semua {count} yang cocok</button>}
                    <span className="ml-auto flex gap-2">
                      <button className={`${btn.secondary} !px-3 !py-2`} onClick={() => pick(new Set())}>Batal</button>
                      <button className={`${btn.danger} !px-3 !py-2`} onClick={() => setDeleting(current.all ? { count, all: true } : { count: total, ids: [...picked] })}><Trash2 size={15} /> Hapus</button>
                    </span>
                  </>
                )}
              </div>
              {rows.length === 0 ? <Empty icon={History}>Belum ada aktivitas yang cocok.</Empty>
                : wide ? <LogTable {...shared} sort={sort} onSort={list.onSort} selectAll={selectAll} /> : <LogList {...shared} />}
              <Pager page={page} size={size} sizes={SIZES} count={count} busy={query.loading} onPage={list.onPage} onSize={list.onSize} />
            </div>
          )
        }}
      </QueryView>
      {deleting && (
        <FormModal title={`Hapus ${deleting.count} log aktivitas?`} submitLabel="Hapus" danger onClose={() => setDeleting(null)} onSubmit={remove}>
          {deleting.log && <p className="text-sm font-semibold text-slate-900">{deleting.log.description}</p>}
          {deleting.all && <p className="text-sm">Ini mencakup <b>semua halaman</b> yang cocok dengan filter saat ini, bukan hanya yang terlihat.</p>}
          <p className="text-sm">Log yang dihapus tidak bisa dikembalikan. Transaksi, catatan, dan data lainnya tidak ikut terhapus.</p>
        </FormModal>
      )}
    </>
  )
}
