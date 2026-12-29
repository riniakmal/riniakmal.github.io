import { useState } from 'react'
import { CalendarDays, Check, ListChecks, Pencil, Plus, Trash2 } from 'lucide-react'
import { errMsg, run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { applyScope } from '../lib/scope.js'
import { formatDate, isoDate } from '../lib/format.js'
import { Empty, Field, FormModal, PageHeader, PrivateBadge, QueryView, Segmented, SharedPicker, btn, card, iconBtn, inputCls } from '../components/ui.jsx'

const PRIORITY = {
  1: ['Tinggi', 'bg-rose-50 text-rose-700'],
  2: ['Sedang', 'bg-amber-50 text-amber-800'],
  3: ['Rendah', 'bg-sky-100 text-sky-800'],
}

export function DueLabel({ date, done }) {
  if (!date) return null
  const today = isoDate()
  const late = !done && date < today
  return <span className={`inline-flex shrink-0 items-center gap-1 text-xs ${late ? 'font-semibold text-rose-700' : 'text-slate-500'}`}><CalendarDays size={13} />{late ? 'Terlambat, ' : ''}{date === today ? 'Hari ini' : formatDate(date)}</span>
}

function TaskForm({ task, canChangeShared, onClose, onSaved }) {
  const [f, setF] = useState(() => ({ title: task?.title ?? '', note: task?.note ?? '', due_date: task?.due_date ?? '', priority: task?.priority ?? 2, is_shared: task?.is_shared ?? true }))
  const set = (patch) => setF((v) => ({ ...v, ...patch }))
  const save = async () => {
    const row = { ...f, title: f.title.trim(), note: f.note.trim(), due_date: f.due_date || null }
    if (!row.title) throw new Error('Nama tugas wajib diisi.')
    if (task) await run(supabase.from('tasks').update(row).eq('id', task.id).select('id').single())
    else await run(supabase.from('tasks').insert(row))
    onSaved(task ? 'Tugas diperbarui.' : 'Tugas ditambahkan.')
  }
  return (
    <FormModal title={task ? 'Ubah tugas' : 'Tambah tugas'} onClose={onClose} onSubmit={save}>
      <Field label="Tugas"><input autoFocus required maxLength={120} value={f.title} onChange={(e) => set({ title: e.target.value })} placeholder="Mis. bayar listrik" className={inputCls} /></Field>
      <Field label="Catatan (opsional)"><textarea rows={2} maxLength={500} value={f.note} onChange={(e) => set({ note: e.target.value })} className={inputCls} /></Field>
      <Field label="Tenggat (opsional)"><input type="date" value={f.due_date} onChange={(e) => set({ due_date: e.target.value })} className={inputCls} /></Field>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Prioritas</span>
        <Segmented label="Prioritas" value={f.priority} onChange={(priority) => set({ priority })} options={[1, 2, 3].map((p) => [p, PRIORITY[p][0]])} />
      </div>
      {canChangeShared && <SharedPicker value={f.is_shared} onChange={(is_shared) => set({ is_shared })} />}
    </FormModal>
  )
}

export default function TasksPage({ profile, notify }) {
  const [done, setDone] = useState(false)
  const [scope, setScope] = useState('all')
  const [form, setForm] = useState(null)
  const [deleting, setDeleting] = useState(null)
  const [busyId, setBusyId] = useState(null)

  const query = useQuery(async () => {
    let q = applyScope(supabase.from('tasks').select('*,profiles(full_name)'), scope, profile.id).eq('is_done', done)
    q = done ? q.order('created_at', { ascending: false }) : q.order('due_date', { nullsFirst: false }).order('priority').order('created_at')
    return run(q.limit(200))
  }, [done, scope, profile.id])

  const owns = (t) => t.user_id === profile.id || profile.role === 'super_admin'
  const toggle = async (t) => {
    setBusyId(t.id)
    try {
      await run(supabase.from('tasks').update({ is_done: !t.is_done }).eq('id', t.id).select('id').single())
      notify(t.is_done ? 'Tugas dibuka lagi.' : 'Tugas selesai.')
      await query.reload()
    } catch (e) { notify(errMsg(e), 'error') } finally { setBusyId(null) }
  }
  const remove = async () => {
    await run(supabase.from('tasks').delete().eq('id', deleting.id).select('id').single())
    setDeleting(null)
    notify('Tugas dihapus.')
    query.reload()
  }

  return (
    <>
      <PageHeader title="Tugas" sub="Checklist pribadi dan keluarga">
        <button className={btn.primary} onClick={() => setForm({})}><Plus size={17} /> Tambah tugas</button>
      </PageHeader>
      <div className="mb-4 flex flex-wrap gap-3">
        <Segmented label="Status" value={done} onChange={setDone} options={[[false, 'Belum selesai'], [true, 'Selesai']]} />
        <Segmented label="Tampilkan" value={scope} onChange={setScope} options={[['all', 'Semua'], ['shared', 'Bersama'], ['private', 'Pribadi']]} />
      </div>
      <QueryView query={query}>
        {(rows) => (
          <div className={card}>
            {rows.length === 0 ? <Empty icon={ListChecks}>{done ? 'Belum ada tugas yang selesai.' : 'Tidak ada tugas. Silakan tambah yang baru.'}</Empty> : (
              <ul className="divide-y divide-sky-50">
                {rows.map((t) => (
                  <li key={t.id} className="flex items-start gap-3 px-4 py-3">
                    <button role="checkbox" aria-checked={t.is_done} aria-label={`Selesai: ${t.title}`} disabled={busyId === t.id} onClick={() => toggle(t)}
                      className={`mt-0.5 flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 ${t.is_done ? 'border-sky-400 bg-sky-300 text-sky-950' : 'border-sky-400 hover:bg-sky-100'}`}>
                      {t.is_done && <Check size={15} strokeWidth={3} />}
                    </button>
                    <div className="min-w-0 flex-1">
                      <p className={`break-words text-sm font-semibold ${t.is_done ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{t.title}</p>
                      {t.note && <p className="mt-0.5 whitespace-pre-line break-words text-sm text-slate-600">{t.note}</p>}
                      <p className="mt-1.5 flex flex-wrap items-center gap-2 text-xs text-slate-500">
                        <span className={`rounded-md px-1.5 py-0.5 font-medium ${PRIORITY[t.priority][1]}`}>{PRIORITY[t.priority][0]}</span>
                        <DueLabel date={t.due_date} done={t.is_done} /><span>{t.profiles?.full_name}</span>{!t.is_shared && <PrivateBadge />}
                      </p>
                    </div>
                    <span className="-mr-2 flex shrink-0">
                      <button className={iconBtn} onClick={() => setForm({ task: t })} aria-label="Ubah tugas"><Pencil size={16} /></button>
                      {owns(t) && <button className={iconBtn} onClick={() => setDeleting(t)} aria-label="Hapus tugas"><Trash2 size={16} /></button>}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}
      </QueryView>
      {form && <TaskForm task={form.task} canChangeShared={!form.task || owns(form.task)} onClose={() => setForm(null)} onSaved={(msg) => { setForm(null); notify(msg); query.reload() }} />}
      {deleting && <FormModal title="Hapus tugas?" submitLabel="Hapus" danger onClose={() => setDeleting(null)} onSubmit={remove}><p className="text-sm"><b>{deleting.title}</b> akan dihapus permanen.</p></FormModal>}
    </>
  )
}
