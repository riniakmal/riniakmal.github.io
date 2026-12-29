-- =============================================================================
-- Catatan Keuangan — skema database Supabase
-- Jalankan seluruh file ini di Supabase Dashboard → SQL Editor → Run.
-- Aman dijalankan ulang.
--
-- Peran:
--   super_admin : hanya 1 akun. Mendaftarkan & mengelola pengguna, melihat semua catatan.
--   admin       : mengelola saldo awal, tabungan, dan pos anggaran. TIDAK bisa melihat catatan pribadi orang lain.
--   user        : anggota keluarga biasa.
-- Akun pertama yang dibuat otomatis menjadi super_admin.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- TABEL
-- ---------------------------------------------------------------------------

create table if not exists public.profiles (
  id uuid primary key references auth.users (id) on delete cascade,
  email text,
  full_name text not null default '' check (length(full_name) <= 80),
  role text not null default 'user' check (role in ('user', 'admin', 'super_admin')),
  is_active boolean not null default false,
  created_at timestamptz not null default now()
);
create unique index if not exists profiles_one_super_admin on public.profiles (role) where role = 'super_admin';

create table if not exists public.categories (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('in', 'out')),
  name text not null check (length(trim(name)) between 1 and 50),
  is_active boolean not null default true,
  created_at timestamptz not null default now(),
  unique (kind, name),
  unique (id, kind)
);

-- Catatan milik pengguna tidak ikut terhapus diam-diam: akun yang punya catatan
-- tidak bisa dihapus, cukup dinonaktifkan.
create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  kind text not null check (kind in ('in', 'out')),
  amount bigint not null check (amount between 1 and 999999999999),
  category_id bigint not null,
  note text not null default '' check (length(note) <= 200),
  tx_date date not null default current_date,
  is_shared boolean not null default true,
  created_at timestamptz not null default now(),
  -- jenis kategori harus sama dengan jenis transaksi
  foreign key (category_id, kind) references public.categories (id, kind) on delete restrict
);
create index if not exists transactions_date_idx on public.transactions (tx_date desc, created_at desc);
create index if not exists transactions_user_idx on public.transactions (user_id, tx_date desc);
create index if not exists transactions_category_idx on public.transactions (category_id);

-- Dompet: tunai, rekening bank, e-wallet. Bersama = dipakai semua anggota; pribadi = hanya pemiliknya.
-- is_shared tidak bisa diubah setelah dibuat, supaya catatan di dalamnya tidak mendadak terbuka/tertutup.
create table if not exists public.wallets (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  name text not null check (length(trim(name)) between 1 and 50),
  kind text not null default 'cash' check (kind in ('cash', 'bank', 'ewallet')),
  opening_balance bigint not null default 0 check (opening_balance between 0 and 999999999999),
  is_shared boolean not null default true,
  is_active boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists wallets_user_idx on public.wallets (user_id);

alter table public.transactions add column if not exists wallet_id bigint references public.wallets (id) on delete restrict;
create index if not exists transactions_wallet_idx on public.transactions (wallet_id);

-- Pindah uang antar dompet: bukan pemasukan maupun pengeluaran.
create table if not exists public.transfers (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  from_wallet bigint not null references public.wallets (id) on delete restrict,
  to_wallet bigint not null references public.wallets (id) on delete restrict,
  amount bigint not null check (amount between 1 and 999999999999),
  note text not null default '' check (length(note) <= 200),
  tx_date date not null default current_date,
  created_at timestamptz not null default now(),
  check (from_wallet <> to_wallet)
);
create index if not exists transfers_from_idx on public.transfers (from_wallet);
create index if not exists transfers_to_idx on public.transfers (to_wallet);

-- Saldo awal: uang yang sudah ada sebelum mulai mencatat. Menambah saldo, bukan uang masuk.
create table if not exists public.opening_balances (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) between 1 and 50),
  amount bigint not null check (amount between 1 and 999999999999),
  created_at timestamptz not null default now()
);

-- Tepat dua baris: uang tersedia ('cash') dan tabungan ('savings'). Isian versi lama dijumlahkan ke uang tersedia.
drop trigger if exists opening_balances_log on public.opening_balances; -- dipasang lagi di bagian log
drop trigger if exists opening_balances_check_savings on public.opening_balances;
alter table public.opening_balances add column if not exists kind text check (kind in ('cash', 'savings'));
alter table public.opening_balances drop constraint if exists opening_balances_amount_check;
alter table public.opening_balances add constraint opening_balances_amount_check check (amount between 0 and 999999999999);
do $$
begin
  if not exists (select 1 from public.opening_balances where kind is not null) then
    insert into public.opening_balances (name, kind, amount)
    values ('Uang tersedia', 'cash', (select coalesce(sum(amount), 0) from public.opening_balances)), ('Tabungan', 'savings', 0);
    delete from public.opening_balances where kind is null;
  end if;
end
$$;
alter table public.opening_balances alter column kind set not null;
create unique index if not exists opening_balances_kind_idx on public.opening_balances (kind);

-- Setor ('in') dan ambil ('out') tabungan: memindahkan uang, bukan pemasukan maupun pengeluaran.
create table if not exists public.savings_moves (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  kind text not null check (kind in ('in', 'out')),
  amount bigint not null check (amount between 1 and 999999999999),
  note text not null default '' check (length(note) <= 200),
  tx_date date not null default current_date,
  created_at timestamptz not null default now()
);
create index if not exists savings_moves_date_idx on public.savings_moves (tx_date desc, created_at desc);

-- Pos anggaran bulanan: rencana pemakaian uang masuk, tidak mengubah saldo.
-- Satu baris budget_amounts berlaku mulai bulannya sampai ada baris yang lebih baru; amount kosong = pos dihapus mulai bulan itu.
create table if not exists public.budgets (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) between 1 and 50),
  created_at timestamptz not null default now()
);
create table if not exists public.budget_amounts (
  budget_id bigint not null references public.budgets (id) on delete cascade,
  month date not null check (extract(day from month) = 1),
  amount bigint check (amount between 1 and 999999999999),
  primary key (budget_id, month)
);
alter table public.transactions add column if not exists budget_id bigint references public.budgets (id) on delete restrict;
alter table public.transactions drop constraint if exists transactions_budget_out_check;
alter table public.transactions add constraint transactions_budget_out_check check (budget_id is null or kind = 'out');
create index if not exists transactions_budget_idx on public.transactions (budget_id);

-- Catatan: kind 'list' = checklist (isinya di note_items), 'text' = tulisan bebas (isinya di body). Dipakai bersama semua anggota.
create table if not exists public.notes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.notes add column if not exists kind text not null default 'list' check (kind in ('list', 'text'));
alter table public.notes add column if not exists body text not null default '' check (length(body) <= 10000);
alter table public.notes add column if not exists color text not null default 'white'
  check (color in ('white', 'blue', 'green', 'yellow', 'orange', 'pink', 'purple', 'gray'));
alter table public.notes add column if not exists is_pinned boolean not null default false; -- disematkan: tampil paling atas bagi semua anggota
create table if not exists public.note_items (
  id bigint generated always as identity primary key,
  note_id bigint not null references public.notes (id) on delete cascade,
  text text not null check (length(trim(text)) between 1 and 200),
  is_done boolean not null default false
);
create index if not exists note_items_note_idx on public.note_items (note_id);

-- Log aktivitas: diisi trigger di bawah, hanya bisa dibaca dan dihapus super admin, dan tidak bisa ditambah atau diubah lewat aplikasi.
-- Setiap penghapusan log meninggalkan satu baris baru: siapa yang menghapus dan berapa banyak.
-- Nama pelaku disalin supaya tetap terbaca walau akunnya berganti nama atau dihapus.
create table if not exists public.activity_logs (
  id bigint generated always as identity primary key,
  created_at timestamptz not null default now(),
  actor_id uuid references public.profiles (id) on delete set null,
  actor_name text not null default '', -- kosong = bukan lewat aplikasi (mis. Supabase Dashboard)
  area text not null check (area in ('transaksi', 'catatan', 'saldo_awal', 'pengguna')),
  action text not null check (action in ('insert', 'update', 'delete')),
  record_id text not null,
  description text not null,
  detail text not null default ''
);
-- Tulisan catatan sebelum dan sesudah diubah (perubahan lain cukup di description/detail).
alter table public.activity_logs add column if not exists old_text text;
alter table public.activity_logs add column if not exists new_text text;
alter table public.activity_logs drop constraint if exists activity_logs_area_check;
alter table public.activity_logs add constraint activity_logs_area_check check (area in ('transaksi', 'catatan', 'saldo_awal', 'tabungan', 'anggaran', 'pengguna', 'aktivitas'));
create index if not exists activity_logs_created_idx on public.activity_logs (created_at desc, id desc);

-- Tugas (versi lama, sudah digantikan catatan; tabel dipertahankan agar data tidak hilang).
create table if not exists public.tasks (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 120),
  note text not null default '' check (length(note) <= 500),
  due_date date,
  priority smallint not null default 2 check (priority between 1 and 3), -- 1 tinggi, 2 sedang, 3 rendah
  is_done boolean not null default false,
  is_shared boolean not null default true,
  created_at timestamptz not null default now()
);
create index if not exists tasks_user_idx on public.tasks (user_id, is_done);

-- ---------------------------------------------------------------------------
-- FUNGSI BANTU
-- ---------------------------------------------------------------------------

create or replace function public.is_active_user()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active)
$$;

create or replace function public.is_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active and role in ('admin', 'super_admin'))
$$;

create or replace function public.is_super_admin()
returns boolean language sql stable security definer set search_path = '' as $$
  select exists (select 1 from public.profiles where id = auth.uid() and is_active and role = 'super_admin')
$$;

-- Profil otomatis. Akun pertama = super admin aktif; akun lain nonaktif sampai
-- diaktifkan oleh fungsi "kelola-pengguna" (atau super admin).
create or replace function public.handle_new_user()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_first boolean := not exists (select 1 from public.profiles where role = 'super_admin');
begin
  insert into public.profiles (id, email, full_name, role, is_active)
  values (
    new.id, new.email,
    left(coalesce(nullif(trim(new.raw_user_meta_data ->> 'full_name'), ''), split_part(coalesce(new.email, ''), '@', 1)), 80),
    case when v_first then 'super_admin' else 'user' end,
    v_first
  )
  on conflict (id) do nothing;
  if v_first then perform public.ensure_first_wallet(); end if;
  return new;
end
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created after insert on auth.users
  for each row execute function public.handle_new_user();

-- Akun yang terlanjur dibuat sebelum skema ini dijalankan (yang tertua jadi super admin).
do $$
declare
  u record;
  v_first boolean;
begin
  for u in select a.id, a.email from auth.users a
           where not exists (select 1 from public.profiles p where p.id = a.id) order by a.created_at loop
    v_first := not exists (select 1 from public.profiles where role = 'super_admin');
    insert into public.profiles (id, email, full_name, role, is_active)
    values (u.id, u.email, left(split_part(coalesce(u.email, ''), '@', 1), 80),
            case when v_first then 'super_admin' else 'user' end, v_first);
  end loop;
end
$$;

-- Dompet pertama milik keluarga. Dipanggil saat super admin pertama dibuat & saat skema dijalankan ulang.
create or replace function public.ensure_first_wallet()
returns void language sql security definer set search_path = '' as $$
  insert into public.wallets (user_id, name, kind, is_shared)
  select p.id, 'Kas Keluarga', 'cash', true
  from public.profiles p
  where p.role = 'super_admin' and not exists (select 1 from public.wallets where is_shared)
$$;
select public.ensure_first_wallet();

-- Saldo awal dompet bersama (tahap 2) dipindah ke uang tersedia di opening_balances; total saldo tidak berubah.
update public.opening_balances
   set amount = amount + (select coalesce(sum(opening_balance), 0) from public.wallets where is_shared)
 where kind = 'cash' and exists (select 1 from public.wallets where is_shared and opening_balance > 0);
update public.wallets set opening_balance = 0 where is_shared and opening_balance > 0;

-- Aturan dompet pada transaksi:
--   * dompet harus bersama, atau milik pemilik transaksi;
--   * transaksi di dompet bersama selalu bersama, supaya saldonya cocok bagi semua anggota.
create or replace function public.check_transaction_wallet()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  w record;
begin
  select user_id, is_shared into w from public.wallets where id = new.wallet_id;
  if not found or (not w.is_shared and w.user_id <> new.user_id) then
    raise exception 'Dompet tidak ditemukan.';
  end if;
  if w.is_shared and not new.is_shared then
    raise exception 'Transaksi pribadi harus memakai dompet pribadi.';
  end if;
  return new;
end
$$;

-- Transaksi dari tahap 1 (belum punya dompet): yang bersama masuk dompet bersama tertua,
-- yang pribadi masuk "Dompet Pribadi" milik pemiliknya.
insert into public.wallets (user_id, name, kind, is_shared)
select distinct t.user_id, 'Dompet Pribadi', 'cash', false
from public.transactions t
where t.wallet_id is null and not t.is_shared
  and not exists (select 1 from public.wallets w where w.user_id = t.user_id and not w.is_shared);
update public.transactions t
   set wallet_id = case when t.is_shared
         then (select min(w.id) from public.wallets w where w.is_shared)
         else (select min(w.id) from public.wallets w where w.user_id = t.user_id and not w.is_shared) end
 where t.wallet_id is null;
alter table public.transactions alter column wallet_id set not null;

drop trigger if exists transactions_check_wallet on public.transactions;
create trigger transactions_check_wallet before insert or update on public.transactions
  for each row execute function public.check_transaction_wallet();

-- Ubah nama / peran / status anggota (khusus super admin).
create or replace function public.super_set_user(p_user uuid, p_name text default null, p_role text default null, p_active boolean default null)
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_super_admin() then raise exception 'Khusus super admin' using errcode = '42501'; end if;
  if p_user = auth.uid() then raise exception 'Tidak dapat mengubah peran atau status akun sendiri'; end if;
  if p_role is not null and p_role not in ('user', 'admin') then raise exception 'Peran tidak valid'; end if;
  update public.profiles
     set full_name = coalesce(nullif(trim(p_name), ''), full_name),
         role = coalesce(p_role, role),
         is_active = coalesce(p_active, is_active)
   where id = p_user;
  if not found then raise exception 'Pengguna tidak ditemukan'; end if;
end
$$;

-- Saldo tiap dompet yang boleh dilihat pemanggil (SECURITY INVOKER), dihitung sebelum tanggal p_before bila diisi.
create or replace function public.wallet_balances(p_before date default null)
returns table (id bigint, balance bigint) language sql stable security invoker set search_path = '' as $$
  with moves as (
    select wallet_id, case when kind = 'in' then amount else -amount end as delta, tx_date from public.transactions
    union all
    select to_wallet, amount, tx_date from public.transfers
    union all
    select from_wallet, -amount, tx_date from public.transfers
  ),
  sums as (
    select wallet_id, sum(delta) as total from moves where p_before is null or tx_date < p_before group by wallet_id
  )
  select w.id, (w.opening_balance + coalesce(s.total, 0))::bigint
  from public.wallets w left join sums s on s.wallet_id = w.id
$$;

-- Tabungan tidak boleh minus, dan setoran tidak boleh melebihi uang tersedia (angka yang sama dengan Dashboard bulan ini).
-- Dikunci per transaksi database supaya dua perangkat yang menyimpan bersamaan tidak sama-sama lolos.
create or replace function public.check_savings()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_savings bigint;
  v_total bigint;
begin
  perform pg_advisory_xact_lock(hashtext('tabungan'));
  select (select amount from public.opening_balances where kind = 'savings')
       + (select coalesce(sum(case when kind = 'in' then amount else -amount end), 0) from public.savings_moves) into v_savings;
  if v_savings < 0 then raise exception 'Tabungan tidak cukup.'; end if;
  if tg_table_name = 'savings_moves' and tg_op = 'INSERT' then
    if new.tx_date > v_today + 1 then raise exception 'Tanggal tidak boleh di masa depan.'; end if;
    if new.kind = 'in' then
      select (select sum(amount) from public.opening_balances) + coalesce(sum(b.balance), 0) into v_total
      from public.wallet_balances((date_trunc('month', v_today::timestamp) + interval '1 month')::date) b
      join public.wallets w on w.id = b.id
      where w.is_shared or w.user_id = auth.uid();
      if v_total < v_savings then raise exception 'Uang tersedia tidak cukup.'; end if;
    end if;
  end if;
  return null;
end
$$;
drop trigger if exists savings_moves_check on public.savings_moves;
create trigger savings_moves_check after insert or delete on public.savings_moves
  for each row execute function public.check_savings();
create trigger opening_balances_check_savings after update on public.opening_balances
  for each row execute function public.check_savings();

-- Ringkasan dashboard. SECURITY INVOKER: hanya menghitung baris yang boleh dilihat pemanggil.
--   p_scope 'all'     : bersama + pribadi sendiri
--           'shared'  : bersama saja
--           'private' : pribadi sendiri saja
-- Saldo dihitung dari saldo awal + dompet, sedangkan masuk/keluar dari transaksi. Belanja bersama yang dibayar
-- dari dompet pribadi anggota lain terhitung sebagai pengeluaran, tetapi tidak mengurangi saldo Anda.
-- balance = seluruh uang; savings = bagiannya yang ditabung; selisihnya adalah uang tersedia.
drop function if exists public.dashboard_summary(date, text, uuid); -- versi tahap 1
create or replace function public.dashboard_summary(p_month date, p_scope text default 'all')
returns jsonb language sql stable security invoker set search_path = '' as $$
  with bounds as (
    select date_trunc('month', p_month::timestamp)::date as m0,
           (date_trunc('month', p_month::timestamp) + interval '1 month')::date as m1,
           (date_trunc('month', p_month::timestamp) - interval '5 months')::date as s0
  ),
  tx as (
    select t.kind, t.amount, t.category_id, t.tx_date
    from public.transactions t, bounds b
    where t.tx_date >= b.s0 and t.tx_date < b.m1
      and case p_scope
            when 'shared' then t.is_shared
            when 'private' then not t.is_shared and t.user_id = (select auth.uid())
            else t.is_shared or t.user_id = (select auth.uid())
          end
  ),
  purses as (
    select w.id, w.name, w.kind, w.is_shared, w.is_active, x.balance
    from public.wallets w
    join public.wallet_balances((select m1 from bounds)) x on x.id = w.id
    where case p_scope
            when 'shared' then w.is_shared
            when 'private' then not w.is_shared and w.user_id = (select auth.uid())
            else w.is_shared or w.user_id = (select auth.uid())
          end
  )
  select jsonb_build_object(
    'balance', (select coalesce(sum(balance), 0) from purses)
             + case when p_scope = 'private' then 0 else (select coalesce(sum(amount), 0) from public.opening_balances) end,
    'savings', case when p_scope = 'private' then 0 else
        (select coalesce(sum(amount), 0) from public.opening_balances where kind = 'savings')
      + (select coalesce(sum(case when m.kind = 'in' then m.amount else -m.amount end), 0) from public.savings_moves m, bounds b where m.tx_date < b.m1) end,
    'wallets', (
      select coalesce(jsonb_agg(jsonb_build_object('id', id, 'name', name, 'kind', kind, 'is_shared', is_shared, 'balance', balance)
                                order by is_shared desc, id), '[]'::jsonb)
      from purses where is_active or balance <> 0
    ),
    'months', (
      select jsonb_agg(jsonb_build_object('month', g.m::date, 'in', coalesce(s.i, 0), 'out', coalesce(s.o, 0)) order by g.m)
      from bounds b
      cross join lateral generate_series(b.s0::timestamp, b.m0::timestamp, interval '1 month') as g (m)
      left join (
        select date_trunc('month', tx_date::timestamp) as m,
               sum(amount) filter (where kind = 'in') as i, sum(amount) filter (where kind = 'out') as o
        from tx group by 1
      ) s on s.m = g.m
    ),
    'categories', (
      select coalesce(jsonb_agg(jsonb_build_object('name', c.name, 'total', c.total) order by c.total desc, c.name), '[]'::jsonb)
      from (
        select k.name, sum(tx.amount) as total
        from tx join public.categories k on k.id = tx.category_id, bounds b
        where tx.kind = 'out' and tx.tx_date >= b.m0
        group by k.name
      ) c
    )
  )
$$;

-- Anggaran satu bulan. SECURITY INVOKER; yang dihitung sama dengan dashboard_summary 'all'.
--   items: pos yang berlaku; other: uang keluar tanpa pos (atau posnya sudah dihapus); saved: setoran dikurangi pengambilan tabungan.
create or replace function public.budget_summary(p_month date)
returns jsonb language sql stable security invoker set search_path = '' as $$
  with bounds as (
    select date_trunc('month', p_month::timestamp)::date as m0, (date_trunc('month', p_month::timestamp) + interval '1 month')::date as m1
  ),
  items as (
    select b.id, b.name, a.amount
    from bounds, public.budgets b
    cross join lateral (select x.amount from public.budget_amounts x where x.budget_id = b.id and x.month <= bounds.m0 order by x.month desc limit 1) a
    where a.amount is not null
  ),
  spent as (
    select t.budget_id, sum(t.amount) as total
    from public.transactions t, bounds
    where t.kind = 'out' and t.tx_date >= bounds.m0 and t.tx_date < bounds.m1 and (t.is_shared or t.user_id = (select auth.uid()))
    group by t.budget_id
  )
  select jsonb_build_object(
    'items', (select coalesce(jsonb_agg(jsonb_build_object('id', i.id, 'name', i.name, 'amount', i.amount, 'spent', coalesce(s.total, 0)) order by i.id), '[]'::jsonb)
              from items i left join spent s on s.budget_id = i.id),
    'other', (select coalesce(sum(s.total), 0) from spent s where s.budget_id is null or s.budget_id not in (select id from items)),
    'saved', (select coalesce(sum(case when m.kind = 'in' then m.amount else -m.amount end), 0) from public.savings_moves m, bounds where m.tx_date >= bounds.m0 and m.tx_date < bounds.m1)
  )
$$;

-- Tambah (p_id kosong), ubah, atau hapus (p_amount kosong) pos, berlaku mulai bulan ini. Satu-satunya jalan mengubah anggaran.
create or replace function public.save_budget(p_id bigint, p_name text, p_amount bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_month date := date_trunc('month', now() at time zone 'Asia/Jakarta')::date;
  v_name text := trim(p_name);
  v_id bigint := p_id;
  v_old_name text;
  v_old_amount bigint;
begin
  if not public.is_admin() then raise exception 'Khusus admin' using errcode = '42501'; end if;
  if v_name is null or v_name = '' then raise exception 'Nama pos wajib diisi.'; end if;
  if p_id is null and p_amount is null then raise exception 'Jumlah harus lebih dari 0.'; end if;
  perform pg_advisory_xact_lock(hashtext('anggaran'));
  if p_id is not null then
    select b.name, (select x.amount from public.budget_amounts x where x.budget_id = b.id and x.month <= v_month order by x.month desc limit 1) as amount
      into v_old_name, v_old_amount from public.budgets b where b.id = p_id;
    if not found or v_old_amount is null then raise exception 'Pos tidak ditemukan. Mungkin sudah dihapus.'; end if;
  end if;
  if p_amount is null then
    insert into public.budget_amounts (budget_id, month, amount) values (p_id, v_month, null) on conflict (budget_id, month) do update set amount = null;
    perform public.log_activity('anggaran', 'delete', p_id::text, 'Menghapus pos anggaran "' || v_old_name || '"', public.log_rupiah(v_old_amount) || ' per bulan');
    return;
  end if;
  if exists (select 1 from public.budgets b where lower(b.name) = lower(v_name) and b.id is distinct from p_id
             and (select x.amount from public.budget_amounts x where x.budget_id = b.id order by x.month desc limit 1) is not null) then
    raise exception 'Pos dengan nama itu sudah ada.';
  end if;
  if p_id is null then
    insert into public.budgets (name) values (v_name) returning id into v_id;
    perform public.log_activity('anggaran', 'insert', v_id::text, 'Menambah pos anggaran "' || v_name || '"', public.log_rupiah(p_amount) || ' per bulan');
  elsif v_old_name <> v_name or v_old_amount <> p_amount then
    update public.budgets set name = v_name where id = p_id;
    perform public.log_activity('anggaran', 'update', p_id::text, 'Mengubah pos anggaran "' || v_name || '"',
      concat_ws('; ', public.log_diff('nama', '"' || v_old_name || '"', '"' || v_name || '"'),
                      public.log_diff('jumlah', public.log_rupiah(v_old_amount), public.log_rupiah(p_amount))));
  end if;
  if p_id is null or v_old_amount <> p_amount then
    insert into public.budget_amounts (budget_id, month, amount) values (v_id, v_month, p_amount) on conflict (budget_id, month) do update set amount = excluded.amount;
  end if;
end
$$;

-- ---------------------------------------------------------------------------
-- LOG AKTIVITAS
-- ---------------------------------------------------------------------------

create or replace function public.log_rupiah(n bigint)
returns text language sql immutable set search_path = '' as $$
  select 'Rp ' || replace(to_char(n, 'FM999,999,999,999,999'), ',', '.')
$$;

-- "nama dari lama menjadi baru", atau null bila tidak berubah.
create or replace function public.log_diff(p_name text, p_old text, p_new text)
returns text language sql immutable set search_path = '' as $$
  select case when p_old is distinct from p_new then p_name || ' dari ' || p_old || ' menjadi ' || p_new end
$$;

-- p_old/p_new diisi untuk tulisan catatan, yang tersimpan otomatis tiap berhenti mengetik: perubahan oleh orang
-- yang sama dalam 10 menit terakhir digabung menjadi satu baris, dengan tulisan awal tetap dipertahankan.
drop function if exists public.log_activity(text, text, text, text, text, boolean); -- versi lama
create or replace function public.log_activity(p_area text, p_action text, p_record text, p_description text, p_detail text default '', p_old text default null, p_new text default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_actor uuid := auth.uid();
begin
  -- Fungsi "kelola-pengguna" memakai service_role dan hanya melayani super admin.
  if v_actor is null and current_setting('role', true) = 'service_role' then
    select id into v_actor from public.profiles where role = 'super_admin';
  end if;
  if p_new is not null then
    update public.activity_logs set created_at = now(), new_text = p_new
     where id = (select max(id) from public.activity_logs
                 where area = p_area and record_id = p_record and actor_id = v_actor and description = p_description
                   and new_text = p_old and created_at > now() - interval '10 minutes');
    if found then return; end if;
  end if;
  insert into public.activity_logs (actor_id, actor_name, area, action, record_id, description, detail, old_text, new_text)
  values (v_actor, coalesce((select full_name from public.profiles where id = v_actor), ''), p_area, p_action, p_record, p_description, coalesce(p_detail, ''), p_old, p_new);
end
$$;

create or replace function public.log_transactions()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.transactions := case when tg_op = 'DELETE' then old else new end;
  v_kind text := case r.kind when 'in' then 'uang masuk' else 'uang keluar' end;
  v_name text := '"' || coalesce(nullif(trim(r.note), ''), 'tanpa keterangan') || '"';
  v_owner text;
  v_detail text;
  v_pos text := (select name from public.budgets where id = r.budget_id);
begin
  if r.user_id is distinct from auth.uid() then
    select 'milik ' || full_name into v_owner from public.profiles where id = r.user_id;
  end if;
  if tg_op = 'UPDATE' then
    v_detail := concat_ws('; ',
      public.log_diff('jenis', case old.kind when 'in' then 'uang masuk' else 'uang keluar' end, v_kind),
      public.log_diff('jumlah', public.log_rupiah(old.amount), public.log_rupiah(new.amount)),
      public.log_diff('keterangan', '"' || old.note || '"', '"' || new.note || '"'),
      public.log_diff('tanggal', to_char(old.tx_date, 'DD-MM-YYYY'), to_char(new.tx_date, 'DD-MM-YYYY')),
      public.log_diff('pos', coalesce((select name from public.budgets where id = old.budget_id), 'tanpa pos'), coalesce(v_pos, 'tanpa pos')));
    if v_detail = '' then return null; end if;
    perform public.log_activity('transaksi', 'update', r.id::text, 'Mengubah transaksi ' || v_name, concat_ws('; ', v_detail, v_owner));
  else
    perform public.log_activity('transaksi', lower(tg_op), r.id::text,
      case tg_op when 'INSERT' then 'Menambah ' else 'Menghapus ' end || v_kind || ' ' || v_name,
      concat_ws('; ', public.log_rupiah(r.amount), 'tanggal ' || to_char(r.tx_date, 'DD-MM-YYYY'), 'pos ' || v_pos, v_owner));
  end if;
  return null;
end
$$;
drop trigger if exists transactions_log on public.transactions;
create trigger transactions_log after insert or update or delete on public.transactions
  for each row execute function public.log_transactions();

create or replace function public.log_opening_balances()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_detail text;
begin
  v_detail := public.log_diff('jumlah', public.log_rupiah(old.amount), public.log_rupiah(new.amount));
  if v_detail is not null then
    perform public.log_activity('saldo_awal', 'update', new.id::text, 'Mengubah saldo awal "' || new.name || '"', v_detail);
  end if;
  return null;
end
$$;
drop trigger if exists opening_balances_log on public.opening_balances;
create trigger opening_balances_log after update on public.opening_balances
  for each row execute function public.log_opening_balances();

create or replace function public.log_savings_moves()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.savings_moves := case when tg_op = 'DELETE' then old else new end;
begin
  perform public.log_activity('tabungan', lower(tg_op), r.id::text,
    case when tg_op = 'DELETE' then 'Menghapus riwayat ' else '' end
      || case when r.kind = 'in' then 'Setor tabungan' else 'Ambil tabungan' end || coalesce(' "' || nullif(trim(r.note), '') || '"', ''),
    public.log_rupiah(r.amount) || '; tanggal ' || to_char(r.tx_date, 'DD-MM-YYYY'));
  return null;
end
$$;
drop trigger if exists savings_moves_log on public.savings_moves;
create trigger savings_moves_log after insert or delete on public.savings_moves
  for each row execute function public.log_savings_moves();

create or replace function public.log_notes()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  colors jsonb := '{"white": "putih", "blue": "biru", "green": "hijau", "yellow": "kuning", "orange": "oranye", "pink": "merah muda", "purple": "ungu", "gray": "abu-abu"}';
begin
  if tg_op = 'DELETE' then
    perform public.log_activity('catatan', 'delete', old.id::text, 'Menghapus catatan "' || old.title || '"',
      'isi: ' || left(case old.kind when 'text' then nullif(trim(old.body), '')
                      else (select string_agg(text, ', ' order by id) from public.note_items where note_id = old.id) end, 500));
    return old;
  end if;
  if tg_op = 'INSERT' then
    perform public.log_activity('catatan', 'insert', new.id::text, 'Membuat catatan "' || new.title || '"');
    return null;
  end if;
  if old.title <> new.title then
    perform public.log_activity('catatan', 'update', new.id::text, 'Mengubah judul catatan dari "' || old.title || '" menjadi "' || new.title || '"');
  end if;
  if old.body <> new.body then
    perform public.log_activity('catatan', 'update', new.id::text, 'Mengubah isi catatan "' || new.title || '"', '', old.body, new.body);
  end if;
  if old.color <> new.color then
    perform public.log_activity('catatan', 'update', new.id::text, 
      'Mengubah warna latar catatan "' || new.title || '" dari ' || (colors ->> old.color) || ' menjadi ' || (colors ->> new.color));
  end if;
  if old.is_pinned <> new.is_pinned then
    perform public.log_activity('catatan', 'update', new.id::text,
      case when new.is_pinned then 'Menyematkan catatan "' else 'Melepas sematan catatan "' end || new.title || '"');
  end if;
  return null;
end
$$;
drop trigger if exists notes_log on public.notes;
create trigger notes_log after insert or update on public.notes
  for each row execute function public.log_notes();
-- BEFORE: isi checklist masih ada, jadi bisa ikut dicatat.
drop trigger if exists notes_log_delete on public.notes;
create trigger notes_log_delete before delete on public.notes
  for each row execute function public.log_notes();

create or replace function public.log_note_items()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_note bigint := case when tg_op = 'DELETE' then old.note_id else new.note_id end;
  v_title text;
begin
  select '"' || title || '"' into v_title from public.notes where id = v_note;
  if not found then return null; end if; -- ikut terhapus bersama catatannya, sudah dicatat di sana
  if tg_op = 'INSERT' then
    perform public.log_activity('catatan', 'insert', v_note::text, 'Menambah "' || new.text || '" ke catatan ' || v_title);
  elsif tg_op = 'DELETE' then
    perform public.log_activity('catatan', 'delete', v_note::text, 'Menghapus "' || old.text || '" dari catatan ' || v_title);
  else
    if old.text <> new.text then
      perform public.log_activity('catatan', 'update', v_note::text, 'Mengubah nama barang dari "' || old.text || '" menjadi "' || new.text || '" di catatan ' || v_title);
    end if;
    if old.is_done <> new.is_done then
      perform public.log_activity('catatan', 'update', v_note::text,
        case when new.is_done then 'Mencentang "' else 'Membatalkan centang "' end || new.text || '" di catatan ' || v_title,
        public.log_diff('status', case when old.is_done then 'sudah' else 'belum' end, case when new.is_done then 'sudah' else 'belum' end));
    end if;
  end if;
  return null;
end
$$;
drop trigger if exists note_items_log on public.note_items;
create trigger note_items_log after insert or update or delete on public.note_items
  for each row execute function public.log_note_items();

create or replace function public.log_profiles()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  labels jsonb := '{"user": "Anggota", "admin": "Admin", "super_admin": "Super Admin"}';
  v_detail text;
begin
  if tg_op = 'DELETE' then
    perform public.log_activity('pengguna', 'delete', old.id::text, 'Menghapus pengguna "' || old.full_name || '"', old.email);
  elsif current_setting('role', true) = 'service_role' then
    -- Fungsi "kelola-pengguna" hanya mengubah profil saat mendaftarkan akun baru.
    perform public.log_activity('pengguna', 'insert', new.id::text, 'Mendaftarkan pengguna "' || new.full_name || '"',
      concat_ws('; ', new.email, 'peran ' || (labels ->> new.role)));
  else
    v_detail := concat_ws('; ',
      public.log_diff('nama', '"' || old.full_name || '"', '"' || new.full_name || '"'),
      public.log_diff('peran', labels ->> old.role, labels ->> new.role),
      public.log_diff('status', case when old.is_active then 'aktif' else 'nonaktif' end, case when new.is_active then 'aktif' else 'nonaktif' end));
    if v_detail <> '' then
      perform public.log_activity('pengguna', 'update', new.id::text, 'Mengubah pengguna "' || new.full_name || '"', v_detail);
    end if;
  end if;
  return null;
end
$$;
drop trigger if exists profiles_log on public.profiles;
create trigger profiles_log after update or delete on public.profiles
  for each row execute function public.log_profiles();

create or replace function public.log_deleted_logs()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v record;
begin
  select count(*) as n, to_char(min(created_at) at time zone 'Asia/Jakarta', 'DD-MM-YYYY') as d0,
         to_char(max(created_at) at time zone 'Asia/Jakarta', 'DD-MM-YYYY') as d1 into v from gone;
  if v.n > 0 then
    perform public.log_activity('aktivitas', 'delete', '-', 'Menghapus ' || v.n || ' log aktivitas',
      'log tanggal ' || v.d0 || case when v.d0 <> v.d1 then ' sampai ' || v.d1 else '' end);
  end if;
  return null;
end
$$;
drop trigger if exists activity_logs_deleted on public.activity_logs;
create trigger activity_logs_deleted after delete on public.activity_logs
  referencing old table as gone for each statement execute function public.log_deleted_logs();

-- Kata sandi diganti lewat layanan login Supabase, yang tidak memberi tahu siapa pelakunya.
-- Kata sandinya sendiri tidak pernah dicatat, dan kegagalan mencatat tidak boleh menghalangi penggantian.
create or replace function public.log_password()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  perform public.log_activity('pengguna', 'update', new.id::text,
    'Kata sandi "' || coalesce((select full_name from public.profiles where id = new.id), new.email, '') || '" diganti',
    'oleh pemilik akun atau super admin');
  return null;
exception when others then
  raise warning 'log_password: %', sqlerrm;
  return null;
end
$$;
drop trigger if exists on_auth_password_changed on auth.users;
create trigger on_auth_password_changed after update on auth.users
  for each row when (old.encrypted_password is distinct from new.encrypted_password)
  execute function public.log_password();

-- ---------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.categories enable row level security;
alter table public.transactions enable row level security;
alter table public.tasks enable row level security;
alter table public.wallets enable row level security;
alter table public.transfers enable row level security;
alter table public.opening_balances enable row level security;
alter table public.savings_moves enable row level security;
alter table public.budgets enable row level security;
alter table public.budget_amounts enable row level security;
alter table public.notes enable row level security;
alter table public.note_items enable row level security;
alter table public.activity_logs enable row level security;

drop policy if exists activity_logs_select on public.activity_logs;
create policy activity_logs_select on public.activity_logs for select to authenticated
  using ((select public.is_super_admin()));

drop policy if exists activity_logs_delete on public.activity_logs;
create policy activity_logs_delete on public.activity_logs for delete to authenticated
  using ((select public.is_super_admin()));

drop policy if exists profiles_select on public.profiles;
create policy profiles_select on public.profiles for select to authenticated
  using (id = (select auth.uid()) or (select public.is_active_user()));

drop policy if exists profiles_update_own on public.profiles;
create policy profiles_update_own on public.profiles for update to authenticated
  using (id = (select auth.uid()) and (select public.is_active_user()))
  with check (id = (select auth.uid()));

drop policy if exists categories_select on public.categories;
create policy categories_select on public.categories for select to authenticated
  using ((select public.is_active_user()));

drop policy if exists categories_insert on public.categories;
create policy categories_insert on public.categories for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists categories_update on public.categories;
create policy categories_update on public.categories for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists categories_delete on public.categories;
create policy categories_delete on public.categories for delete to authenticated
  using ((select public.is_admin()));

-- Saldo awal: terlihat semua anggota (ikut dihitung di dashboard); dikelola admin & super admin.
drop policy if exists opening_balances_select on public.opening_balances;
create policy opening_balances_select on public.opening_balances for select to authenticated
  using ((select public.is_active_user()));
drop policy if exists opening_balances_insert on public.opening_balances; -- versi lama
drop policy if exists opening_balances_delete on public.opening_balances; -- versi lama
drop policy if exists opening_balances_update on public.opening_balances;
create policy opening_balances_update on public.opening_balances for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Tabungan: terlihat semua anggota; setor, ambil, dan hapus oleh admin & super admin.
drop policy if exists savings_moves_select on public.savings_moves;
create policy savings_moves_select on public.savings_moves for select to authenticated
  using ((select public.is_active_user()));
drop policy if exists savings_moves_insert on public.savings_moves;
create policy savings_moves_insert on public.savings_moves for insert to authenticated
  with check ((select public.is_admin()) and user_id = (select auth.uid()));
drop policy if exists savings_moves_delete on public.savings_moves;
create policy savings_moves_delete on public.savings_moves for delete to authenticated
  using ((select public.is_admin()));

-- Anggaran: terlihat semua anggota; diubah hanya lewat save_budget (admin & super admin).
drop policy if exists budgets_select on public.budgets;
create policy budgets_select on public.budgets for select to authenticated
  using ((select public.is_active_user()));
drop policy if exists budget_amounts_select on public.budget_amounts;
create policy budget_amounts_select on public.budget_amounts for select to authenticated
  using ((select public.is_active_user()));

-- Catatan: semua anggota boleh melihat, menambah, mengubah, dan mencentang;
-- satu catatan utuh hanya bisa dihapus pembuatnya atau super admin.
drop policy if exists notes_select on public.notes;
create policy notes_select on public.notes for select to authenticated
  using ((select public.is_active_user()));
drop policy if exists notes_insert on public.notes;
create policy notes_insert on public.notes for insert to authenticated
  with check ((select public.is_active_user()) and user_id = (select auth.uid()));
drop policy if exists notes_update on public.notes;
create policy notes_update on public.notes for update to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));
drop policy if exists notes_delete on public.notes;
create policy notes_delete on public.notes for delete to authenticated
  using ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())));
drop policy if exists note_items_all on public.note_items;
create policy note_items_all on public.note_items for all to authenticated
  using ((select public.is_active_user())) with check ((select public.is_active_user()));

-- Transaksi: bersama terlihat semua anggota; diubah/dihapus hanya oleh pemilik atau super admin.
drop policy if exists transactions_select on public.transactions;
create policy transactions_select on public.transactions for select to authenticated
  using ((select public.is_active_user()) and (is_shared or user_id = (select auth.uid()) or (select public.is_super_admin())));
drop policy if exists transactions_insert on public.transactions;
create policy transactions_insert on public.transactions for insert to authenticated
  with check ((select public.is_active_user()) and user_id = (select auth.uid()));
drop policy if exists transactions_update on public.transactions;
create policy transactions_update on public.transactions for update to authenticated
  using ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())))
  with check ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())));
drop policy if exists transactions_delete on public.transactions;
create policy transactions_delete on public.transactions for delete to authenticated
  using ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())));

-- Dompet: bersama terlihat semua anggota; diatur oleh pembuatnya atau super admin.
drop policy if exists wallets_select on public.wallets;
create policy wallets_select on public.wallets for select to authenticated
  using ((select public.is_active_user()) and (is_shared or user_id = (select auth.uid()) or (select public.is_super_admin())));
drop policy if exists wallets_insert on public.wallets;
create policy wallets_insert on public.wallets for insert to authenticated
  with check ((select public.is_active_user()) and user_id = (select auth.uid()));
drop policy if exists wallets_update on public.wallets;
create policy wallets_update on public.wallets for update to authenticated
  using ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())))
  with check ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())));
drop policy if exists wallets_delete on public.wallets;
create policy wallets_delete on public.wallets for delete to authenticated
  using ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())));

-- Transfer: terlihat bila salah satu dompetnya terlihat (subkueri wallets ikut dibatasi RLS).
drop policy if exists transfers_select on public.transfers;
create policy transfers_select on public.transfers for select to authenticated
  using (from_wallet in (select id from public.wallets) or to_wallet in (select id from public.wallets));
drop policy if exists transfers_insert on public.transfers;
create policy transfers_insert on public.transfers for insert to authenticated
  with check (
    (select public.is_active_user()) and user_id = (select auth.uid())
    and from_wallet in (select id from public.wallets where is_shared or user_id = (select auth.uid()))
    and to_wallet in (select id from public.wallets where is_shared or user_id = (select auth.uid()))
  );
drop policy if exists transfers_delete on public.transfers;
create policy transfers_delete on public.transfers for delete to authenticated
  using ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())));

-- Tugas: tugas bersama boleh dicentang/diubah semua anggota; dihapus hanya oleh pemilik atau super admin.
drop policy if exists tasks_select on public.tasks;
create policy tasks_select on public.tasks for select to authenticated
  using ((select public.is_active_user()) and (is_shared or user_id = (select auth.uid()) or (select public.is_super_admin())));
drop policy if exists tasks_insert on public.tasks;
create policy tasks_insert on public.tasks for insert to authenticated
  with check ((select public.is_active_user()) and user_id = (select auth.uid()));
drop policy if exists tasks_update on public.tasks;
create policy tasks_update on public.tasks for update to authenticated
  using ((select public.is_active_user()) and (is_shared or user_id = (select auth.uid()) or (select public.is_super_admin())))
  with check ((select public.is_active_user()) and (is_shared or user_id = (select auth.uid()) or (select public.is_super_admin())));
drop policy if exists tasks_delete on public.tasks;
create policy tasks_delete on public.tasks for delete to authenticated
  using ((select public.is_active_user()) and (user_id = (select auth.uid()) or (select public.is_super_admin())));

-- ---------------------------------------------------------------------------
-- HAK AKSES (eksplisit; user_id, peran, dan status tidak bisa diubah langsung)
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.categories, public.transactions, public.tasks, public.wallets, public.transfers, public.opening_balances, public.savings_moves,
  public.budgets, public.budget_amounts, public.notes, public.note_items, public.activity_logs from anon, authenticated;
grant select, delete on public.activity_logs to authenticated; -- RLS membatasi ke super admin
grant select, update (full_name) on public.profiles to authenticated;
grant select, delete, insert (kind, name, is_active), update (name, is_active) on public.categories to authenticated;
grant select, delete,
      insert (kind, amount, category_id, wallet_id, budget_id, note, tx_date, is_shared),
      update (kind, amount, category_id, wallet_id, budget_id, note, tx_date, is_shared) on public.transactions to authenticated;
grant select, delete,
      insert (title, note, due_date, priority, is_done, is_shared),
      update (title, note, due_date, priority, is_done, is_shared) on public.tasks to authenticated;
grant select, delete, insert (name, kind, opening_balance, is_shared, is_active),
      update (name, kind, opening_balance, is_active) on public.wallets to authenticated;
grant select, delete, insert (from_wallet, to_wallet, amount, note, tx_date) on public.transfers to authenticated;
grant select, update (amount) on public.opening_balances to authenticated;
grant select, delete, insert (kind, amount, note, tx_date) on public.savings_moves to authenticated;
grant select on public.budgets, public.budget_amounts to authenticated;
grant select, delete, insert (title, kind, color), update (title, body, color, is_pinned) on public.notes to authenticated;
grant select, delete, insert (note_id, text), update (text, is_done) on public.note_items to authenticated;
grant select, update on public.profiles to service_role; -- dipakai fungsi "kelola-pengguna"

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_active_user(), public.is_admin(), public.is_super_admin(),
  public.super_set_user(uuid, text, text, boolean), public.wallet_balances(date), public.dashboard_summary(date, text),
  public.budget_summary(date), public.save_budget(bigint, text, bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- PEMBARUAN LANGSUNG (Supabase Realtime): perubahan catatan dikirim ke perangkat lain.
-- Realtime tetap mematuhi RLS di atas.
-- ---------------------------------------------------------------------------

do $$
declare
  t text;
begin
  if not exists (select 1 from pg_publication where pubname = 'supabase_realtime') then
    create publication supabase_realtime;
  end if;
  foreach t in array array['notes', 'note_items'] loop
    if not exists (select 1 from pg_publication_tables where pubname = 'supabase_realtime' and schemaname = 'public' and tablename = t) then
      execute format('alter publication supabase_realtime add table public.%I', t);
    end if;
  end loop;
end
$$;

-- ---------------------------------------------------------------------------
-- KATEGORI BAWAAN (hanya diisi bila tabel masih kosong)
-- ---------------------------------------------------------------------------

insert into public.categories (kind, name)
select v.kind, v.name
from (values
  ('in', 'Gaji'), ('in', 'Usaha'), ('in', 'Bonus / THR'), ('in', 'Hadiah'), ('in', 'Lainnya'),
  ('out', 'Makan & Minum'), ('out', 'Belanja Rumah'), ('out', 'Transportasi'), ('out', 'Listrik, Air & Internet'),
  ('out', 'Pendidikan'), ('out', 'Kesehatan'), ('out', 'Cicilan / Utang'), ('out', 'Sedekah'),
  ('out', 'Hiburan'), ('out', 'Tabungan / Investasi'), ('out', 'Lainnya')
) as v (kind, name)
where not exists (select 1 from public.categories);
