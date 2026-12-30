import { useState } from 'react'
import { Archive, FileSpreadsheet, Trash2 } from 'lucide-react'
import { errMsg, fetchAll, run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { monthLabel, rupiah } from '../lib/format.js'
import { exportEntries } from '../lib/exportExcel.js'
import { Empty, Field, FormModal, PageHeader, Pager, QueryView, Segmented, Spinner, btn, card, inputCls } from '../components/ui.jsx'
import { DEFAULT_SORT, ENTRY_SELECT, EntryTable, sortEntries } from '../components/Entries.jsx'

const KINDS = [['in', 'Pemasukan'], ['out', 'Pengeluaran'], ['next', 'Bulan Depan']]
const SIZE = 25

function Rows({ archive, kind }) {
  const [page, setPage] = useState(0)
  const [sort, setSort] = useState(DEFAULT_SORT)
  const query = useQuery(() => run(sortEntries(supabase.from('entries').select(ENTRY_SELECT, { count: 'exact' }).eq('archive_id', archive).eq('kind', kind), sort).range(page * SIZE, page * SIZE + SIZE - 1)), [page, sort])
  return (
    <QueryView query={query}>
      {({ rows, count }) => (
        <div className={`${card} overflow-hidden`}>
          {count === 0 ? <Empty icon={Archive}>Tidak ada data.</Empty> : <EntryTable rows={rows.map((r) => ({ ...r, moved_to: null }))} start={page * SIZE} sort={sort} onSort={(s) => { setSort(s); setPage(0) }} />}
          <Pager page={page} size={SIZE} count={count} busy={query.loading} onPage={setPage} />
        </div>
      )}
    </QueryView>
  )
}

/** Data yang sudah dikosongkan, per periode. Khusus super admin dan tidak bisa diubah, hanya dihapus per bulan. */
export default function ArchivePage({ notify }) {
  const [picked, setPicked] = useState(null)
  const [kind, setKind] = useState('in')
  const [exporting, setExporting] = useState(false)
  const [deleting, setDeleting] = useState(null) // arsip yang akan dihapus
  const query = useQuery(() => run(supabase.rpc('archive_list')), [])
  const exportExcel = async (a) => {
    setExporting(true)
    try {
      const rows = await fetchAll(() => supabase.from('entries').select(ENTRY_SELECT).eq('archive_id', a.id).order('id'))
      await exportEntries(`arsip_${a.period.slice(0, 7)}`, KINDS.map(([k, title]) => ({ title, rows: rows.filter((r) => r.kind === k) })))
      notify('Arsip diexport ke Excel.')
    } catch (e) { notify(`Export gagal. ${errMsg(e)}`, 'error') } finally { setExporting(false) }
  }
  const remove = async () => {
    await run(supabase.rpc('delete_archive', { p_id: deleting.id }))
    notify(`Arsip ${monthLabel(deleting.period)} dihapus.`)
    setDeleting(null)
    setPicked(null)
    query.reload()
  }
  return (
    <>
      <PageHeader title="Arsip" sub="Data yang sudah dikosongkan. Hanya Anda yang bisa melihatnya." back="admin" />
      <QueryView query={query}>
        {(list) => {
          if (!list.length) return <div className={card}><Empty icon={Archive}>Belum ada arsip.</Empty></div>
          const a = list.find((x) => x.id === picked) ?? list[0]
          return (
            <div className="space-y-4">
              <div className={`${card} space-y-4 p-4`}>
                <div className="flex flex-wrap items-end gap-3">
                  <div className="min-w-48 flex-1 sm:max-w-xs"><Field label="Periode"><select value={a.id} onChange={(e) => setPicked(Number(e.target.value))} className={inputCls}>{list.map((x) => <option key={x.id} value={x.id}>{monthLabel(x.period)}</option>)}</select></Field></div>
                  <button className={btn.secondary} onClick={() => exportExcel(a)} disabled={exporting}>{exporting ? <Spinner size={17} /> : <FileSpreadsheet size={17} />} Export Excel</button>
                  <button className={`${btn.secondary} !border-red-200 !text-red-700 hover:!bg-red-50`} onClick={() => setDeleting(a)}><Trash2 size={17} /> Hapus arsip</button>
                </div>
                <dl className="grid gap-3 sm:grid-cols-3">
                  {[['Pemasukan', a.in], ['Pengeluaran', a.out], ['Sisa saldo', a.in - a.out]].map(([label, value]) => <div key={label} className="flex justify-between gap-3 sm:block"><dt className="text-sm text-slate-600">{label}</dt><dd className="font-bold tabular-nums text-slate-900 sm:text-lg">{rupiah(value)}</dd></div>)}
                </dl>
              </div>
              <Segmented label="Jenis data" value={kind} onChange={setKind} options={KINDS} />
              <Rows key={`${a.id}-${kind}`} archive={a.id} kind={kind} />
            </div>
          )
        }}
      </QueryView>
      {deleting && (
        <FormModal title={`Hapus arsip ${monthLabel(deleting.period)}?`} submitLabel="Hapus arsip" danger onClose={() => setDeleting(null)} onSubmit={remove}>
          <p className="text-sm">Pemasukan <b>{rupiah(deleting.in)}</b> dan Pengeluaran <b>{rupiah(deleting.out)}</b> beserta seluruh isi arsip bulan ini akan dihapus permanen.</p>
          <p className="text-sm text-slate-600">Data tidak bisa dikembalikan. Bila masih diperlukan, tekan Batal lalu Export Excel dulu.</p>
        </FormModal>
      )}
    </>
  )
}
