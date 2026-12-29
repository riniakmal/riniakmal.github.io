/**
 * Membatasi kueri transaksi/tugas; aturannya sama dengan dashboard_summary di schema.sql.
 * 'all' sengaja tidak menampilkan catatan pribadi orang lain, bahkan untuk super admin.
 */
export function applyScope(query, scope, myId) {
  if (scope === 'shared') return query.eq('is_shared', true)
  if (scope === 'private') return query.eq('is_shared', false).eq('user_id', myId)
  return query.or(`is_shared.eq.true,user_id.eq.${myId}`)
}
