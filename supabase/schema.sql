-- =============================================================================
-- Catatan Keuangan — skema database Supabase
-- Jalankan seluruh file ini di Supabase Dashboard → SQL Editor → Run.
-- Aman dijalankan ulang.
--
-- Peran:
--   super_admin : hanya 1 akun. Mendaftarkan & mengelola pengguna, melihat semua catatan.
--   admin       : mengelola saldo awal. TIDAK bisa melihat catatan pribadi orang lain.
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

-- Catatan: kind 'list' = checklist (isinya di note_items), 'text' = tulisan bebas (isinya di body). Dipakai bersama semua anggota.
create table if not exists public.notes (
  id bigint generated always as identity primary key,
  user_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  title text not null check (length(trim(title)) between 1 and 80),
  created_at timestamptz not null default now()
);
alter table public.notes add column if not exists kind text not null default 'list' check (kind in ('list', 'text'));
alter table public.notes add column if not exists body text not null default '' check (length(body) <= 10000);
create table if not exists public.note_items (
  id bigint generated always as identity primary key,
  note_id bigint not null references public.notes (id) on delete cascade,
  text text not null check (length(trim(text)) between 1 and 200),
  is_done boolean not null default false
);
create index if not exists note_items_note_idx on public.note_items (note_id);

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

-- Saldo awal dompet bersama (tahap 2) dipindah ke tabel opening_balances; total saldo tidak berubah.
with moved as (
  insert into public.opening_balances (name, amount)
  select name, opening_balance from public.wallets where is_shared and opening_balance > 0 order by id
)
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

-- Ringkasan dashboard. SECURITY INVOKER: hanya menghitung baris yang boleh dilihat pemanggil.
--   p_scope 'all'     : bersama + pribadi sendiri
--           'shared'  : bersama saja
--           'private' : pribadi sendiri saja
-- Saldo dihitung dari saldo awal + dompet, sedangkan masuk/keluar dari transaksi. Belanja bersama yang dibayar
-- dari dompet pribadi anggota lain terhitung sebagai pengeluaran, tetapi tidak mengurangi saldo Anda.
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
alter table public.notes enable row level security;
alter table public.note_items enable row level security;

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
drop policy if exists opening_balances_insert on public.opening_balances;
create policy opening_balances_insert on public.opening_balances for insert to authenticated
  with check ((select public.is_admin()));
drop policy if exists opening_balances_update on public.opening_balances;
create policy opening_balances_update on public.opening_balances for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists opening_balances_delete on public.opening_balances;
create policy opening_balances_delete on public.opening_balances for delete to authenticated
  using ((select public.is_admin()));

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

revoke all on public.profiles, public.categories, public.transactions, public.tasks, public.wallets, public.transfers, public.opening_balances,
  public.notes, public.note_items from anon, authenticated;
grant select, update (full_name) on public.profiles to authenticated;
grant select, delete, insert (kind, name, is_active), update (name, is_active) on public.categories to authenticated;
grant select, delete,
      insert (kind, amount, category_id, wallet_id, note, tx_date, is_shared),
      update (kind, amount, category_id, wallet_id, note, tx_date, is_shared) on public.transactions to authenticated;
grant select, delete,
      insert (title, note, due_date, priority, is_done, is_shared),
      update (title, note, due_date, priority, is_done, is_shared) on public.tasks to authenticated;
grant select, delete, insert (name, kind, opening_balance, is_shared, is_active),
      update (name, kind, opening_balance, is_active) on public.wallets to authenticated;
grant select, delete, insert (from_wallet, to_wallet, amount, note, tx_date) on public.transfers to authenticated;
grant select, delete, insert (name, amount), update (name, amount) on public.opening_balances to authenticated;
grant select, delete, insert (title, kind), update (title, body) on public.notes to authenticated;
grant select, delete, insert (note_id, text), update (text, is_done) on public.note_items to authenticated;
grant select, update on public.profiles to service_role; -- dipakai fungsi "kelola-pengguna"

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_active_user(), public.is_admin(), public.is_super_admin(),
  public.super_set_user(uuid, text, text, boolean), public.wallet_balances(date), public.dashboard_summary(date, text) to authenticated;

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
