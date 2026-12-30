import { useEffect, useRef, useState } from 'react'
import { AlignLeft, Check, ListChecks, NotebookPen, Palette, Pencil, Pin, Plus, Search, Trash2, X } from 'lucide-react'
import { errMsg, run, supabase } from '../lib/supabase.js'
import { useLiveTables, useQuery } from '../lib/hooks.js'
import { ClearableInput, Empty, Field, FormModal, Modal, Notice, PageHeader, QueryView, Segmented, btn, card, iconBtn, inputCls } from '../components/ui.jsx'

const PREVIEW = 4

/** Warna kartu: nama, latar, garis tepi. Kuncinya harus sama dengan aturan kolom notes.color di schema.sql. */
const COLORS = {
  white: ['Putih', '!bg-white', '!border-sky-100'],
  blue: ['Biru', '!bg-sky-200', '!border-sky-300'],
  green: ['Hijau', '!bg-emerald-100', '!border-emerald-200'],
  yellow: ['Kuning', '!bg-yellow-100', '!border-yellow-300'],
  orange: ['Oranye', '!bg-orange-100', '!border-orange-200'],
  pink: ['Merah muda', '!bg-pink-100', '!border-pink-200'],
  purple: ['Ungu', '!bg-violet-100', '!border-violet-200'],
  gray: ['Abu-abu', '!bg-slate-200', '!border-slate-300'],
}

function ColorPicker({ value, onChange }) {
  return (
    <div role="group" aria-label="Warna kartu" className="flex flex-wrap gap-2">
      {Object.entries(COLORS).map(([key, [label, bg]]) => (
        <button key={key} type="button" aria-pressed={value === key} aria-label={label} title={label} onClick={() => onChange(key)}
          className={`flex h-9 w-9 items-center justify-center rounded-full border-2 text-sky-950 transition focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500 focus-visible:ring-offset-2 ${bg} ${value === key ? 'border-sky-600' : 'border-slate-300 hover:border-sky-400'}`}>
          {value === key && <Check size={17} strokeWidth={3} />}
        </button>
      ))}
    </div>
  )
}

function NoteForm({ onClose, onSaved }) {
  const [title, setTitle] = useState('')
  const [kind, setKind] = useState('list')
  const [color, setColor] = useState('white')
  const save = async () => {
    if (!title.trim()) throw new Error('Judul wajib diisi.')
    const { id } = await run(supabase.from('notes').insert({ title: title.trim(), kind, color }).select('id').single())
    await onSaved(id)
  }
  return (
    <FormModal title="Tambah catatan" onClose={onClose} onSubmit={save}>
      <Field label="Judul catatan"><input autoFocus required maxLength={80} value={title} onChange={(e) => setTitle(e.target.value)} placeholder={kind === 'list' ? 'Mis. Belanja bulanan' : 'Mis. Rencana liburan'} className={inputCls} /></Field>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Bentuk catatan</span>
        <Segmented label="Bentuk catatan" value={kind} onChange={setKind} options={[['list', 'Checklist', ListChecks], ['text', 'Catatan bebas', AlignLeft]]} />
      </div>
      <div>
        <span className="mb-1.5 block text-sm font-medium text-slate-700">Warna kartu</span>
        <ColorPicker value={color} onChange={setColor} />
      </div>
    </FormModal>
  )
}

/** Kolom ubah di tempat: tombol centang, Enter, atau klik di luar menyimpan; Batal atau Esc membatalkan. Teks kosong diabaikan. */
function InlineEdit({ label, saveLabel, value, maxLength, onSave, onDone, className = '' }) {
  const [draft, setDraft] = useState(value)
  const finished = useRef(false) // blur bisa menyusul setelah Enter atau Esc
  const finish = (save) => {
    if (finished.current) return
    finished.current = true
    const next = draft.trim()
    onDone()
    if (save && next && next !== value) onSave(next)
  }
  return (
    <div className="flex min-w-0 flex-1 items-center gap-2" onBlur={(e) => { if (!e.currentTarget.contains(e.relatedTarget)) finish(true) }}
      onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); finish(false) } }}>
      <input autoFocus aria-label={label} maxLength={maxLength} value={draft} onChange={(e) => setDraft(e.target.value)} onFocus={(e) => e.target.select()}
        onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); finish(true) } }} className={`${inputCls} min-w-0 flex-1 !py-1.5 ${className}`} />
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => finish(true)} aria-label={saveLabel} title={saveLabel}
        className={`${btn.primary} h-9 w-9 shrink-0 !p-0`}><Check size={18} strokeWidth={3} /></button>
      <button type="button" onMouseDown={(e) => e.preventDefault()} onClick={() => finish(false)} className={`${btn.secondary} h-9 shrink-0 !px-3 !py-0`}>Batal</button>
    </div>
  )
}

function EditableTitle({ title, onSave }) {
  const [editing, setEditing] = useState(false)
  if (editing) return <InlineEdit label="Judul catatan" saveLabel="Simpan judul" value={title} maxLength={80} onSave={onSave} onDone={() => setEditing(false)} className="text-lg font-bold sm:text-lg" />
  return (
    <div className="flex min-w-0 flex-1 items-center gap-1">
      <h2 className="min-w-0 break-words text-lg font-bold text-slate-900">{title}</h2>
      <button className={iconBtn} onClick={() => setEditing(true)} aria-label="Ubah judul" title="Ubah judul"><Pencil size={16} /></button>
    </div>
  )
}

/** Satu barang. Menghapus perlu konfirmasi di baris itu juga; Batal menempati posisi X supaya klik ganda tidak menghapus. */
function Item({ item, onToggle, onRename, onRemove }) {
  const [asking, setAsking] = useState(false)
  const [editing, setEditing] = useState(false)
  if (editing) {
    return (
      <li key="ubah" className="flex min-h-10 items-center py-0.5">
        <InlineEdit label="Nama barang" saveLabel="Simpan nama" value={item.text} maxLength={200} onSave={(text) => onRename(item, text)} onDone={() => setEditing(false)} />
      </li>
    )
  }
  if (asking) {
    return (
      <li key="tanya" role="group" aria-label={`Konfirmasi hapus ${item.text}`} className="my-1 flex items-center gap-2 rounded-xl bg-red-50 py-1.5 pl-3 pr-1.5"
        onKeyDown={(e) => { if (e.key === 'Escape') { e.preventDefault(); setAsking(false) } }}>
        <span className="min-w-0 flex-1 break-words text-sm text-slate-900">Hapus <b>{item.text}</b>?</span>
        <button className={`${btn.danger} shrink-0 !px-3 !py-2`} onClick={() => onRemove(item)}>Hapus</button>
        <button autoFocus className={`${btn.secondary} shrink-0 !px-3 !py-2`} onClick={() => setAsking(false)}>Batal</button>
      </li>
    )
  }
  return (
    <li className="flex items-center gap-1">
      <button role="checkbox" aria-checked={item.is_done} onClick={() => onToggle(item)}
        className="flex min-w-0 flex-1 items-center gap-3 rounded-lg px-1 py-2 text-left text-sm transition hover:bg-sky-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500">
        <span className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-lg border-2 border-sky-400 ${item.is_done ? 'bg-sky-300 text-sky-950' : ''}`}>{item.is_done && <Check size={15} strokeWidth={3} />}</span>
        <span className={`min-w-0 break-words ${item.is_done ? 'text-slate-500 line-through' : 'text-slate-900'}`}>{item.text}</span>
      </button>
      <button className={iconBtn} onClick={() => setEditing(true)} aria-label={`Ubah ${item.text}`} title="Ubah"><Pencil size={15} /></button>
      <button className={`${iconBtn} -mr-2`} onClick={() => setAsking(true)} aria-label={`Hapus ${item.text}`}><X size={16} /></button>
    </li>
  )
}

/** Isi checklist. Perubahan langsung tampil, lalu disimpan. `addRef` menambahkan barang yang masih terketik. */
function ListBody({ note, setNote, attempt, addRef }) {
  const [text, setText] = useState('')
  const todo = note.note_items.filter((i) => !i.is_done)
  const done = note.note_items.filter((i) => i.is_done)
  const setItems = (fn) => setNote((n) => ({ ...n, note_items: fn(n.note_items) }))

  const add = async () => {
    const value = text.trim()
    if (!value) return true
    setText('')
    return attempt(async () => {
      const item = await run(supabase.from('note_items').insert({ note_id: note.id, text: value }).select('id,text,is_done').single())
      // Pembaruan langsung bisa lebih dulu memuat barang yang sama.
      setItems((items) => (items.some((i) => i.id === item.id) ? items : [...items, item]))
    }, () => setText((now) => now || value))
  }
  useEffect(() => { addRef.current = add })
  const toggle = (item) => {
    const is_done = !item.is_done
    setItems((items) => items.map((i) => (i.id === item.id ? { ...i, is_done } : i)))
    attempt(() => run(supabase.from('note_items').update({ is_done }).eq('id', item.id).select('id').single()))
  }
  const rename = (item, text) => {
    setItems((items) => items.map((i) => (i.id === item.id ? { ...i, text } : i)))
    attempt(() => run(supabase.from('note_items').update({ text }).eq('id', item.id).select('id').single()))
  }
  const remove = (item) => {
    setItems((items) => items.filter((i) => i.id !== item.id))
    attempt(() => run(supabase.from('note_items').delete().eq('id', item.id)))
  }

  return (
    <>
      <form onSubmit={(e) => { e.preventDefault(); add() }} className="flex gap-2">
        <ClearableInput autoFocus aria-label="Tambah isi catatan" maxLength={200} value={text} onChange={setText} clearLabel="Kosongkan tulisan" placeholder="Mis. beras 5 kg" />
        <button type="submit" disabled={!text.trim()} className={`${btn.primary} shrink-0`} aria-label="Tambahkan"><Plus size={18} /></button>
      </form>
      <section aria-label="Belum" className="mt-5">
        <h3 className="mb-1 text-sm font-bold text-sky-900">Belum ({todo.length})</h3>
        {todo.length ? <ul>{todo.map((i) => <Item key={i.id} item={i} onToggle={toggle} onRename={rename} onRemove={remove} />)}</ul>
          : <p className="py-2 text-sm text-slate-500">{done.length ? 'Semua sudah selesai.' : 'Masih kosong. Tulis isi pertamanya di atas.'}</p>}
      </section>
      {done.length > 0 && (
        <section aria-label="Sudah" className="mt-4 border-t border-sky-100 pt-4">
          <h3 className="mb-1 text-sm font-bold text-slate-500">Sudah ({done.length})</h3>
          <ul>{done.map((i) => <Item key={i.id} item={i} onToggle={toggle} onRename={rename} onRemove={remove} />)}</ul>
        </section>
      )}
    </>
  )
}

/**
 * Menyimpan tulisan otomatis setelah berhenti mengetik. `flush` menyimpan sisanya sekarang juga;
 * penyimpanan berjalan berurutan supaya versi lama tidak menimpa yang baru.
 */
function useAutosave(note, setNote, track) {
  const [draft, setDraft] = useState(null) // null = tidak ada yang belum tersimpan
  const pending = useRef(null)
  const timer = useRef(0)
  const queue = useRef(Promise.resolve())
  const failed = useRef(null)

  const flush = () => {
    clearTimeout(timer.current)
    const job = queue.current.then(async () => {
      const body = pending.current
      if (body === null) return
      await track(async () => {
        await run(supabase.from('notes').update({ body }).eq('id', note.id).select('id').single())
        setNote((n) => ({ ...n, body }))
      })
      if (pending.current === body) { pending.current = null; setDraft(null) }
    })
    queue.current = job.catch(() => {})
    return job
  }
  const change = (body, onError) => {
    pending.current = body
    failed.current = onError
    setDraft(body)
    clearTimeout(timer.current)
    timer.current = setTimeout(() => flush().catch(onError), 800)
  }

  const flushRef = useRef(flush)
  useEffect(() => { flushRef.current = flush })
  useEffect(() => {
    const warn = (e) => { if (pending.current !== null) e.preventDefault() }
    // Pindah aplikasi di HP: simpan segera, karena halaman bisa dimatikan tanpa peringatan.
    const onHidden = () => { if (document.visibilityState === 'hidden' && pending.current !== null) flushRef.current().catch((e) => failed.current?.(e)) }
    window.addEventListener('beforeunload', warn)
    document.addEventListener('visibilitychange', onHidden)
    return () => { window.removeEventListener('beforeunload', warn); document.removeEventListener('visibilitychange', onHidden); flushRef.current().catch(() => {}) }
  }, [])
  return { value: draft ?? note.body, dirty: draft !== null, change, flush }
}

/** Popup isi catatan. Bila gagal menyimpan checklist atau judul, data dimuat ulang. */
function NoteModal({ note, canDelete, setNote, track, reload, onClose, onDelete }) {
  const [error, setError] = useState('')
  const body = useAutosave(note, setNote, track)
  const addRef = useRef(null)
  const [picking, setPicking] = useState(false)

  const attempt = async (action, undo) => {
    setError('')
    try { await track(action); return true } catch (e) { setError(errMsg(e)); undo?.(); reload(); return false }
  }
  const rename = (title) => {
    setNote((n) => ({ ...n, title }))
    attempt(() => run(supabase.from('notes').update({ title }).eq('id', note.id).select('id').single()))
  }
  const recolor = (color) => {
    if (color === note.color) return
    setNote((n) => ({ ...n, color }))
    attempt(() => run(supabase.from('notes').update({ color }).eq('id', note.id).select('id').single()))
  }
  const pin = () => {
    const is_pinned = !note.is_pinned
    setNote((n) => ({ ...n, is_pinned }))
    attempt(() => run(supabase.from('notes').update({ is_pinned }).eq('id', note.id).select('id').single()))
  }
  const textError = (e) => setError(`Tulisan belum tersimpan. ${errMsg(e)}`)
  // Popup baru ditutup setelah tulisan benar-benar tersimpan.
  const leave = async (then) => {
    try { await body.flush(); then() } catch (e) { textError(e) }
  }
  const close = async () => { if (!addRef.current || await addRef.current()) leave(onClose) }

  return (
    <Modal title={note.title} heading={<EditableTitle title={note.title} onSave={rename} />} onClose={close}>
      {error && <div className="mb-3"><Notice>{error}</Notice></div>}
      {note.kind === 'list' ? <ListBody note={note} setNote={setNote} attempt={attempt} addRef={addRef} /> : (
        <textarea autoFocus aria-label="Isi catatan" rows={12} maxLength={10000} value={body.value} placeholder="Tulis apa saja di sini…"
          onChange={(e) => { setError(''); body.change(e.target.value, textError) }} className={`${inputCls} resize-y leading-relaxed`} />
      )}
      {picking && <div className="mt-5"><ColorPicker value={note.color} onChange={recolor} /></div>}
      <div className="mt-5 flex min-h-9 items-center gap-2 border-t border-sky-100 pt-4">
        <span className="min-w-0 flex-1 truncate text-xs text-slate-500">{note.kind === 'text' && `${body.dirty ? 'Menyimpan…' : 'Tersimpan'} • `}Dibuat {note.profiles?.full_name}</span>
        <button className={`${iconBtn} ${note.is_pinned ? 'bg-sky-100 text-sky-800' : ''}`} onClick={pin} aria-pressed={!!note.is_pinned} aria-label="Sematkan catatan" title={note.is_pinned ? 'Lepas sematan' : 'Sematkan di atas'}><Pin size={17} fill={note.is_pinned ? 'currentColor' : 'none'} /></button>
        <button className={`${iconBtn} ${picking ? 'bg-sky-100 text-sky-800' : ''}`} onClick={() => setPicking(!picking)} aria-expanded={picking} aria-label="Warna kartu" title="Warna kartu"><Palette size={17} /></button>
        {canDelete && <button className={iconBtn} onClick={() => leave(onDelete)} aria-label="Hapus catatan" title="Hapus catatan"><Trash2 size={16} /></button>}
        <button className={`${btn.primary} shrink-0`} onClick={close}>Selesai</button>
      </div>
    </Modal>
  )
}

/** Menandai kata yang dicari di dalam teks. */
function Mark({ text, words }) {
  if (!words.length) return text
  const pattern = new RegExp(`(${words.map((w) => w.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('|')})`, 'gi')
  return text.split(pattern).map((part, i) => (i % 2 ? <mark key={i} className="rounded bg-amber-300 text-inherit">{part}</mark> : part))
}

const hasAny = (text, words) => words.some((w) => text.toLowerCase().includes(w))
/** Cocok bila semua kata ada di judul, tulisan, atau barang (termasuk yang sudah dicentang). */
const matches = (note, words) => {
  const all = [note.title, note.body, ...note.note_items.map((i) => i.text)].join('\n').toLowerCase()
  return words.every((w) => all.includes(w))
}

/** Kartu catatan. Saat mencari, cuplikannya menampilkan bagian yang cocok. */
function NoteCard({ note, words, onOpen }) {
  const todo = note.note_items.filter((i) => !i.is_done)
  const total = note.note_items.length
  const found = note.note_items.filter((i) => hasAny(i.text, words))
  const items = found.length ? found : todo
  const lines = note.body.trim().split('\n')
  const body = lines.slice(Math.max(0, lines.findIndex((l) => hasAny(l, words)))).join('\n')
  return (
    <button onClick={onOpen} className={`${card} ${COLORS[note.color].slice(1).join(' ')} flex h-full w-full flex-col p-4 text-left transition hover:shadow-md focus:outline-none focus-visible:ring-2 focus-visible:ring-sky-500`}>
      <span className="flex w-full items-start gap-2 font-semibold text-slate-900">
        <span className="min-w-0 flex-1 break-words"><Mark text={note.title} words={words} /></span>
        {note.is_pinned && <Pin size={16} fill="currentColor" role="img" aria-label="Disematkan" className="mt-1 shrink-0 text-sky-700" />}
      </span>
      {note.kind === 'text' && (body
        ? <span className="mt-2 line-clamp-5 w-full whitespace-pre-line break-words text-sm text-slate-600"><Mark text={body} words={words} /></span>
        : <span className="mt-3 block text-xs font-medium text-sky-900">Masih kosong</span>)}
      {note.kind === 'list' && <><span className="mt-2 block w-full flex-1 space-y-1 text-sm text-slate-600">
        {items.slice(0, PREVIEW).map((i) => (
          <span key={i.id} className="flex items-center gap-2">
            <span className={`flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded border-2 border-sky-400 ${i.is_done ? 'bg-sky-300 text-sky-950' : ''}`}>{i.is_done && <Check size={10} strokeWidth={4} />}</span>
            <span className={`truncate ${i.is_done ? 'line-through' : ''}`}><Mark text={i.text} words={words} /></span>
          </span>
        ))}
        {items.length > PREVIEW && <span className="block text-xs text-slate-600">+{items.length - PREVIEW} lainnya</span>}
      </span>
      <span className="mt-3 block text-xs font-medium text-sky-900">{total === 0 ? 'Masih kosong' : todo.length === 0 ? 'Semua selesai' : `${total - todo.length} dari ${total} selesai`}</span></>}
    </button>
  )
}

export default function NotesPage({ profile, notify }) {
  const [openId, setOpenId] = useState(null)
  const [mode, setMode] = useState(null) // 'new' | 'delete'
  const [search, setSearch] = useState('')
  const words = search.toLowerCase().split(/\s+/).filter(Boolean)
  const query = useQuery(async () => {
    const notes = await run(supabase.from('notes').select('*,profiles(full_name),note_items(id,text,is_done)').order('created_at', { ascending: false }))
    return notes.map((n) => ({ ...n, note_items: n.note_items.sort((a, b) => a.id - b.id) }))
  }, [])

  // Pembaruan dari perangkat lain ditunda selama ada perubahan sendiri yang sedang disimpan,
  // supaya centang yang baru ditekan tidak sempat berbalik.
  const saving = useRef(0)
  const missed = useRef(false)
  useLiveTables(['notes', 'note_items'], () => { if (saving.current) missed.current = true; else query.refresh() })
  const track = async (action) => {
    saving.current++
    try { return await action() } finally {
      if (--saving.current === 0 && missed.current) { missed.current = false; query.refresh() }
    }
  }

  const note = query.data?.find((n) => n.id === openId)

  const setNote = (fn) => query.mutate((notes) => notes.map((n) => (n.id === openId ? fn(n) : n)))
  const saved = async (id) => { await query.reload(); setSearch(''); setOpenId(id); setMode(null) }
  const remove = async () => {
    await run(supabase.from('notes').delete().eq('id', note.id).select('id').single())
    setMode(null)
    setOpenId(null)
    notify('Catatan dihapus.')
    query.reload()
  }

  return (
    <>
      <PageHeader title="Catatan" back>
        <button className={btn.primary} onClick={() => setMode('new')}><Plus size={17} /> Tambah catatan</button>
      </PageHeader>
      <QueryView query={query}>
        {(notes) => {
          if (notes.length === 0) return <div className={card}><Empty icon={NotebookPen}>Belum ada catatan.</Empty></div>
          // Yang disematkan di atas; di dalam tiap kelompok tetap terbaru dulu.
          const shown = notes.filter((n) => matches(n, words)).sort((a, b) => !!b.is_pinned - !!a.is_pinned)
          return (
            <>
              <div className="relative mb-4 flex sm:max-w-sm">
                <Search size={16} className="absolute left-3 top-1/2 z-10 -translate-y-1/2 text-slate-400" />
                <ClearableInput aria-label="Cari catatan" enterKeyHint="search" value={search} onChange={setSearch} clearLabel="Kosongkan pencarian" placeholder="Cari judul atau isi catatan" className="!pl-9" />
              </div>
              {shown.length === 0
                ? <div className={card}><Empty icon={Search}>Tidak ada catatan yang cocok.</Empty></div>
                : <ul className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">{shown.map((n) => <li key={n.id}><NoteCard note={n} words={words} onOpen={() => { setOpenId(n.id); query.reload() }} /></li>)}</ul>}
            </>
          )
        }}
      </QueryView>

      {mode === 'new' && <NoteForm onClose={() => setMode(null)} onSaved={saved} />}
      {note && !mode && (
        <NoteModal note={note} canDelete={note.user_id === profile.id || profile.role === 'super_admin'} setNote={setNote} track={track} reload={query.reload}
          onClose={() => setOpenId(null)} onDelete={() => setMode('delete')} />
      )}
      {note && mode === 'delete' && <FormModal title="Hapus catatan?" submitLabel="Hapus" danger onClose={() => setMode(null)} onSubmit={remove}><p className="text-sm"><b>{note.title}</b> beserta isinya akan dihapus permanen.</p></FormModal>}
    </>
  )
}
