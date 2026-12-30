import { isoDate } from './format.js'

const head = (value, align = 'left') => ({ value, fontWeight: 'bold', backgroundColor: '#BAE6FD', align })
const money = (value) => ({ value, type: Number, format: '#,##0' })
/** 'YYYY-MM-DD' → tanggal Excel; memakai UTC supaya tidak bergeser sehari karena zona waktu. */
const excelDate = (iso) => ({ value: new Date(`${iso}T00:00:00Z`), type: Date, format: 'dd/mm/yyyy', align: 'left' })

const sheet = ({ title, rows }) => ({
  sheet: title,
  data: [
    [head('No'), head('Tanggal'), head('Keterangan'), head('Nominal (Rp)', 'right'), head('Dicatat oleh')],
    ...rows.map((r, i) => [{ value: i + 1, type: Number, align: 'left' }, excelDate(r.entry_date), { value: r.note, type: String }, money(r.amount), { value: r.profiles?.full_name || '-', type: String }]),
    ['', '', { value: 'Jumlah', fontWeight: 'bold' }, { ...money(rows.reduce((a, r) => a + r.amount, 0)), fontWeight: 'bold' }, ''],
  ],
  columns: [{ width: 6 }, { width: 13 }, { width: 40 }, { width: 18 }, { width: 24 }],
  stickyRowsCount: 1,
})

/** Mengunduh .xlsx; satu lembar untuk tiap { title, rows }. */
export async function exportEntries(name, sheets) {
  // Dimuat saat dibutuhkan saja supaya aplikasi tetap ringan dibuka.
  const { default: writeExcelFile } = await import('write-excel-file/browser')
  await writeExcelFile(sheets.map(sheet)).toFile(`${name}_${isoDate()}.xlsx`)
}
