import { useEffect, useRef, useState } from 'react'
import { FileSpreadsheet, Plus } from 'lucide-react'
import { errMsg, fetchAll, likePattern, run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { formatDate, gram, rupiah } from '../lib/format.js'
import { isAdmin } from '../lib/menu.js'
import { exportEntries } from '../lib/exportExcel.js'
import { FormModal, PageHeader, Pager, QueryView, Spinner, btn, card } from '../components/ui.jsx'
import { SIZES, SearchField, savedSize } from '../components/table.jsx'
import { DEFAULT_SORT, ENTRY_SELECT, EntryForm, EntryTable, sortEntries } from '../components/Entries.jsx'

const KINDS = {
  in: { title: 'Pemasukan' },
  out: { title: 'Pengeluaran' },
  next: { title: 'Bulan Depan', sub: 'Belum dihitung dalam Saldo. Otomatis menjadi Pemasukan saat Tutup Bulan.' },
}
const SIZE_KEY = 'catatan-keuangan.baris'

/** `type`: satu jenis tabungan dari savings_list; `onChange` dipanggil setelah isinya berubah, `actions` = tombol di samping judul. */
export default function EntriesPage({ kind, type, actions, onChange, profile, notify }) {
  const { title, sub } = type ? { title: type.name } : KINDS[kind]
  const withGram = type?.unit === 'gram'
  const admin = isAdmin(profile.role)
  const canAdd = admin || kind === 'in' || kind === 'out'
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(null) // null = halaman terakhir, tempat data terbaru
  const [size, setSize] = useState(() => savedSize(SIZE_KEY))
  const [sort, setSort] = useState(DEFAULT_SORT)
  const [modal, setModal] = useState(null) // { type: 'add' | 'delete', row? }
  const [exporting, setExporting] = useState(false)
  const top = useRef(null)
  useEffect(() => {
    const next = search.trim()
    if (next === term) return
    const t = setTimeout(() => { setTerm(next); setPage(next ? 0 : null) }, 350)
    return () => clearTimeout(t)
  }, [search, term])

  const filtered = (columns, options) => {
    let q = supabase.from('entries').select(columns, options).eq('kind', kind).is('archive_id', null)
    if (type) q = q.eq('savings_type_id', type.id)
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
    const [list, totals] = await Promise.all([loadPage(page), type ? null : run(supabase.rpc('totals'))])
    return { ...list, total: totals?.[kind] }
  }, [kind, term, page, size, sort])

  const close = () => setModal(null)
  const add = async (value) => {
    await run(supabase.from('entries').insert({ kind, ...(type && { savings_type_id: type.id }), ...value }))
    onChange?.()
    notify(`${title} ditambahkan.`)
    // Tampilkan baris yang baru: urutan awal, halaman terakhir, tanpa pencarian.
    setSearch(''); setTerm(''); setSort(DEFAULT_SORT); setPage(null)
    if (page === null && !term && sort === DEFAULT_SORT) await query.reload()
  }
  const update = async (row, value) => {
    await run(supabase.from('entries').update(value).eq('id', row.id).select('id').single())
    onChange?.()
    notify('Perubahan disimpan.')
    await query.reload()
  }
  const remove = async () => {
    await run(supabase.from('entries').delete().eq('id', modal.row.id).select('id').single())
    onChange?.()
    close()
    notify('Data dihapus.')
    query.reload()
  }

  const exportExcel = async () => {
    setExporting(true)
    try {
      const rows = await fetchAll(() => filtered(ENTRY_SELECT).order('id'))
      await exportEntries(title.toLowerCase().replace(/[^a-z0-9]+/g, '_'), [{ title, rows, withGram }])
      notify(`${rows.length} data diexport ke Excel.`)
    } catch (e) { notify(`Export gagal. ${errMsg(e)}`, 'error') } finally { setExporting(false) }
  }

  const total = type ? type.amount : query.data?.total
  return (
    <>
      <PageHeader title={title} sub={sub} back={type ? 'tabungan' : true}>{actions}</PageHeader>
      <div className={`${card} mb-4 p-4`}>
        <p className="text-sm text-slate-600">Jumlah {title}</p>
        <p className="mt-0.5 break-words text-2xl font-bold text-slate-900">{withGram ? gram(type.grams) : total === undefined ? '…' : rupiah(total)}</p>
        {withGram && <p className="text-sm text-slate-600">Modal {rupiah(total)}</p>}
        <div className="mt-3 flex flex-wrap gap-2">
          {canAdd && <button className={btn.primary} onClick={() => setModal({ type: 'add' })}><Plus size={17} /> Tambah {title}</button>}
          <button className={btn.secondary} onClick={exportExcel} disabled={exporting || !query.data?.count}>{exporting ? <Spinner size={17} /> : <FileSpreadsheet size={17} />} Export Excel</button>
        </div>
      </div>
      <div className="mb-4 sm:max-w-sm"><SearchField label="Cari keterangan" placeholder="Mis. insentif" list={{ search, setSearch }} /></div>

      <QueryView query={query}>
        {(data) => (
          <div ref={top} className={`${card} scroll-mt-20 overflow-hidden lg:scroll-mt-4`}>
            <EntryTable withGram={withGram} rows={data.rows} start={data.page * size} sort={sort} onSort={(s) => { setSort(s); setPage(s === DEFAULT_SORT ? null : 0) }}
              canEdit={(r) => !r.moved_to && (admin || (canAdd && r.user_id === profile.id))}
              onAdd={canAdd ? add : undefined} onUpdate={update} onDelete={(row) => setModal({ type: 'delete', row })} />
            {data.count === 0 && <p className="px-4 py-6 text-center text-sm text-slate-500">{term ? 'Tidak ada data yang cocok.' : 'Belum ada data.'}</p>}
            <Pager page={data.page} size={size} sizes={SIZES} count={data.count} busy={query.loading}
              onPage={(n) => { setPage(n); if (top.current?.getBoundingClientRect().top < 0) top.current.scrollIntoView() }}
              onSize={(n) => { setSize(n); setPage(null); try { localStorage.setItem(SIZE_KEY, n) } catch { /* penyimpanan browser dimatikan */ } }} />
          </div>
        )}
      </QueryView>

      {modal?.type === 'add' && <EntryForm title={`Tambah ${title}`} withGram={withGram} onClose={close} onSave={async (v) => { await add(v); close() }} />}
      {modal?.type === 'delete' && (
        <FormModal title="Hapus data?" submitLabel="Hapus" danger onClose={close} onSubmit={remove}>
          <p className="text-sm"><b>{modal.row.note}</b> sebesar <b>{rupiah(modal.row.amount)}</b> ({formatDate(modal.row.entry_date)}) akan dihapus permanen.</p>
        </FormModal>
      )}
    </>
  )
}
