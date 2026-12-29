import { useState } from 'react'
import { Check, NotebookPen, Pencil, Plus, Trash2, X } from 'lucide-react'
import { errMsg, run, supabase } from '../lib/supabase.js'
import { useQuery } from '../lib/hooks.js'
import { Empty, Field, FormModal, Modal, Notice, PageHeader, QueryView, btn, card, iconBtn, inputCls } from '../components/ui.jsx'

const PREVIEW = 4

function NoteForm({ note, onClose, onSaved }) {
  const [title, setTitle] = useState(note?.title ?? '')
  const save = async () => {
    const row = { title: title.trim() }
    if (!row.title) throw new Error('Judul wajib diisi.')
    const saved = note
      ? await run(supabase.from('notes').update(row).eq('id', note.id).select('id').single())
      : await run(supabase.from('notes').insert(row).select('id').single())
    await onSaved(saved.id)
  }
  return (
    <FormModal title={note ? 'Ubah judul' : 'Tambah catatan'} onClose={onClose} onSubmit={save}>
      <Field label="Judul catatan"><input autoFocus required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Mis. Belanja bulanan" className={inputCls} /></Field>
    </FormModal>
  )
}

function Item({ item, onToggle, onRemove }) {
  return (
    <li className="flex items-center gap-1">
      <button role="checkbox" aria-checked={item.is_done} onClick={() => onToggle(item)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-left text-sm transition hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 border-sky-400 ${item.is_done ? 'bg-sky-300 text-sky-950' : ''}`}>{item.is_done && <Check size={15} strokeWidth={3} />}</span>
        <span className={`min-w-0 break-words ${item.is_done ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{item.text}</span>
      </button>
      <button className={`${iconBtn} -mr-2`} onClick={() => onRemove(item)} aria-label={`Hapus ${item.text}`}><X size={16} /></button>
    </li>
  )
}

/** Popup isi catatan. Perubahan langsung tampil, lalu disimpan; bila gagal, data dimuat ulang. */
function NoteModal({ note, canDelete, setItems, reload, onClose, onRename, onDelete }) {
  const [text, setText] = useState('')
  const [error, setError] = useState('')
  const todo = note.note_items.filter((i) => !i.is_done)
  const done = note.note_items.filter((i) => i.is_done)

  const attempt = async (action, undo) => {
    setError('')
    try { await action() } catch (e) { setError(errMsg(e)); undo?.(); reload() }
  }
  const add = (e) => {
    e.preventDefault()
    const value = text.trim()
    if (!value) return
    setText('')
    attempt(async () => {
      const item = await run(supabase.from('note_items').insert({ note_id: note.id, text: value }).select('id,text,is_done').single())
      setItems((items) => [...items, item])
    }, () => setText((now) => now || value))
  }
  const toggle = (item) => {
    const is_done = !item.is_done
    setItems((items) => items.map((i) => (i.id === item.id ? { ...i, is_done } : i)))
    attempt(() => run(supabase.from('note_items').update({ is_done }).eq('id', item.id).select('id').single()))
  }
  const remove = (item) => {
    setItems((items) => items.filter((i) => i.id !== item.id))
    attempt(() => run(supabase.from('note_items').delete().eq('id', item.id)))
  }

  return (
    <Modal title={note.title} onClose={onClose}>
      <form onSubmit={add} className="flex gap-2">
        <input autoFocus aria-label="Tambah isi catatan" maxLength={200} value={text} onChange={(e) => setText(e.target.value)} placeholder="Mis. beras 5 kg" className={inputCls} />
        <button type="submit" disabled={!text.trim()} className={`${btn.primary} shrink-0`} aria-label="Tambahkan"><Plus size={18} /></button>
      </form>
      {error && <div className="mt-3"><Notice>{error}</Notice></div>}

      <section aria-label="Belum" className="mt-5">
        <h3 className="mb-1 text-sm font-bold text-sky-900">Belum ({todo.length})</h3>
        {todo.length ? <ul>{todo.map((i) => <Item key={i.id} item={i} onToggle={toggle} onRemove={remove} />)}</ul>
          : <p className="py-2 text-sm text-slate-500">{done.length ? 'Semua sudah selesai.' : 'Masih kosong. Tulis isi pertamanya di atas.'}</p>}
      </section>
      {done.length > 0 && (
        <section aria-label="Sudah" className="mt-4 border-t border-sky-100 pt-4">
          <h3 className="mb-1 text-sm font-bold text-slate-500">Sudah ({done.length})</h3>
          <ul>{done.map((i) => <Item key={i.id} item={i} onToggle={toggle} onRemove={remove} />)}</ul>
        </section>
      )}

      <div className="mt-5 flex items-center gap-2 border-t border-sky-100 pt-4">
        <span className="min-w-0 flex-1 truncate text-xs text-slate-500">Dibuat {note.profiles?.full_name}</span>
        <button className={iconBtn} onClick={onRename} aria-label="Ubah judul" title="Ubah judul"><Pencil size={16} /></button>
        {canDelete && <button className={iconBtn} onClick={onDelete} aria-label="Hapus catatan" title="Hapus catatan"><Trash2 size={16} /></button>}
      </div>
    </Modal>
  )
}

function NoteCard({ note, onOpen }) {
  const todo = note.note_items.filter((i) => !i.is_done)
  const total = note.note_items.length
  return (
    <button onClick={onOpen} className={`${card} flex h-full w-full flex-col p-4 text-left transition hover:border-sky-300 hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500`}>
      <span className="block w-full break-words font-semibold text-slate-900">{note.title}</span>
      <span className="mt-2 block w-full flex-1 space-y-1 text-sm text-slate-600">
        {todo.slice(0, PREVIEW).map((i) => <span key={i.id} className="flex items-center gap-2"><span className="h-3.5 w-3.5 shrink-0 rounded border-2 border-sky-300" /><span className="truncate">{i.text}</span></span>)}
        {todo.length > PREVIEW && <span className="block text-xs text-slate-500">+{todo.length - PREVIEW} lainnya</span>}
      </span>
      <span className="mt-3 block text-xs font-medium text-sky-800">{total === 0 ? 'Masih kosong' : todo.length === 0 ? 'Semua selesai' : `${total - todo.length} dari ${total} selesai`}</span>
    </button>
  )
}

export default function NotesPage({ profile, notify }) {
  const [openId, setOpenId] = useState(null)
  const [mode, setMode] = useState(null) // 'new' | 'rename' | 'delete'
  const query = useQuery(async () => {
    const notes = await run(supabase.from('notes').select('id,user_id,title,profiles(full_name),note_items(id,text,is_done)').order('created_at', { ascending: false }))
    return notes.map((n) => ({ ...n, note_items: n.note_items.sort((a, b) => a.id - b.id) }))
  }, [])
  const note = query.data?.find((n) => n.id === openId)

  const setItems = (fn) => query.mutate((notes) => notes.map((n) => (n.id === openId ? { ...n, note_items: fn(n.note_items) } : n)))
  const saved = async (id) => { await query.reload(); setOpenId(id); setMode(null) }
  const remove = async () => {
    await run(supabase.from('notes').delete().eq('id', note.id).select('id').single())
    setMode(null)
    setOpenId(null)
    notify('Catatan dihapus.')
    query.reload()
  }

  return (
    <>
      <PageHeader title="Catatan">
        <button className={btn.primary} onClick={() => setMode('new')}><Plus size={17} /> Tambah catatan</button>
      </PageHeader>
      <QueryView query={query}>
        {(notes) => (notes.length === 0
          ? <div className={card}><Empty icon={NotebookPen}>Belum ada catatan.</Empty></div>
          : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{notes.map((n) => <li key={n.id}><NoteCard note={n} onOpen={() => { setOpenId(n.id); query.reload() }} /></li>)}</ul>)}
      </QueryView>

      {mode === 'new' && <NoteForm onClose={() => setMode(null)} onSaved={saved} />}
      {note && !mode && (
        <NoteModal note={note} canDelete={note.user_id === profile.id || profile.role === 'super_admin'} setItems={setItems} reload={query.reload}
          onClose={() => setOpenId(null)} onRename={() => setMode('rename')} onDelete={() => setMode('delete')} />
      )}
      {note && mode === 'rename' && <NoteForm note={note} onClose={() => setMode(null)} onSaved={saved} />}
      {note && mode === 'delete' && <FormModal title="Hapus catatan?" submitLabel="Hapus" danger onClose={() => setMode(null)} onSubmit={remove}><p className="text-sm"><b>{note.title}</b> beserta {note.note_items.length} isinya akan dihapus permanen.</p></FormModal>}
    </>
  )
}
