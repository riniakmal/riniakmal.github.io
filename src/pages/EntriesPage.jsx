import { useEffect, useRef, useState } from 'react'
import { ArrowRightLeft, Eraser, FileSpreadsheet, Plus } from 'lucide-react'
import { errMsg, fetchAll, likePattern, run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { formatDate, rupiah } from '../lib/format.js'
import { isAdmin } from '../lib/menu.js'
import { exportEntries } from '../lib/exportExcel.js'
import { FormModal, PageHeader, Pager, QueryView, Spinner, btn, card } from '../components/ui.jsx'
import { SIZES, SearchField, savedSize } from '../components/table.jsx'
import { DEFAULT_SORT, ENTRY_SELECT, EntryForm, EntryTable, sortEntries } from '../components/Entries.jsx'

const KINDS = {
  in: { title: 'Pemasukan', clear: true },
  out: { title: 'Pengeluaran', clear: true },
  savings: { title: 'Tabungan', sub: 'Hanya pencatatan, tidak dihitung dalam Saldo' },
  next: { title: 'Bulan Depan', sub: 'Pemasukan yang baru dipakai bulan depan, belum dihitung dalam Saldo', clear: true },
}
const SIZE_KEY = 'catatan-keuangan.baris'
const dangerOutline = `${btn.secondary} !border-red-200 !text-red-700 hover:!bg-red-50`

export default function EntriesPage({ kind, profile, notify }) {
  const { title, sub, clear } = KINDS[kind]
  const admin = isAdmin(profile.role)
  const canAdd = admin || kind === 'in' || kind === 'out'
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(null) // null = halaman terakhir, tempat data terbaru
  const [size, setSize] = useState(() => savedSize(SIZE_KEY))
  const [sort, setSort] = useState(DEFAULT_SORT)
  const [modal, setModal] = useState(null) // { type: 'add' | 'delete' | 'clear' | 'move', row? }
  const [exporting, setExporting] = useState(false)
  const top = useRef(null)
  useEffect(() => {
    const next = search.trim()
    if (next === term) return
    const t = setTimeout(() => { setTerm(next); setPage(next ? 0 : null) }, 350)
    return () => clearTimeout(t)
  }, [search, term])

  const filtered = (columns, options) => {
    const q = supabase.from('entries').select(columns, options).eq('kind', kind).is('archive_id', null)
    return term ? q.ilike('note', likePattern(term)) : q
  }
  const loadPage = async (wanted) => {
    let p = wanted
    if (p === null) p = Math.max(0, Math.ceil((await run(filtered('id', { count: 'exact', head: true }))).count / size) - 1)
    // Halaman bisa sudah tidak ada karena datanya dihapus (PGRST103): buka halaman terakhir yang ada.
    const list = await run(sortEntries(filtered(ENTRY_SELECT, { count: 'exact' }), sort).range(p * size, p * size + size - 1)).catch((e) => { if (e.code !== 'PGRST103') throw e })
    return list?.rows.length || p === 0 ? { ...(list ?? { rows: [], count: 0 }), page: p } : loadPage(null)
  }
  const query = useQuery(async () => {
    const [list, totals] = await Promise.all([loadPage(page), run(supabase.rpc('totals'))])
    return { ...list, totals }
  }, [kind, term, page, size, sort])

  const close = () => setModal(null)
  const add = async (value) => {
    await run(supabase.from('entries').insert({ kind, ...value }))
    notify(`${title} ditambahkan.`)
    // Tampilkan baris yang baru: urutan awal, halaman terakhir, tanpa pencarian.
    setSearch(''); setTerm(''); setSort(DEFAULT_SORT); setPage(null)
    if (page === null && !term && sort === DEFAULT_SORT) await query.reload()
  }
  const update = async (row, { entry_date, note, amount }) => {
    await run(supabase.from('entries').update({ entry_date, note, amount }).eq('id', row.id).select('id').single())
    notify('Perubahan disimpan.')
    await query.reload()
  }
  const act = async (action, message) => { const n = await action(); close(); notify(message(n)); setPage(null); query.reload() }
  const remove = () => act(() => run(supabase.from('entries').delete().eq('id', modal.row.id).select('id').single()), () => 'Data dihapus.')
  const clearAll = () => act(() => run(supabase.rpc('clear_entries', { p_kind: kind })), (n) => `${n} data ${title} dikosongkan.`)
  const move = () => act(() => run(supabase.rpc('move_next')), (n) => `${n} data disalin ke Pemasukan.`)

  const exportExcel = async () => {
    setExporting(true)
    try {
      const rows = await fetchAll(() => filtered(ENTRY_SELECT).order('id'))
      await exportEntries(title.toLowerCase().replace(' ', '_'), [{ title, rows }])
      notify(`${rows.length} data diexport ke Excel.`)
    } catch (e) { notify(`Export gagal. ${errMsg(e)}`, 'error') } finally { setExporting(false) }
  }

  const totals = query.data?.totals
  const unmoved = kind === 'next' && totals?.next_unmoved > 0
  const empty = !totals?.[kind]
  return (
    <>
      <PageHeader title={title} sub={sub} back />
      <div className={`${card} mb-4 p-4`}>
        <p className="text-sm text-slate-600">Jumlah {title}</p>
        <p className="mt-0.5 break-words text-2xl font-bold text-slate-900">{totals ? rupiah(totals[kind]) : '…'}</p>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:flex sm:flex-wrap">
          {canAdd && <button className={`${btn.primary} col-span-2`} onClick={() => setModal({ type: 'add' })}><Plus size={17} /> Tambah {title}</button>}
          {kind === 'next' && admin && <button className={`${btn.secondary} col-span-2`} onClick={() => setModal({ type: 'move' })} disabled={!unmoved}><ArrowRightLeft size={17} /> Pindahkan ke Pemasukan</button>}
          <button className={btn.secondary} onClick={exportExcel} disabled={exporting || !query.data?.count}>{exporting ? <Spinner size={17} /> : <FileSpreadsheet size={17} />} Export Excel</button>
          {clear && admin && <button className={dangerOutline} onClick={() => setModal({ type: 'clear' })} disabled={empty || unmoved}><Eraser size={17} /> Clear All</button>}
        </div>
        {unmoved && admin && <p className="mt-2 text-xs text-slate-500">Clear All aktif setelah semua data dipindahkan ke Pemasukan.</p>}
      </div>
      <div className="mb-4 sm:max-w-sm"><SearchField label="Cari keterangan" placeholder="Mis. insentif" list={{ search, setSearch }} /></div>

      <QueryView query={query}>
        {(data) => (
          <div ref={top} className={`${card} scroll-mt-20 overflow-hidden lg:scroll-mt-4`}>
            <EntryTable rows={data.rows} start={data.page * size} sort={sort} onSort={(s) => { setSort(s); setPage(s === DEFAULT_SORT ? null : 0) }}
              canEdit={(r) => !r.moved_to && (admin || (canAdd && r.user_id === profile.id))}
              onAdd={canAdd ? add : undefined} onUpdate={update} onDelete={(row) => setModal({ type: 'delete', row })} />
            {data.count === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">{term ? 'Tidak ada data yang cocok.' : 'Belum ada data.'}</p>}
            <Pager page={data.page} size={size} sizes={SIZES} count={data.count} busy={query.loading}
              onPage={(n) => { setPage(n); if (top.current?.getBoundingClientRect().top < 0) top.current.scrollIntoView() }}
              onSize={(n) => { setSize(n); setPage(null); try { localStorage.setItem(SIZE_KEY, n) } catch { /* penyimpanan browser dimatikan */ } }} />
          </div>
        )}
      </QueryView>

      {modal?.type === 'add' && <EntryForm title={`Tambah ${title}`} onClose={close} onSave={async (v) => { await add(v); close() }} />}
      {modal?.type === 'delete' && (
        <FormModal title="Hapus data?" submitLabel="Hapus" danger onClose={close} onSubmit={remove}>
          <p className="text-sm"><b>{modal.row.note}</b> sebesar <b>{rupiah(modal.row.amount)}</b> ({formatDate(modal.row.entry_date)}) akan dihapus permanen.</p>
        </FormModal>
      )}
      {modal?.type === 'move' && (
        <FormModal title="Pindahkan ke Pemasukan?" submitLabel="Pindahkan" onClose={close} onSubmit={move}>
          <p className="text-sm"><b>{totals.next_unmoved} data</b> disalin sama persis ke Pemasukan dan langsung menambah Saldo. Untuk pergantian bulan, pakai Tutup Bulan di menu Admin supaya urutannya benar.</p>
        </FormModal>
      )}
      {modal?.type === 'clear' && (
        <FormModal title={`Kosongkan ${title}?`} submitLabel="Clear All" danger onClose={close} onSubmit={clearAll}>
          <p className="text-sm">Semua data <b>{title}</b> sebesar <b>{rupiah(totals[kind])}</b> akan dikosongkan{kind !== 'next' && ' dan Saldo ikut berubah'}. Data tidak bisa dikembalikan ke tabel ini.</p>
          {kind === 'in' && totals.next > 0 && <p className="text-sm text-slate-600">Data yang berasal dari Bulan Depan tetap disimpan selama Bulan Depan belum dikosongkan.</p>}
          {profile.role === 'super_admin' && <p className="text-sm text-slate-600">Anda masih bisa melihatnya di Admin → Arsip.</p>}
        </FormModal>
      )}
    </>
  )
}
