import { useEffect, useRef, useState } from 'react'
import { useMedia } from '../lib/hooks.js'

/** Foto yang bisa digeser; berganti sendiri tiap 5 detik kecuali sedang disentuh. */
export function PhotoSlider({ photos }) {
  const ref = useRef(null)
  const [index, setIndex] = useState(0)
  const [held, setHeld] = useState(false)
  const still = useMedia('(prefers-reduced-motion: reduce)')
  const go = (i) => ref.current?.scrollTo({ left: i * ref.current.clientWidth, behavior: still ? 'auto' : 'smooth' })
  useEffect(() => {
    if (photos.length < 2 || held || still) return
    const t = setInterval(() => { if (document.visibilityState === 'visible') go((index + 1) % photos.length) }, 5000)
    return () => clearInterval(t)
  })
  return (
    <section aria-label="Foto" onPointerEnter={() => setHeld(true)} onPointerLeave={() => setHeld(false)} onPointerCancel={() => setHeld(false)}>
      <div ref={ref} onScroll={(e) => setIndex(Math.round(e.currentTarget.scrollLeft / e.currentTarget.clientWidth))}
        className="no-scrollbar flex snap-x snap-mandatory overflow-x-auto rounded-3xl bg-sky-100 shadow-sm">
        {photos.map((p, i) => <img key={p.path} src={p.url} alt={`Foto ${i + 1}`} loading={i ? 'lazy' : 'eager'} className="aspect-video w-full shrink-0 snap-center object-cover lg:aspect-[21/9]" />)}
      </div>
      {photos.length > 1 && (
        <div className="mt-1 flex justify-center">
          {photos.map((p, i) => <button key={p.path} onClick={() => go(i)} aria-label={`Lihat foto ${i + 1}`} aria-current={i === index || undefined} className="p-2"><i className={`block h-2 rounded-full transition-all ${i === index ? 'w-5 bg-sky-500' : 'w-2 bg-sky-200'}`} /></button>)}
        </div>
      )}
    </section>
  )
}
