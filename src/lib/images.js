/** Memperkecil gambar di perangkat sebelum diunggah. `square`: dipotong persegi dari tengah. */
export async function shrink(file, { max, type, square = false }) {
  const img = await createImageBitmap(file).catch(() => { throw new Error('Gambar tidak bisa dibaca. Gunakan JPG, PNG, atau WebP.') })
  const side = Math.min(img.width, img.height)
  const [sx, sy, sw, sh] = square ? [(img.width - side) / 2, (img.height - side) / 2, side, side] : [0, 0, img.width, img.height]
  const scale = Math.min(1, max / Math.max(sw, sh))
  const canvas = document.createElement('canvas')
  canvas.width = square ? max : Math.round(sw * scale)
  canvas.height = square ? max : Math.round(sh * scale)
  canvas.getContext('2d').drawImage(img, sx, sy, sw, sh, 0, 0, canvas.width, canvas.height)
  img.close()
  const blob = await new Promise((done) => canvas.toBlob(done, type, 0.82))
  if (!blob) throw new Error('Gambar gagal diproses. Coba gambar lain.')
  return blob
}
export const shrinkPhoto = (file) => shrink(file, { max: 1600, type: 'image/jpeg' })
export const shrinkLogo = (file) => shrink(file, { max: 512, type: 'image/png', square: true })
/** Ikon menu: GIF dikirim apa adanya supaya animasinya tidak hilang. */
export async function shrinkIcon(file) {
  if (file.type !== 'image/gif') return shrink(file, { max: 256, type: 'image/png' })
  if (file.size > 2 * 1024 * 1024) throw new Error('GIF paling besar 2 MB.')
  return file
}
