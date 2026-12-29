import { useState } from 'react'
import { ArrowDownLeft, ArrowUpRight, ChevronLeft, ChevronRight, ListChecks, Plus, Receipt, Wallet } from 'lucide-react'
import { run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { addMonths, isoDate, monthEnd, monthLabel, monthStart, rupiah } from '../lib/format.js'
import { Empty, PageHeader, QueryView, Segmented, btn, card, iconBtn } from '../components/ui.jsx'
import { CategoryBars, MonthlyChart } from '../components/charts.jsx'
import { TX_SELECT, TransactionForm, TransactionList } from '../components/Transactions.jsx'
import { WalletIcon } from '../components/wallets.jsx'
import { DueLabel } from './TasksPage.jsx'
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
  const [scope, setScope] = useState('all')
  const [adding, setAdding] = useState(false)

  const query = useQuery(async () => {
    const [summary, recent, tasks] = await Promise.all([
      run(supabase.rpc('dashboard_summary', { p_month: month, p_scope: scope })),
      run(applyScope(supabase.from('transactions').select(TX_SELECT), scope, profile.id)
        .gte('tx_date', month).lte('tx_date', monthEnd(month))
        .order('tx_date', { ascending: false }).order('created_at', { ascending: false }).limit(5)),
      run(applyScope(supabase.from('tasks').select('id,title,due_date'), scope, profile.id)
        .eq('is_done', false).order('due_date', { nullsFirst: false }).order('priority').limit(5)),
    ])
    return { summary, recent, tasks }
  }, [month, scope, profile.id])

  return (
    <>
      <PageHeader title={`Halo, ${profile.full_name}`} sub="Ringkasan keuangan Anda">
        <button className={btn.primary} onClick={() => setAdding(true)}><Plus size={17} /> Tambah transaksi</button>
      </PageHeader>

      <div className="mb-4 flex flex-wrap items-center gap-3">
        <div className="flex items-center rounded-xl border border-sky-200 bg-white p-0.5">
          <button className={iconBtn} onClick={() => setMonth(addMonths(month, -1))} aria-label="Bulan sebelumnya"><ChevronLeft size={18} /></button>
          <span className="w-36 text-center text-sm font-semibold">{monthLabel(month)}</span>
          <button className={iconBtn} onClick={() => setMonth(addMonths(month, 1))} disabled={month >= monthStart(isoDate())} aria-label="Bulan berikutnya"><ChevronRight size={18} /></button>
        </div>
        <Segmented label="Catatan yang dihitung" value={scope} onChange={setScope} options={[['all', 'Semua'], ['shared', 'Bersama'], ['private', 'Pribadi']]} />
      </div>

      <QueryView query={query}>
        {({ summary, recent, tasks }) => {
          const now = summary.months.at(-1)
          const prev = summary.months.at(-2)
          return (
            <div className="space-y-4">
              <div className="grid gap-4 sm:grid-cols-3">
                <Stat label="Saldo semua dompet" value={rupiah(summary.balance)} sub={`Sampai akhir ${monthLabel(month)}`} icon={Wallet} tone="bg-sky-100 text-sky-700" />
                <Stat label="Uang masuk" value={rupiah(now.in)} sub={versus(now.in, prev.in)} icon={ArrowDownLeft} tone="bg-emerald-50 text-emerald-700" />
                <Stat label="Uang keluar" value={rupiah(now.out)} sub={versus(now.out, prev.out)} icon={ArrowUpRight} tone="bg-rose-50 text-rose-600" />
              </div>
              {summary.wallets.length > 0 && (
                <Panel title="Saldo per dompet" link="#/dompet">
                  <ul className="grid gap-x-6 gap-y-3 p-4 sm:grid-cols-2 lg:grid-cols-3">
                    {summary.wallets.map((w) => (
                      <li key={w.id} className="flex items-center gap-3">
                        <WalletIcon kind={w.kind} />
                        <div className="min-w-0"><p className="truncate text-sm text-slate-600">{w.name}</p><p className="font-bold text-slate-900">{rupiah(w.balance)}</p></div>
                      </li>
                    ))}
                  </ul>
                </Panel>
              )}
              <div className="grid gap-4 lg:grid-cols-5">
                <div className="min-w-0 lg:col-span-3"><Panel title="6 bulan terakhir"><div className="p-4"><MonthlyChart months={summary.months} /></div></Panel></div>
                <div className="min-w-0 lg:col-span-2"><Panel title="Pengeluaran per kategori">{summary.categories.length ? <div className="p-4"><CategoryBars categories={summary.categories} /></div> : <Empty icon={Receipt}>Belum ada pengeluaran bulan ini.</Empty>}</Panel></div>
              </div>
              <div className="grid gap-4 lg:grid-cols-5">
                <div className="min-w-0 lg:col-span-3"><Panel title="Transaksi terakhir" link="#/transaksi">{recent.length ? <TransactionList rows={recent} /> : <Empty icon={Receipt}>Belum ada transaksi bulan ini.</Empty>}</Panel></div>
                <div className="min-w-0 lg:col-span-2">
                  <Panel title="Tugas belum selesai" link="#/tugas">
                    {tasks.length ? <ul className="divide-y divide-sky-50">{tasks.map((t) => <li key={t.id} className="flex items-center justify-between gap-3 px-4 py-3 text-sm"><span className="min-w-0 truncate font-medium">{t.title}</span><DueLabel date={t.due_date} /></li>)}</ul> : <Empty icon={ListChecks}>Semua tugas sudah beres.</Empty>}
                  </Panel>
                </div>
              </div>
            </div>
          )
        }}
      </QueryView>

      {adding && <TransactionForm categories={categories} wallets={wallets} myId={profile.id} onClose={() => setAdding(false)} onSaved={(msg) => { setAdding(false); notify(msg); query.reload() }} />}
    </>
  )
}
