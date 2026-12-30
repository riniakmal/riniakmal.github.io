-- =============================================================================
-- Catatan Keuangan — skema database Supabase
-- Jalankan seluruh file ini di Supabase Dashboard → SQL Editor → Run.
-- Aman dijalankan ulang.
--
-- PERTAMA KALI dijalankan di versi ini: transaksi, saldo awal, tabungan, dan anggaran versi lama DIHAPUS
-- (mulai dari 0). Catatan, akun, dan log aktivitas tetap ada.
--
-- Peran:
--   super_admin : hanya 1 akun. Semua hak admin, ditambah mengelola pengguna, melihat log aktivitas dan arsip.
--   admin       : mengelola semua isian, tutup bulan, dan pengaturan aplikasi. TIDAK bisa melihat arsip.
--   user        : anggota keluarga biasa; mencatat pemasukan, pengeluaran, dan catatan.
-- Akun pertama yang dibuat otomatis menjadi super_admin.
-- =============================================================================

-- ---------------------------------------------------------------------------
-- TABEL VERSI LAMA
-- ---------------------------------------------------------------------------

drop table if exists public.transactions, public.transfers, public.wallets, public.categories,
  public.opening_balances, public.savings_moves, public.budget_amounts, public.budgets cascade;
-- Tugas lama hanya dibuang bila kosong, supaya tidak ada tulisan yang hilang diam-diam.
do $$
declare
  v_empty boolean;
begin
  if to_regclass('public.tasks') is not null then
    execute 'select not exists (select 1 from public.tasks)' into v_empty;
    if v_empty then drop table public.tasks; end if;
  end if;
end
$$;
drop function if exists public.dashboard_summary(date, text), public.budget_summary(date), public.save_budget(bigint, text, bigint),
  public.wallet_balances(date), public.ensure_first_wallet(), public.check_transaction_wallet(), public.check_savings(),
  public.log_transactions(), public.log_opening_balances(), public.log_savings_moves();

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

-- Arsip satu periode (bulan). Isinya baris entries yang archive_id-nya menunjuk ke sini; hanya super admin yang bisa melihat.
create table if not exists public.archives (
  id bigint generated always as identity primary key,
  period date not null unique check (extract(day from period) = 1),
  updated_at timestamptz not null default now()
);

-- Semua isian uang: 'in' pemasukan, 'out' pengeluaran, 'savings' tabungan, 'next' pemasukan untuk bulan depan.
-- Saldo = in - out yang belum diarsipkan. Tabungan dan bulan depan tidak ikut dihitung.
-- moved_to: baris bulan depan yang sudah disalin ke pemasukan. Kosong lagi bila salinannya dihapus.
create table if not exists public.entries (
  id bigint generated always as identity primary key,
  kind text not null check (kind in ('in', 'out', 'savings', 'next')),
  entry_date date not null default current_date,
  note text not null check (length(trim(note)) between 1 and 200),
  amount bigint not null check (amount between 1 and 999999999999),
  user_id uuid not null default auth.uid() references public.profiles (id) on delete restrict,
  created_at timestamptz not null default now(),
  archive_id bigint references public.archives (id) on delete restrict,
  moved_to bigint references public.entries (id) on delete set null,
  check (moved_to is null or kind = 'next')
);
create index if not exists entries_active_idx on public.entries (kind, id) where archive_id is null;
create index if not exists entries_archive_idx on public.entries (archive_id, kind, id) where archive_id is not null;
create index if not exists entries_moved_idx on public.entries (moved_to) where moved_to is not null;
create index if not exists entries_user_idx on public.entries (user_id);

-- Jenis tabungan. unit 'gram' (mis. emas): tiap isian juga mencatat beratnya. Dua jenis awal hanya dibuat sekali.
do $$
begin
  if to_regclass('public.savings_types') is null then
    create table public.savings_types (
      id bigint generated always as identity primary key,
      name text not null check (length(trim(name)) between 1 and 30),
      unit text not null default 'rupiah' check (unit in ('rupiah', 'gram')),
      created_at timestamptz not null default now()
    );
    create unique index savings_types_name_idx on public.savings_types (lower(trim(name)));
    insert into public.savings_types (name, unit) values ('Tabungan Uang', 'rupiah'), ('Tabungan Emas', 'gram');
  end if;
end
$$;
alter table public.entries add column if not exists savings_type_id bigint references public.savings_types (id) on delete restrict;
alter table public.entries add column if not exists grams numeric(10, 3) check (grams > 0);
-- Tabungan yang dicatat sebelum ada jenis masuk ke jenis uang pertama.
update public.entries set savings_type_id = (select min(id) from public.savings_types where unit = 'rupiah') where kind = 'savings' and savings_type_id is null;
alter table public.entries drop constraint if exists entries_savings_check;
alter table public.entries add constraint entries_savings_check check ((kind = 'savings') = (savings_type_id is not null) and (kind = 'savings' or grams is null));
create index if not exists entries_savings_idx on public.entries (savings_type_id, id) where savings_type_id is not null;

-- Target: hanya pencatatan, tidak memengaruhi saldo.
create table if not exists public.targets (
  id bigint generated always as identity primary key,
  name text not null check (length(trim(name)) between 1 and 80),
  price bigint not null check (price between 1 and 999999999999),
  created_at timestamptz not null default now()
);
create table if not exists public.target_funds (
  id bigint generated always as identity primary key,
  target_id bigint not null references public.targets (id) on delete cascade,
  amount bigint not null check (amount between 1 and 999999999999),
  fund_date date not null default current_date
);
create index if not exists target_funds_target_idx on public.target_funds (target_id);

-- Pengaturan aplikasi, tepat satu baris. logo, icons, dan photos berisi nama berkas di Storage.
create table if not exists public.app_settings (
  id boolean primary key default true check (id),
  app_name text not null default 'Catatan Keuangan' check (length(trim(app_name)) between 1 and 30),
  logo text,
  icons jsonb not null default '{}' check (jsonb_typeof(icons) = 'object'),
  photos jsonb not null default '[]' check (jsonb_typeof(photos) = 'array' and jsonb_array_length(photos) <= 10)
);
insert into public.app_settings default values on conflict do nothing;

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
  area text not null, -- pemasukan, pengeluaran, tabungan, bulan_depan, target, catatan, pengaturan, pengguna, aktivitas
  action text not null check (action in ('insert', 'update', 'delete')),
  record_id text not null,
  description text not null,
  detail text not null default ''
);
-- Tulisan catatan sebelum dan sesudah diubah (perubahan lain cukup di description/detail).
alter table public.activity_logs add column if not exists old_text text;
alter table public.activity_logs add column if not exists new_text text;
alter table public.activity_logs drop constraint if exists activity_logs_area_check;
create index if not exists activity_logs_created_idx on public.activity_logs (created_at desc, id desc);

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

-- Jumlah tiap jenis yang belum diarsipkan.
create or replace function public.totals()
returns jsonb language sql stable security invoker set search_path = '' as $$
  select jsonb_build_object(
    'in', coalesce(sum(amount) filter (where kind = 'in'), 0), 'out', coalesce(sum(amount) filter (where kind = 'out'), 0),
    'savings', coalesce(sum(amount) filter (where kind = 'savings'), 0), 'next', coalesce(sum(amount) filter (where kind = 'next'), 0),
    'next_unmoved', count(*) filter (where kind = 'next' and moved_to is null))
  from public.entries where archive_id is null
$$;

-- Jenis tabungan beserta jumlahnya.
create or replace function public.savings_list()
returns table (id bigint, name text, unit text, amount bigint, grams numeric, entries bigint) language sql stable security invoker set search_path = '' as $$
  select t.id, t.name, t.unit, coalesce(sum(e.amount), 0)::bigint, coalesce(sum(e.grams), 0), count(e.id)
  from public.savings_types t left join public.entries e on e.savings_type_id = t.id
  group by t.id order by t.id
$$;

-- Berat wajib untuk jenis bersatuan gram, dan diabaikan untuk jenis rupiah.
create or replace function public.check_grams()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if (select unit from public.savings_types where id = new.savings_type_id) = 'gram' then
    if new.grams is null then raise exception 'Berat (gram) wajib diisi.'; end if;
  else
    new.grams := null;
  end if;
  return new;
end
$$;
drop trigger if exists entries_grams on public.entries;
create trigger entries_grams before insert or update on public.entries
  for each row when (new.kind = 'savings') execute function public.check_grams();

-- Daftar arsip beserta jumlahnya; sisa saldo = in - out.
create or replace function public.archive_list()
returns table (id bigint, period date, "in" bigint, "out" bigint) language sql stable security invoker set search_path = '' as $$
  select a.id, a.period, coalesce(sum(e.amount) filter (where e.kind = 'in'), 0)::bigint, coalesce(sum(e.amount) filter (where e.kind = 'out'), 0)::bigint
  from public.archives a left join public.entries e on e.archive_id = a.id
  group by a.id order by a.period desc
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

create or replace function public.log_area(p_kind text)
returns text language sql immutable set search_path = '' as $$
  select case p_kind when 'in' then 'pemasukan' when 'out' then 'pengeluaran' when 'savings' then 'tabungan' else 'bulan_depan' end
$$;
create or replace function public.log_grams(p_grams numeric)
returns text language sql immutable set search_path = '' as $$
  select replace(trim_scale(p_grams)::text, '.', ',') || ' gram'
$$;

create or replace function public.log_entries()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.entries := case when tg_op = 'DELETE' then old else new end;
  v_label text := replace(public.log_area(r.kind), '_', ' ');
  v_owner text;
  v_detail text;
  v_type text := (select name from public.savings_types where id = r.savings_type_id);
begin
  -- Tutup bulan, clear all, dan pemindahan dicatat satu baris oleh fungsinya, bukan per isian.
  if current_setting('app.bulk', true) = '1' then return null; end if;
  if r.user_id is distinct from auth.uid() then
    select 'milik ' || full_name into v_owner from public.profiles where id = r.user_id;
  end if;
  if tg_op = 'UPDATE' then
    v_detail := concat_ws('; ',
      public.log_diff('nominal', public.log_rupiah(old.amount), public.log_rupiah(new.amount)),
      public.log_diff('berat', public.log_grams(old.grams), public.log_grams(new.grams)),
      public.log_diff('keterangan', '"' || old.note || '"', '"' || new.note || '"'),
      public.log_diff('tanggal', to_char(old.entry_date, 'DD-MM-YYYY'), to_char(new.entry_date, 'DD-MM-YYYY')));
    if v_detail <> '' then
      perform public.log_activity(public.log_area(r.kind), 'update', r.id::text, 'Mengubah ' || v_label || ' "' || r.note || '"', concat_ws('; ', v_detail, v_type, v_owner));
    end if;
  else
    perform public.log_activity(public.log_area(r.kind), lower(tg_op), r.id::text,
      case tg_op when 'INSERT' then 'Menambah ' else 'Menghapus ' end || v_label || ' "' || r.note || '"',
      concat_ws('; ', v_type, public.log_grams(r.grams), public.log_rupiah(r.amount), 'tanggal ' || to_char(r.entry_date, 'DD-MM-YYYY'), v_owner));
  end if;
  return null;
end
$$;
drop trigger if exists entries_log on public.entries;
create trigger entries_log after insert or update or delete on public.entries
  for each row execute function public.log_entries();

create or replace function public.log_savings_types()
returns trigger language plpgsql security definer set search_path = '' as $$
begin
  if tg_op = 'INSERT' then
    perform public.log_activity('tabungan', 'insert', new.id::text, 'Menambah jenis tabungan "' || new.name || '"', 'satuan ' || new.unit);
  elsif tg_op = 'DELETE' then
    perform public.log_activity('tabungan', 'delete', old.id::text, 'Menghapus jenis tabungan "' || old.name || '"', '');
  elsif old.name <> new.name then
    perform public.log_activity('tabungan', 'update', new.id::text, 'Mengubah jenis tabungan "' || new.name || '"', public.log_diff('nama', '"' || old.name || '"', '"' || new.name || '"'));
  end if;
  return null;
end
$$;
drop trigger if exists savings_types_log on public.savings_types;
create trigger savings_types_log after insert or update or delete on public.savings_types
  for each row execute function public.log_savings_types();

create or replace function public.log_targets()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_detail text;
begin
  if tg_op = 'UPDATE' then
    v_detail := concat_ws('; ', public.log_diff('nama', '"' || old.name || '"', '"' || new.name || '"'),
                                public.log_diff('estimasi harga', public.log_rupiah(old.price), public.log_rupiah(new.price)));
    if v_detail <> '' then perform public.log_activity('target', 'update', new.id::text, 'Mengubah target "' || new.name || '"', v_detail); end if;
  elsif tg_op = 'INSERT' then
    perform public.log_activity('target', 'insert', new.id::text, 'Menambah target "' || new.name || '"', public.log_rupiah(new.price));
  else
    perform public.log_activity('target', 'delete', old.id::text, 'Menghapus target "' || old.name || '"', public.log_rupiah(old.price));
  end if;
  return null;
end
$$;
drop trigger if exists targets_log on public.targets;
create trigger targets_log after insert or update or delete on public.targets
  for each row execute function public.log_targets();

create or replace function public.log_target_funds()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  r public.target_funds := case when tg_op = 'DELETE' then old else new end;
  v_name text := (select name from public.targets where id = r.target_id);
begin
  if v_name is null then return null; end if; -- ikut terhapus bersama targetnya
  perform public.log_activity('target', lower(tg_op), r.target_id::text,
    case tg_op when 'INSERT' then 'Menambah' else 'Menghapus' end || ' dana target "' || v_name || '"',
    public.log_rupiah(r.amount) || '; tanggal ' || to_char(r.fund_date, 'DD-MM-YYYY'));
  return null;
end
$$;
drop trigger if exists target_funds_log on public.target_funds;
create trigger target_funds_log after insert or delete on public.target_funds
  for each row execute function public.log_target_funds();

create or replace function public.log_settings()
returns trigger language plpgsql security definer set search_path = '' as $$
declare
  v_detail text := concat_ws('; ', public.log_diff('nama aplikasi', '"' || old.app_name || '"', '"' || new.app_name || '"'),
    case when old.logo is distinct from new.logo then 'ikon aplikasi diganti' end,
    case when old.icons <> new.icons then 'ikon menu diganti' end,
    case when old.photos <> new.photos then 'foto diubah dari ' || jsonb_array_length(old.photos) || ' menjadi ' || jsonb_array_length(new.photos) || ' foto' end);
begin
  if v_detail <> '' then perform public.log_activity('pengaturan', 'update', '-', 'Mengubah pengaturan aplikasi', v_detail); end if;
  return null;
end
$$;
drop trigger if exists app_settings_log on public.app_settings;
create trigger app_settings_log after update on public.app_settings
  for each row execute function public.log_settings();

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
-- TUTUP BULAN, CLEAR ALL, DAN PEMINDAHAN (admin & super admin)
-- ---------------------------------------------------------------------------

-- Periode yang ditutup: bulan ini atau bulan lalu. Bila kosong: sampai tanggal 10 dianggap menutup bulan lalu.
create or replace function public.closing_period(p_period date)
returns date language plpgsql stable set search_path = '' as $$
declare
  v_today date := (now() at time zone 'Asia/Jakarta')::date;
  v_now date := date_trunc('month', v_today::timestamp)::date;
  v_prev date := (v_now - interval '1 month')::date;
begin
  if p_period is null then return case when extract(day from v_today) <= 10 then v_prev else v_now end; end if;
  if p_period not in (v_now, v_prev) then raise exception 'Periode harus bulan ini atau bulan lalu.'; end if;
  return p_period;
end
$$;

-- Mengarsipkan isian satu jenis. Pemasukan yang disalin dari Bulan Depan dilewati selama baris asalnya belum dikosongkan,
-- karena itu uang bulan berikutnya. Mengembalikan jumlah baris.
create or replace function public.archive_kind(p_kind text, p_period date)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_archive bigint;
  v_count integer;
begin
  insert into public.archives (period) values (p_period) on conflict (period) do update set updated_at = now() returning id into v_archive;
  update public.entries e set archive_id = v_archive
   where e.archive_id is null and e.kind = p_kind
     and not (p_kind = 'in' and exists (select 1 from public.entries n where n.moved_to = e.id and n.archive_id is null));
  get diagnostics v_count = row_count;
  if v_count = 0 then delete from public.archives a where a.id = v_archive and not exists (select 1 from public.entries e where e.archive_id = a.id); end if;
  return v_count;
end
$$;

-- Menyalin isian Bulan Depan yang belum dipindahkan ke Pemasukan: tanggal, keterangan, nominal, dan pencatatnya sama persis.
create or replace function public.copy_next()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  n record;
  v_id bigint;
  v_count integer := 0;
begin
  for n in select * from public.entries where kind = 'next' and archive_id is null and moved_to is null order by id loop
    insert into public.entries (kind, entry_date, note, amount, user_id) values ('in', n.entry_date, n.note, n.amount, n.user_id) returning id into v_id;
    update public.entries set moved_to = v_id where id = n.id;
    v_count := v_count + 1;
  end loop;
  return v_count;
end
$$;

create or replace function public.begin_bulk()
returns void language plpgsql security definer set search_path = '' as $$
begin
  if not public.is_admin() then raise exception 'Khusus admin' using errcode = '42501'; end if;
  lock table public.entries in share row exclusive mode; -- isian yang masuk bersamaan menunggu, jadi tidak ada yang terlewat
  perform set_config('app.bulk', '1', true);
end
$$;

create or replace function public.move_next()
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
begin
  perform public.begin_bulk();
  v_count := public.copy_next();
  perform set_config('app.bulk', '', true);
  if v_count = 0 then raise exception 'Semua data sudah dipindahkan.'; end if;
  perform public.log_activity('bulan_depan', 'update', '-', 'Memindahkan ' || v_count || ' data Bulan Depan ke Pemasukan');
  return v_count;
end
$$;

create or replace function public.clear_entries(p_kind text)
returns integer language plpgsql security definer set search_path = '' as $$
declare
  v_count integer;
  v_period date := public.closing_period(null);
begin
  if p_kind is null or p_kind not in ('in', 'out', 'next') then raise exception 'Jenis tidak valid.'; end if;
  perform public.begin_bulk();
  if p_kind = 'next' and exists (select 1 from public.entries where kind = 'next' and archive_id is null and moved_to is null) then
    raise exception 'Pindahkan dulu semua data ke Pemasukan.';
  end if;
  v_count := public.archive_kind(p_kind, v_period);
  perform set_config('app.bulk', '', true);
  if v_count = 0 then raise exception 'Tidak ada data yang bisa dikosongkan.'; end if;
  perform public.log_activity(public.log_area(p_kind), 'delete', '-', 'Mengosongkan ' || v_count || ' data ' || replace(public.log_area(p_kind), '_', ' '), 'masuk arsip ' || to_char(v_period, 'MM-YYYY'));
  return v_count;
end
$$;

-- Urutannya penting: kosongkan bulan ini dulu, baru isi dengan data Bulan Depan. Semua berhasil atau semua batal.
create or replace function public.close_month(p_period date default null)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_period date := public.closing_period(p_period);
  v_in integer;
  v_out integer;
  v_next integer;
  v_id bigint;
  v_left bigint;
begin
  perform public.begin_bulk();
  v_in := public.archive_kind('in', v_period);
  v_out := public.archive_kind('out', v_period);
  perform public.copy_next();
  v_next := public.archive_kind('next', v_period);
  perform set_config('app.bulk', '', true);
  if v_in + v_out + v_next = 0 then raise exception 'Belum ada data untuk ditutup.'; end if;
  select a.id into v_id from public.archives a where a.period = v_period;
  select coalesce(sum(case kind when 'in' then amount when 'out' then -amount else 0 end), 0) into v_left from public.entries where archive_id = v_id;
  perform public.log_activity('pengaturan', 'update', '-', 'Menutup bulan ' || to_char(v_period, 'MM-YYYY'),
    v_in || ' pemasukan dan ' || v_out || ' pengeluaran dikosongkan; ' || v_next || ' data Bulan Depan menjadi pemasukan; sisa saldo '
      || case when v_left < 0 then '-' else '' end || public.log_rupiah(abs(v_left)));
end
$$;

-- Menghapus arsip satu bulan secara permanen; satu baris log menyimpan ringkasannya.
create or replace function public.delete_archive(p_id bigint)
returns void language plpgsql security definer set search_path = '' as $$
declare
  v_period date;
  v_in bigint;
  v_out bigint;
begin
  if not public.is_super_admin() then raise exception 'Khusus super admin' using errcode = '42501'; end if;
  perform public.begin_bulk();
  select a.period into v_period from public.archives a where a.id = p_id;
  if v_period is null then raise exception 'Arsip tidak ditemukan.'; end if;
  select coalesce(sum(amount) filter (where kind = 'in'), 0), coalesce(sum(amount) filter (where kind = 'out'), 0)
    into v_in, v_out from public.entries where archive_id = p_id;
  delete from public.entries where archive_id = p_id;
  delete from public.archives where id = p_id;
  perform set_config('app.bulk', '', true);
  perform public.log_activity('pengaturan', 'delete', '-', 'Menghapus arsip ' || to_char(v_period, 'MM-YYYY'),
    'pemasukan ' || public.log_rupiah(v_in) || ', pengeluaran ' || public.log_rupiah(v_out));
end
$$;

-- ---------------------------------------------------------------------------
-- ROW LEVEL SECURITY
-- ---------------------------------------------------------------------------

alter table public.profiles enable row level security;
alter table public.archives enable row level security;
alter table public.entries enable row level security;
alter table public.savings_types enable row level security;
alter table public.targets enable row level security;
alter table public.target_funds enable row level security;
alter table public.app_settings enable row level security;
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

-- Arsip hanya untuk super admin, dan tidak bisa diubah siapa pun lewat aplikasi.
drop policy if exists archives_select on public.archives;
create policy archives_select on public.archives for select to authenticated
  using ((select public.is_super_admin()));

-- Isian aktif terlihat semua anggota. Pemasukan dan pengeluaran dicatat siapa saja dan diubah pemiliknya atau admin;
-- tabungan dan bulan depan hanya oleh admin. Baris Bulan Depan yang sudah dipindahkan tidak bisa diubah.
drop policy if exists entries_select on public.entries;
create policy entries_select on public.entries for select to authenticated
  using ((select public.is_active_user()) and (archive_id is null or (select public.is_super_admin())));
drop policy if exists entries_insert on public.entries;
create policy entries_insert on public.entries for insert to authenticated
  with check (user_id = (select auth.uid()) and ((select public.is_admin()) or (kind in ('in', 'out') and (select public.is_active_user()))));
drop policy if exists entries_update on public.entries;
create policy entries_update on public.entries for update to authenticated
  using (archive_id is null and moved_to is null
         and ((select public.is_admin()) or (kind in ('in', 'out') and user_id = (select auth.uid()) and (select public.is_active_user()))));
drop policy if exists entries_delete on public.entries;
create policy entries_delete on public.entries for delete to authenticated
  using (archive_id is null
         and ((select public.is_admin()) or (kind in ('in', 'out') and user_id = (select auth.uid()) and (select public.is_active_user()))));

-- Target: terlihat semua anggota, dikelola admin.
drop policy if exists savings_types_select on public.savings_types;
create policy savings_types_select on public.savings_types for select to authenticated using ((select public.is_active_user()));
drop policy if exists savings_types_write on public.savings_types;
create policy savings_types_write on public.savings_types for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

drop policy if exists targets_select on public.targets;
create policy targets_select on public.targets for select to authenticated using ((select public.is_active_user()));
drop policy if exists targets_write on public.targets;
create policy targets_write on public.targets for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));
drop policy if exists target_funds_select on public.target_funds;
create policy target_funds_select on public.target_funds for select to authenticated using ((select public.is_active_user()));
drop policy if exists target_funds_write on public.target_funds;
create policy target_funds_write on public.target_funds for all to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

-- Pengaturan: nama dan ikon aplikasi dibaca juga di halaman login (lihat hak akses kolom); diubah admin.
drop policy if exists app_settings_select on public.app_settings;
create policy app_settings_select on public.app_settings for select to anon, authenticated using (true);
drop policy if exists app_settings_update on public.app_settings;
create policy app_settings_update on public.app_settings for update to authenticated
  using ((select public.is_admin())) with check ((select public.is_admin()));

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

-- ---------------------------------------------------------------------------
-- HAK AKSES (eksplisit; pemilik, peran, status, dan arsip tidak bisa diubah langsung)
-- ---------------------------------------------------------------------------

revoke all on public.profiles, public.archives, public.entries, public.savings_types, public.targets, public.target_funds, public.app_settings,
  public.notes, public.note_items, public.activity_logs from anon, authenticated;
grant select, delete on public.activity_logs to authenticated; -- RLS membatasi ke super admin
grant select, update (full_name) on public.profiles to authenticated;
grant select on public.archives to authenticated; -- RLS membatasi ke super admin
grant select, delete, insert (kind, entry_date, note, amount, savings_type_id, grams), update (entry_date, note, amount, grams) on public.entries to authenticated;
grant select, delete, insert (name, unit), update (name) on public.savings_types to authenticated;
grant select, delete, insert (name, price), update (name, price) on public.targets to authenticated;
grant select, delete, insert (target_id, amount, fund_date) on public.target_funds to authenticated;
grant select (app_name, logo) on public.app_settings to anon;
grant select, update (app_name, logo, icons, photos) on public.app_settings to authenticated;
grant select, delete, insert (title, kind, color), update (title, body, color, is_pinned) on public.notes to authenticated;
grant select, delete, insert (note_id, text), update (text, is_done) on public.note_items to authenticated;
grant select, update on public.profiles to service_role; -- dipakai fungsi "kelola-pengguna"

revoke execute on all functions in schema public from public, anon, authenticated;
grant execute on function public.is_active_user(), public.is_admin(), public.is_super_admin(), public.super_set_user(uuid, text, text, boolean),
  public.totals(), public.savings_list(), public.archive_list(), public.move_next(), public.clear_entries(text), public.close_month(date), public.delete_archive(bigint) to authenticated;

-- ---------------------------------------------------------------------------
-- BERKAS (Supabase Storage)
-- ---------------------------------------------------------------------------

-- app-assets: ikon aplikasi dan ikon menu, terbuka karena dipakai halaman login dan layar utama HP.
-- photos: foto dashboard, hanya bisa dibuka setelah login.
insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types) values
  ('app-assets', 'app-assets', true, 2097152, array['image/png', 'image/jpeg', 'image/webp', 'image/gif', 'application/json']),
  ('photos', 'photos', false, 5242880, array['image/png', 'image/jpeg', 'image/webp'])
on conflict (id) do update set public = excluded.public, file_size_limit = excluded.file_size_limit, allowed_mime_types = excluded.allowed_mime_types;

drop policy if exists keuangan_read on storage.objects;
create policy keuangan_read on storage.objects for select to authenticated
  using (bucket_id in ('app-assets', 'photos') and (select public.is_active_user()));
drop policy if exists keuangan_insert on storage.objects;
create policy keuangan_insert on storage.objects for insert to authenticated
  with check (bucket_id in ('app-assets', 'photos') and (select public.is_admin()));
drop policy if exists keuangan_update on storage.objects;
create policy keuangan_update on storage.objects for update to authenticated
  using (bucket_id = 'app-assets' and (select public.is_admin())) with check (bucket_id = 'app-assets' and (select public.is_admin()));
drop policy if exists keuangan_delete on storage.objects;
create policy keuangan_delete on storage.objects for delete to authenticated
  using (bucket_id in ('app-assets', 'photos') and (select public.is_admin()));

-- ---------------------------------------------------------------------------
-- PEMBARUAN LANGSUNG (Supabase Realtime): perubahan catatan dikirim ke perangkat lain, tetap mematuhi RLS di atas.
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
