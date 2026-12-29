import { useEffect, useRef, useState } from 'react'
import { FileSpreadsheet, Plus, Receipt, Search } from 'lucide-react'
import { errMsg, fetchAll, run, supabase } from '../lib/supabase.js'
import { useMedia, useQuery } from '../lib/hooks.js'
import { applyScope } from '../lib/scope.js'
import { addMonths, formatDate, monthEnd, monthStart, rupiah } from '../lib/format.js'
import { ClearableInput, Empty, Field, FormModal, PageHeader, Pager, QueryView, Segmented, Spinner, btn, card, inputCls } from '../components/ui.jsx'
import { exportTransactions } from '../lib/exportExcel.js'
import { DEFAULT_SORT, SortSelect, TX_SELECT, TransactionForm, TransactionList, TransactionTable, applySort } from '../components/Transactions.jsx'

const SIZES = [10, 25, 50, 100]
const SIZE_KEY = 'catatan-keuangan.baris'
const savedSize = () => {
  try { const n = Number(localStorage.getItem(SIZE_KEY)); return SIZES.includes(n) ? n : SIZES[0] } catch { return SIZES[0] }
}

/** Rentang tanggal tombol cepat; dihitung saat dipakai supaya tetap benar bila aplikasi terbuka melewati pergantian bulan. */
const ranges = () => {
  const now = monthStart()
  const prev = addMonths(now, -1)
  return { now: { from: now, to: monthEnd(now) }, prev: { from: prev, to: monthEnd(prev) }, all: { from: '', to: '' } }
}

const sumByKind = (rows) => rows.reduce((sum, r) => ({ ...sum, [r.kind]: sum[r.kind] + r.amount }), { in: 0, out: 0 })

const Total = ({ label, value, dot }) => (
  <div className="min-w-0">
    <p className="flex items-center gap-1.5 text-xs text-slate-500">{dot && <i className={`h-2 w-2 rounded-full ${dot}`} />}{label}</p>
    <p className="mt-0.5 break-words text-sm font-bold text-slate-900 sm:text-lg">{rupiah(value)}</p>
  </div>
)

export default function TransactionsPage({ profile, categories, wallets, notify }) {
  const [f, setF] = useState(() => ({ ...ranges().now, kind: '' }))
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(0)
  const [size, setSize] = useState(savedSize)
  const [sort, setSort] = useState(DEFAULT_SORT)
  const wide = useMedia('(min-width: 768px)')
  const listRef = useRef(null)
  const [form, setForm] = useState(null) // { tx } saat formulir terbuka
  const [deleting, setDeleting] = useState(null)
  const [exporting, setExporting] = useState(false)
  const isSuper = profile.role === 'super_admin'

  const set = (patch) => { setF((v) => ({ ...v, ...patch })); setPage(0) }
  useEffect(() => { const t = setTimeout(() => { setTerm(search.trim()); setPage(0) }, 350); return () => clearTimeout(t) }, [search])

  /** Transaksi sesuai semua filter di layar; dipakai daftar, total, dan export supaya selalu cocok. */
  const filtered = (columns, options) => {
    let q = applyScope(supabase.from('transactions').select(columns, options), 'all', profile.id)
    if (f.from) q = q.gte('tx_date', f.from)
    if (f.to) q = q.lte('tx_date', f.to)
    if (f.kind) q = q.eq('kind', f.kind)
    if (term) q = q.ilike('note', `%${term.replace(/[\\%_]/g, '\\$&')}%`)
    return q
  }

  const query = useQuery(async () => {
    const load = (n) => run(applySort(filtered(TX_SELECT, { count: 'exact' }), sort).range(n * size, n * size + size - 1))
    const loadPage = async () => {
      // Halaman ini bisa sudah tidak ada bila datanya dihapus dari perangkat lain (PGRST103): kembali ke halaman pertama.
      const list = await load(page).catch((e) => { if (e.code !== 'PGRST103') throw e })
      if (page === 0 || list?.rows.length) return list
      setPage(0)
      return load(0)
    }
    const [list, amounts] = await Promise.all([loadPage(), fetchAll(() => filtered('id,kind,amount').order('id'))])
    return { ...list, totals: sumByKind(amounts) }
  }, [f, term, page, size, sort, profile.id])

  const changeSort = (next) => { setSort(next); setPage(0) }
  const changeSize = (n) => {
    setSize(n)
    setPage(0)
    try { localStorage.setItem(SIZE_KEY, n) } catch { /* penyimpanan browser dimatikan */ }
  }
  /** Pindah halaman; bila awal daftar sudah tergulir ke atas layar, kembali ke sana. */
  const changePage = (n) => {
    setPage(n)
    if (listRef.current?.getBoundingClientRect().top < 0) listRef.current.scrollIntoView()
  }

  const quick = Object.entries(ranges()).find(([, r]) => r.from === f.from && r.to === f.to)?.[0] // kosong = tanggal pilihan sendiri

  const exportExcel = async () => {
    setExporting(true)
    try {
      const rows = await fetchAll(() => filtered(TX_SELECT).order('tx_date').order('created_at').order('id'))
      await exportTransactions(rows, { ...f, term, totals: sumByKind(rows) })
      notify(`${rows.length} transaksi diexport ke Excel.`)
    } catch (e) { notify(`Export gagal. ${errMsg(e)}`, 'error') } finally { setExporting(false) }
  }

  const saved = (msg) => { setForm(null); notify(msg); query.reload() }
  const remove = async () => {
    await run(supabase.from('transactions').delete().eq('id', deleting.id).select('id').single())
    setDeleting(null)
    notify('Transaksi dihapus.')
    // Bila baris terakhir di halaman ini terhapus, mundur satu halaman.
    if (query.data.rows.length === 1 && page > 0) setPage(page - 1)
    else query.reload()
  }

  return (
    <>
      <PageHeader title="Transaksi" sub="Uang masuk dan uang keluar">
        <div className="flex flex-wrap gap-2">
          <button className={btn.secondary} onClick={exportExcel} disabled={exporting || !query.data?.count}>{exporting ? <Spinner size={17} /> : <FileSpreadsheet size={17} />} Export Excel</button>
          <button className={btn.primary} onClick={() => setForm({})}><Plus size={17} /> Tambah transaksi</button>
        </div>
      </PageHeader>

      <div className={`${card} mb-4 grid grid-cols-2 gap-3 p-4 md:grid-cols-4`}>
        <div className="col-span-full sm:max-w-md"><Segmented label="Rentang tanggal" value={quick} onChange={(k) => set(ranges()[k])} options={[['now', 'Bulan ini'], ['prev', 'Bulan lalu'], ['all', 'Semua']]} /></div>
        <Field label="Dari"><input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputCls} /></Field>
        <Field label="Sampai"><input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputCls} /></Field>
        <Field label="Jenis">
          <select value={f.kind} onChange={(e) => set({ kind: e.target.value })} className={inputCls}><option value="">Semua jenis</option><option value="in">Uang masuk</option><option value="out">Uang keluar</option></select>
        </Field>
        <Field label="Cari keterangan">
          <span className="relative block"><Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400" /><ClearableInput aria-label="Cari keterangan" enterKeyHint="search" value={search} onChange={setSearch} clearLabel="Kosongkan pencarian" placeholder="Mis. belanja" className="!pl-9" /></span>
        </Field>
      </div>

      <QueryView query={query}>
        {({ rows, count, totals }) => {
          const list = { rows, canEdit: (t) => isSuper || t.user_id === profile.id, onEdit: (tx) => setForm({ tx }), onDelete: setDeleting }
          return (
            <>
              <div className={`${card} mb-4 grid grid-cols-3 gap-3 p-4`}>
                <Total label="Uang masuk" value={totals.in} dot="bg-[#14a38b]" />
                <Total label="Uang keluar" value={totals.out} dot="bg-[#e8604c]" />
                <Total label="Selisih" value={totals.in - totals.out} />
              </div>
              <div ref={listRef} className={`${card} scroll-mt-20 lg:scroll-mt-4`}>
                <div className="flex min-h-12 items-center justify-between gap-3 border-b border-sky-100 px-4 py-2 text-sm text-slate-500">
                  <p>{count} transaksi</p>
                  {!wide && rows.length > 1 && <SortSelect sort={sort} onSort={changeSort} />}
                </div>
                {rows.length === 0 ? <Empty icon={Receipt}>Tidak ada transaksi yang cocok.</Empty>
                  : wide ? <TransactionTable {...list} sort={sort} onSort={changeSort} /> : <TransactionList {...list} />}
                <Pager page={page} size={size} sizes={SIZES} count={count} busy={query.loading} onPage={changePage} onSize={changeSize} />
              </div>
            </>
          )
        }}
      </QueryView>

      {form && <TransactionForm tx={form.tx} categories={categories} wallets={wallets} onClose={() => setForm(null)} onSaved={saved} />}
      {deleting && (
        <FormModal title="Hapus transaksi?" submitLabel="Hapus" danger onClose={() => setDeleting(null)} onSubmit={remove}>
          <p className="text-sm"><b>{deleting.note || deleting.categories?.name}</b> sebesar <b>{rupiah(deleting.amount)}</b> ({formatDate(deleting.tx_date)}) akan dihapus permanen.</p>
        </FormModal>
      )}
    </>
  )
}
