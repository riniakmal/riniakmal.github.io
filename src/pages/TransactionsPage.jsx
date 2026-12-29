import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, FileSpreadsheet, Plus, Receipt, Search } from 'lucide-react'
import { errMsg, fetchAll, run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { applyScope } from '../lib/scope.js'
import { formatDate, isoDate, monthEnd, monthStart, rupiah } from '../lib/format.js'
import { Empty, Field, FormModal, PageHeader, QueryView, Spinner, btn, card, inputCls } from '../components/ui.jsx'
import { exportTransactions } from '../lib/exportExcel.js'
import { TX_SELECT, TransactionForm, TransactionList } from '../components/Transactions.jsx'

const PAGE_SIZE = 20

const sumByKind = (rows) => rows.reduce((sum, r) => ({ ...sum, [r.kind]: sum[r.kind] + r.amount }), { in: 0, out: 0 })

const Total = ({ label, value, dot }) => (
  <div className="min-w-0">
    <p className="flex items-center gap-1.5 text-xs text-slate-500">{dot && <i className={`h-2 w-2 rounded-full ${dot}`} />}{label}</p>
    <p className="mt-0.5 break-words text-sm font-bold text-slate-900 sm:text-lg">{rupiah(value)}</p>
  </div>
)

export default function TransactionsPage({ profile, categories, wallets, notify }) {
  const initial = { from: monthStart(), to: monthEnd(isoDate()), kind: '' }
  const [f, setF] = useState(initial)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(0)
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
    const [list, amounts] = await Promise.all([
      run(filtered(TX_SELECT, { count: 'exact' }).order('tx_date', { ascending: false }).order('created_at', { ascending: false }).order('id')
        .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1)),
      fetchAll(() => filtered('id,kind,amount').order('id')),
    ])
    return { ...list, totals: sumByKind(amounts) }
  }, [f, term, page, profile.id])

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
        <Field label="Dari"><input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputCls} /></Field>
        <Field label="Sampai"><input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputCls} /></Field>
        <Field label="Jenis">
          <select value={f.kind} onChange={(e) => set({ kind: e.target.value })} className={inputCls}><option value="">Semua jenis</option><option value="in">Uang masuk</option><option value="out">Uang keluar</option></select>
        </Field>
        <Field label="Cari keterangan">
          <span className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Mis. belanja" className={`${inputCls} pl-9`} /></span>
        </Field>
      </div>

      <QueryView query={query}>
        {({ rows, count, totals }) => {
          const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))
          return (
            <>
              <div className={`${card} mb-4 grid grid-cols-3 gap-3 p-4`}>
                <Total label="Uang masuk" value={totals.in} dot="bg-[#14a38b]" />
                <Total label="Uang keluar" value={totals.out} dot="bg-[#e8604c]" />
                <Total label="Selisih" value={totals.in - totals.out} />
              </div>
              <div className={card}>
                <p className="border-b border-sky-100 px-4 py-3 text-sm text-slate-500">{count} transaksi</p>
                {rows.length ? <TransactionList rows={rows} canEdit={(t) => isSuper || t.user_id === profile.id} onEdit={(tx) => setForm({ tx })} onDelete={setDeleting} /> : <Empty icon={Receipt}>Tidak ada transaksi yang cocok.</Empty>}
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

      {form && <TransactionForm tx={form.tx} categories={categories} wallets={wallets} onClose={() => setForm(null)} onSaved={saved} />}
      {deleting && (
        <FormModal title="Hapus transaksi?" submitLabel="Hapus" danger onClose={() => setDeleting(null)} onSubmit={remove}>
          <p className="text-sm"><b>{deleting.note || deleting.categories?.name}</b> sebesar <b>{rupiah(deleting.amount)}</b> ({formatDate(deleting.tx_date)}) akan dihapus permanen.</p>
        </FormModal>
      )}
    </>
  )
}
