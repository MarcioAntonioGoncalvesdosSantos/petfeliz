-- ============================================================
-- PetFeliz — schema do Supabase
-- Como usar: Supabase > SQL Editor > New query > cole tudo > Run
-- Pode rodar mais de uma vez (idempotente o quanto possível).
-- ============================================================

create extension if not exists pgcrypto;

-- ---------- Tabelas ----------
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  email text not null,
  full_name text,
  birth_date date,
  address text,
  whatsapp text,
  role text not null default 'tutor' check (role in ('tutor', 'admin')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.pets (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid not null references public.profiles(id) on delete cascade,
  name text not null check (char_length(trim(name)) >= 1),
  species text not null check (species in ('Cachorro', 'Gato', 'Coelho', 'Ave', 'Outros')),
  breed text,
  age_months integer check (age_months is null or (age_months >= 0 and age_months <= 600)),
  -- Foto opcional: data URL comprimida no navegador (limite aplicado no app).
  -- Para fotos grandes/muitas, migre depois para o Supabase Storage.
  photo_url text check (photo_url is null or char_length(photo_url) <= 700000),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create table if not exists public.appointments (
  id uuid primary key default gen_random_uuid(),
  pet_id uuid not null references public.pets(id) on delete cascade,
  tutor_id uuid not null references public.profiles(id) on delete cascade,
  reason text not null check (reason in ('Consulta de Rotina', 'Vacinação', 'Check-up', 'Exames', 'Pronto Socorro')),
  appointment_date date not null,
  appointment_time time not null,
  notes text,
  status text not null default 'Pendente'
    check (status in ('Pendente', 'Confirmado', 'Concluído', 'Cancelado')),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

create index if not exists pets_owner_id_idx on public.pets(owner_id);
create index if not exists appointments_tutor_id_idx on public.appointments(tutor_id);
create index if not exists appointments_date_idx on public.appointments(appointment_date);

-- Impede dois agendamentos ativos no mesmo dia/horário (cancelado libera o horário).
create unique index if not exists appointments_unique_active_slot
  on public.appointments(appointment_date, appointment_time)
  where status <> 'Cancelado';

-- ---------- Funções auxiliares ----------
create or replace function public.is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $$
  select exists (
    select 1 from public.profiles
    where id = auth.uid() and role = 'admin'
  );
$$;

-- Cria o profile automaticamente no cadastro.
-- A conta petshop@magadosites.com vira admin automaticamente.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  insert into public.profiles (id, email, role)
  values (
    new.id,
    new.email,
    case when lower(new.email) = 'petshop@magadosites.com' then 'admin' else 'tutor' end
  )
  on conflict (id) do update
    set email = excluded.email,
        role = case when lower(excluded.email) = 'petshop@magadosites.com'
                    then 'admin' else public.profiles.role end,
        updated_at = now();
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- Se a conta admin já existia antes de rodar este schema, promove agora.
update public.profiles
set role = 'admin', updated_at = now()
where lower(email) = 'petshop@magadosites.com';

-- Impede um tutor de se promover a admin editando o próprio profile.
-- Admin pode alterar papéis; o SQL Editor/service_role (auth.uid() nulo) também pode.
create or replace function public.prevent_role_escalation()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if new.role is distinct from old.role
     and auth.uid() is not null
     and not public.is_admin() then
    raise exception 'Somente um administrador pode alterar o papel de um usuário.';
  end if;
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_prevent_role_escalation on public.profiles;
create trigger profiles_prevent_role_escalation
  before update on public.profiles
  for each row execute function public.prevent_role_escalation();

create or replace function public.touch_updated_at()
returns trigger
language plpgsql
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists pets_touch_updated_at on public.pets;
create trigger pets_touch_updated_at
  before update on public.pets
  for each row execute function public.touch_updated_at();

drop trigger if exists appointments_touch_updated_at on public.appointments;
create trigger appointments_touch_updated_at
  before update on public.appointments
  for each row execute function public.touch_updated_at();

-- Horários ocupados de uma data, sem expor dados de outros tutores.
create or replace function public.occupied_times(p_date date)
returns table (appointment_time time)
language sql
stable
security definer
set search_path = public
as $$
  select a.appointment_time
  from public.appointments a
  where a.appointment_date = p_date
    and a.status <> 'Cancelado'
  order by a.appointment_time;
$$;

revoke all on function public.occupied_times(date) from public;
grant execute on function public.occupied_times(date) to authenticated;

-- ---------- Row Level Security ----------
alter table public.profiles enable row level security;
alter table public.pets enable row level security;
alter table public.appointments enable row level security;

-- profiles: tutor vê/edita o próprio; admin vê/edita todos.
drop policy if exists "profiles_select_own_or_admin" on public.profiles;
create policy "profiles_select_own_or_admin" on public.profiles
  for select to authenticated
  using (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_insert_own" on public.profiles;
create policy "profiles_insert_own" on public.profiles
  for insert to authenticated
  with check (
    id = auth.uid()
    and lower(email) = lower(coalesce(auth.jwt() ->> 'email', ''))
    and (role = 'tutor' or lower(email) = 'petshop@magadosites.com')
  );

drop policy if exists "profiles_update_own_or_admin" on public.profiles;
create policy "profiles_update_own_or_admin" on public.profiles
  for update to authenticated
  using (id = auth.uid() or public.is_admin())
  with check (id = auth.uid() or public.is_admin());

drop policy if exists "profiles_delete_admin" on public.profiles;
create policy "profiles_delete_admin" on public.profiles
  for delete to authenticated
  using (public.is_admin());

-- pets: tutor só acessa os próprios; admin acessa todos.
drop policy if exists "pets_select_own_or_admin" on public.pets;
create policy "pets_select_own_or_admin" on public.pets
  for select to authenticated
  using (owner_id = auth.uid() or public.is_admin());

drop policy if exists "pets_insert_own_or_admin" on public.pets;
create policy "pets_insert_own_or_admin" on public.pets
  for insert to authenticated
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "pets_update_own_or_admin" on public.pets;
create policy "pets_update_own_or_admin" on public.pets
  for update to authenticated
  using (owner_id = auth.uid() or public.is_admin())
  with check (owner_id = auth.uid() or public.is_admin());

drop policy if exists "pets_delete_own_or_admin" on public.pets;
create policy "pets_delete_own_or_admin" on public.pets
  for delete to authenticated
  using (owner_id = auth.uid() or public.is_admin());

-- appointments: tutor só acessa os próprios (e só agenda para pet dele); admin acessa todos.
drop policy if exists "appointments_select_own_or_admin" on public.appointments;
create policy "appointments_select_own_or_admin" on public.appointments
  for select to authenticated
  using (tutor_id = auth.uid() or public.is_admin());

drop policy if exists "appointments_insert_own_pet_or_admin" on public.appointments;
create policy "appointments_insert_own_pet_or_admin" on public.appointments
  for insert to authenticated
  with check (
    public.is_admin()
    or (
      tutor_id = auth.uid()
      and exists (select 1 from public.pets p where p.id = pet_id and p.owner_id = auth.uid())
    )
  );

drop policy if exists "appointments_update_own_or_admin" on public.appointments;
create policy "appointments_update_own_or_admin" on public.appointments
  for update to authenticated
  using (tutor_id = auth.uid() or public.is_admin())
  with check (tutor_id = auth.uid() or public.is_admin());

drop policy if exists "appointments_delete_own_or_admin" on public.appointments;
create policy "appointments_delete_own_or_admin" on public.appointments
  for delete to authenticated
  using (tutor_id = auth.uid() or public.is_admin());
