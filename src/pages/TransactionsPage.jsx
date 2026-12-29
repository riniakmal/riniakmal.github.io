import { useEffect, useState } from 'react'
import { ChevronLeft, ChevronRight, Plus, Receipt, Search } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { applyScope } from '../lib/scope.js'
import { formatDate, isoDate, monthEnd, monthStart, rupiah } from '../lib/format.js'
import { Empty, Field, FormModal, PageHeader, QueryView, btn, card, inputCls } from '../components/ui.jsx'
import { TX_SELECT, TransactionForm, TransactionList } from '../components/Transactions.jsx'

const PAGE_SIZE = 20

export default function TransactionsPage({ profile, categories, wallets, members, notify }) {
  const initial = { from: monthStart(), to: monthEnd(isoDate()), kind: '', category: '', wallet: '', scope: 'all', member: '' }
  const [f, setF] = useState(initial)
  const [search, setSearch] = useState('')
  const [term, setTerm] = useState('')
  const [page, setPage] = useState(0)
  const [form, setForm] = useState(null) // { tx } saat formulir terbuka
  const [deleting, setDeleting] = useState(null)
  const isSuper = profile.role === 'super_admin'

  // Dompet pribadi anggota lain hanya muncul di filter bila super admin memilih anggotanya.
  const filterWallets = wallets.filter((w) => w.is_shared || w.user_id === (f.member || profile.id))

  const set = (patch) => { setF((v) => ({ ...v, ...patch })); setPage(0) }
  useEffect(() => { const t = setTimeout(() => { setTerm(search.trim()); setPage(0) }, 350); return () => clearTimeout(t) }, [search])

  const query = useQuery(async () => {
    let q = supabase.from('transactions').select(TX_SELECT, { count: 'exact' })
    // Memilih satu anggota menampilkan semua catatannya yang boleh dilihat (RLS yang membatasi).
    if (f.member) {
      q = q.eq('user_id', f.member)
      if (f.scope !== 'all') q = q.eq('is_shared', f.scope === 'shared')
    } else q = applyScope(q, f.scope, profile.id)
    if (f.from) q = q.gte('tx_date', f.from)
    if (f.to) q = q.lte('tx_date', f.to)
    if (f.kind) q = q.eq('kind', f.kind)
    if (f.category) q = q.eq('category_id', f.category)
    if (f.wallet) q = q.eq('wallet_id', f.wallet)
    if (term) q = q.ilike('note', `%${term.replace(/[\\%_]/g, '\\$&')}%`)
    return run(q.order('tx_date', { ascending: false }).order('created_at', { ascending: false }).order('id')
      .range(page * PAGE_SIZE, page * PAGE_SIZE + PAGE_SIZE - 1))
  }, [f, term, page, profile.id])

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
        <button className={btn.primary} onClick={() => setForm({})}><Plus size={17} /> Tambah transaksi</button>
      </PageHeader>

      <div className={`${card} mb-4 grid grid-cols-2 gap-3 p-4 md:grid-cols-4`}>
        <Field label="Dari"><input type="date" value={f.from} max={f.to || undefined} onChange={(e) => set({ from: e.target.value })} className={inputCls} /></Field>
        <Field label="Sampai"><input type="date" value={f.to} min={f.from || undefined} onChange={(e) => set({ to: e.target.value })} className={inputCls} /></Field>
        <Field label="Jenis">
          <select value={f.kind} onChange={(e) => set({ kind: e.target.value, category: '' })} className={inputCls}><option value="">Semua jenis</option><option value="in">Uang masuk</option><option value="out">Uang keluar</option></select>
        </Field>
        <Field label="Kategori">
          <select value={f.category} onChange={(e) => set({ category: e.target.value })} className={inputCls}>
            <option value="">Semua kategori</option>
            {[['in', 'Uang masuk'], ['out', 'Uang keluar']].filter(([k]) => !f.kind || f.kind === k).map(([k, label]) => (
              <optgroup key={k} label={label}>{categories.filter((c) => c.kind === k).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>
            ))}
          </select>
        </Field>
        <Field label="Dompet">
          <select value={f.wallet} onChange={(e) => set({ wallet: e.target.value })} className={inputCls}><option value="">Semua dompet</option>{filterWallets.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
        </Field>
        <Field label="Catatan">
          <select value={f.scope} onChange={(e) => set({ scope: e.target.value })} className={inputCls}><option value="all">Semua</option><option value="shared">Bersama</option><option value="private">Pribadi</option></select>
        </Field>
        <Field label="Anggota">
          <select value={f.member} onChange={(e) => set({ member: e.target.value, wallet: '' })} className={inputCls}><option value="">Semua anggota</option>{members.map((m) => <option key={m.id} value={m.id}>{m.full_name}</option>)}</select>
        </Field>
        <div>
          <Field label="Cari keterangan">
            <span className="relative block"><Search size={16} className="absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" /><input type="search" value={search} onChange={(e) => setSearch(e.target.value)} placeholder="Mis. belanja" className={`${inputCls} pl-9`} /></span>
          </Field>
        </div>
        {isSuper && <p className="col-span-full text-xs text-slate-500">Sebagai super admin, pilih nama anggota untuk melihat catatan pribadinya juga.</p>}
      </div>

      <QueryView query={query}>
        {({ rows, count }) => {
          const pages = Math.max(1, Math.ceil(count / PAGE_SIZE))
          return (
            <>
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

      {form && <TransactionForm tx={form.tx} categories={categories} wallets={wallets} myId={profile.id} onClose={() => setForm(null)} onSaved={saved} />}
      {deleting && (
        <FormModal title="Hapus transaksi?" submitLabel="Hapus" danger onClose={() => setDeleting(null)} onSubmit={remove}>
          <p className="text-sm"><b>{deleting.note || deleting.categories?.name}</b> sebesar <b>{rupiah(deleting.amount)}</b> ({formatDate(deleting.tx_date)}) akan dihapus permanen.</p>
        </FormModal>
      )}
    </>
  )
}
