import { useState } from 'react'
import { FileSpreadsheet, Plus, Receipt } from 'lucide-react'
import { errMsg, fetchAll, likePattern, run, supabase } from '../lib/supabase.js'
import { useMedia, useQuery } from '../lib/hooks.js'
import { applyScope } from '../lib/scope.js'
import { formatDate, rupiah } from '../lib/format.js'
import { Empty, Field, FormModal, PageHeader, Pager, QueryView, Spinner, btn, card, inputCls } from '../components/ui.jsx'
import { exportTransactions } from '../lib/exportExcel.js'
import { QuickDates, SIZES, SearchField, SortSelect, dateRanges, useList } from '../components/table.jsx'
import { DEFAULT_SORT, SORT_OPTIONS, TX_SELECT, TransactionForm, TransactionList, TransactionTable, applySort } from '../components/Transactions.jsx'

const sumByKind = (rows) => rows.reduce((sum, r) => ({ ...sum, [r.kind]: sum[r.kind] + r.amount }), { in: 0, out: 0 })

const Total = ({ label, value, dot }) => (
  <div className="min-w-0">
    <p className="flex items-center gap-1.5 text-xs text-slate-500">{dot && <i className={`h-2 w-2 rounded-full ${dot}`} />}{label}</p>
    <p className="mt-0.5 break-words text-sm font-bold text-slate-900 sm:text-lg">{rupiah(value)}</p>
  </div>
)

export default function TransactionsPage({ profile, categories, wallets, notify }) {
  const [f, setF] = useState(() => ({ ...dateRanges().now, kind: '' }))
  const list = useList({ sizeKey: 'catatan-keuangan.baris', defaultSort: DEFAULT_SORT })
  const { term, page, setPage, size, sort } = list
  const wide = useMedia('(min-width: 768px)')
  const [form, setForm] = useState(null) // { tx } saat formulir terbuka
  const [deleting, setDeleting] = useState(null)
  const [exporting, setExporting] = useState(false)
  const isSuper = profile.role === 'super_admin'

  const set = (patch) => { setF((v) => ({ ...v, ...patch })); setPage(0) }

  /** Transaksi sesuai semua filter di layar; dipakai daftar, total, dan export supaya selalu cocok. */
  const filtered = (columns, options) => {
    let q = applyScope(supabase.from('transactions').select(columns, options), 'all', profile.id)
    if (f.from) q = q.gte('tx_date', f.from)
    if (f.to) q = q.lte('tx_date', f.to)
    if (f.kind) q = q.eq('kind', f.kind)
    if (term) q = q.ilike('note', likePattern(term))
    return q
  }

  const query = useQuery(async () => {
    const [rows, amounts] = await Promise.all([
      list.load(() => applySort(filtered(TX_SELECT, { count: 'exact' }), sort)),
      fetchAll(() => filtered('id,kind,amount').order('id')),
    ])
    return { ...rows, totals: sumByKind(amounts) }
  }, [f, term, page, size, sort, profile.id])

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
        <div className="col-span-full sm:max-w-md"><QuickDates from={f.from} to={f.to} onChange={set} /></div>
        <Field label="Dari"><input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputCls} /></Field>
        <Field label="Sampai"><input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputCls} /></Field>
        <Field label="Jenis">
          <select value={f.kind} onChange={(e) => set({ kind: e.target.value })} className={inputCls}><option value="">Semua jenis</option><option value="in">Uang masuk</option><option value="out">Uang keluar</option></select>
        </Field>
        <SearchField label="Cari keterangan" placeholder="Mis. belanja" list={list} />
      </div>

      <QueryView query={query}>
        {({ rows, count, totals }) => {
          const table = { rows, canEdit: (t) => isSuper || t.user_id === profile.id, onEdit: (tx) => setForm({ tx }), onDelete: setDeleting }
          return (
            <>
              <div className={`${card} mb-4 grid grid-cols-3 gap-3 p-4`}>
                <Total label="Uang masuk" value={totals.in} dot="bg-[#14a38b]" />
                <Total label="Uang keluar" value={totals.out} dot="bg-[#e8604c]" />
                <Total label="Selisih" value={totals.in - totals.out} />
              </div>
              <div ref={list.ref} className={`${card} scroll-mt-20 lg:scroll-mt-4`}>
                <div className="flex min-h-12 items-center justify-between gap-3 border-b border-sky-100 px-4 py-2 text-sm text-slate-500">
                  <p>{count} transaksi</p>
                  {!wide && rows.length > 1 && <SortSelect sort={sort} onSort={list.onSort} options={SORT_OPTIONS} />}
                </div>
                {rows.length === 0 ? <Empty icon={Receipt}>Tidak ada transaksi yang cocok.</Empty>
                  : wide ? <TransactionTable {...table} sort={sort} onSort={list.onSort} /> : <TransactionList {...table} />}
                <Pager page={page} size={size} sizes={SIZES} count={count} busy={query.loading} onPage={list.onPage} onSize={list.onSize} />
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
