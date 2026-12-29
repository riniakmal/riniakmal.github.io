import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, NotebookPen, Plus, Receipt, Wallet } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { addMonths, isoDate, monthEnd, monthLabel, monthStart, rupiah } from '../lib/format.js'
import { Empty, PageHeader, QueryView, btn, card, iconBtn } from '../components/ui.jsx'
import { MonthlyChart } from '../components/charts.jsx'
import { TX_SELECT, TransactionForm, TransactionList } from '../components/Transactions.jsx'
import { BudgetCard, fetchBudget } from '../components/Budget.jsx'
import { SavingsCard } from '../components/Savings.jsx'
import { applyScope } from '../lib/scope.js'

function Stat({ label, value, sub, icon: Icon, tone }) {
  return (
    <div className={`${card} p-4 sm:p-5`}>
      <div className="flex items-center gap-2.5"><span className={`flex h-9 w-9 items-center justify-center rounded-xl ${tone}`}><Icon size={18} /></span><p className="text-sm text-slate-600">{label}</p></div>
      <p className="mt-3 break-words text-2xl font-bold text-slate-900">{value}</p>
      <p className="mt-1 text-xs text-slate-500">{sub}</p>
    </div>
  )
}

const Panel = ({ title, link, children }) => (
  <section className={`${card} min-w-0`}>
    <div className="flex items-center justify-between px-4 pb-1 pt-4"><h2 className="font-semibold text-slate-900">{title}</h2>{link && <a href={link} className="text-sm font-semibold text-sky-700 hover:underline">Lihat semua</a>}</div>
    {children}
  </section>
)

const versus = (now, before) => (before ? `${now >= before ? 'Naik' : 'Turun'} ${rupiah(Math.abs(now - before))} dari bulan lalu` : 'Belum ada data bulan lalu')

export default function DashboardPage({ profile, categories, wallets, notify }) {
  const [month, setMonth] = useState(monthStart())
  const [adding, setAdding] = useState(false)

  const query = useQuery(async () => {
    const [summary, recent, notes, budget] = await Promise.all([
      run(supabase.rpc('dashboard_summary', { p_month: month, p_scope: 'all' })),
      run(applyScope(supabase.from('transactions').select(TX_SELECT), 'all', profile.id)
        .gte('tx_date', month).lte('tx_date', monthEnd(month))
        .order('tx_date', { ascending: false }).order('created_at', { ascending: false }).limit(5)),
      run(supabase.from('notes').select('id,title,note_items(is_done)').order('created_at', { ascending: false }).limit(30)),
      fetchBudget(month),
    ])
    const open = notes.map((n) => ({ ...n, left: n.note_items.filter((i) => !i.is_done).length })).filter((n) => n.left)
    return { summary, recent, budget, notes: open.slice(0, 5) }
  }, [month, profile.id])

  return (
    <>
      <PageHeader title={`Halo, ${profile.full_name}`} sub="Ringkasan keuangan Anda">
        <button className={btn.primary} onClick={() => setAdding(true)}><Plus size={17} /> Tambah transaksi</button>
      </PageHeader>

      <div className="mb-4 flex">
        <div className="flex items-center rounded-xl border border-sky-200 bg-white p-0.5">
          <button className={iconBtn} onClick={() => setMonth(addMonths(month, -1))} aria-label="Bulan sebelumnya"><ChevronLeft size={18} /></button>
          <span className="w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
          <button className={iconBtn} onClick={() => setMonth(addMonths(month, 1))} disabled={month >= monthStart(isoDate())} aria-label="Bulan berikutnya"><ChevronRight size={18} /></button>
        </div>
      </div>

      <QueryView query={query}>
        {({ summary, recent, notes, budget }) => {
          const now = summary.months.at(-1)
          const cash = summary.balance - summary.savings
          const prev = summary.months.at(-2)
          return (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                <Stat label="Uang tersedia" value={rupiah(cash)} sub={<>Total dengan tabungan: <span className="whitespace-nowrap">{rupiah(summary.balance)}</span></>} icon={Wallet} tone="bg-sky-100 text-sky-700" />
                <SavingsCard savings={summary.savings} cash={cash} canManage={profile.role !== 'user'} isCurrent={month === monthStart()} sub={`Sampai akhir ${monthLabel(month)}`} onSaved={(msg) => { notify(msg); query.reload() }} />
                <Stat label="Uang masuk" value={rupiah(now.in)} sub={versus(now.in, prev.in)} icon={ArrowDownLeft} tone="bg-emerald-50 text-emerald-700" />
                <Stat label="Uang keluar" value={rupiah(now.out)} sub={versus(now.out, prev.out)} icon={ArrowUpRight} tone="bg-rose-50 text-rose-600" />
              </div>
              <BudgetCard budget={budget} income={now.in} title={month === monthStart() ? 'Anggaran bulan ini' : `Anggaran ${monthLabel(month)}`} canManage={profile.role !== 'user'} isCurrent={month === monthStart()} onSaved={(msg) => { notify(msg); query.reload() }} />
              <div className="grid items-start gap-4 lg:grid-cols-5">
                <div className="min-w-0 space-y-4 lg:col-span-3">
                  <Panel title="6 bulan terakhir"><div className="p-4"><MonthlyChart months={summary.months} /></div></Panel>
                  <Panel title="Transaksi terakhir" link="#/transaksi">{recent.length ? <TransactionList rows={recent} /> : <Empty icon={Receipt}>Belum ada transaksi bulan ini.</Empty>}</Panel>
                </div>
                <div className="min-w-0 lg:col-span-2">
                  <Panel title="Catatan belum selesai" link="#/catatan">
                    {notes.length ? <ul className="divide-y divide-sky-50">{notes.map((n) => <li key={n.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="min-w-0 truncate font-medium">{n.title}</span><span className="shrink-0 text-xs text-slate-500">{n.left} belum</span></li>)}</ul> : <Empty icon={NotebookPen}>Tidak ada yang perlu diselesaikan.</Empty>}
                  </Panel>
                </div>
              </div>
            </div>
          )
        }}
      </QueryView>

      {adding && <TransactionForm categories={categories} wallets={wallets} onClose={() => setAdding(false)} onSaved={(msg) => { setAdding(false); notify(msg); query.reload() }} />}
    </>
  )
}
