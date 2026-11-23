-- Family Finance: esquema inicial Supabase
-- Execute no SQL Editor do seu projeto Supabase.

create extension if not exists pgcrypto;

create or replace function public.enforce_family_email_allowlist()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  if lower(coalesce(new.email, '')) not in (
    'abraaoulhoa@gmail.com',
    'brenaalvesdemesquita@gmail.com'
  ) then
    raise exception using
      errcode = '42501',
      message = 'This email is not allowed to use Family Finance';
  end if;
  return new;
end;
$$;

revoke all on function public.enforce_family_email_allowlist() from public, anon, authenticated;

drop trigger if exists family_email_allowlist on auth.users;
create trigger family_email_allowlist
before insert or update of email on auth.users
for each row execute function public.enforce_family_email_allowlist();

create table if not exists public.families (
  id uuid primary key default gen_random_uuid(),
  name text not null default 'Minha família',
  created_at timestamptz not null default now()
);

create table if not exists public.family_members (
  family_id uuid references public.families(id) on delete cascade,
  user_id uuid references auth.users(id) on delete cascade,
  role text not null default 'member' check (role in ('owner','member')),
  created_at timestamptz not null default now(),
  primary key (family_id, user_id)
);

create table if not exists public.transactions (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  created_by uuid references auth.users(id),
  description text not null,
  category text not null default 'Outros',
  type text not null check (type in ('income','expense')),
  amount numeric(12,2) not null check (amount > 0),
  transaction_date date not null default current_date,
  payment_method text not null default 'Pix',
  created_at timestamptz not null default now()
);

create index if not exists transactions_family_date_idx
  on public.transactions(family_id, transaction_date desc);

alter table public.families enable row level security;
alter table public.family_members enable row level security;
alter table public.transactions enable row level security;

create or replace function public.is_family_member(target_family uuid)
returns boolean language sql stable security definer set search_path = public
as $$
  select exists (
    select 1 from public.family_members
    where family_id = target_family and user_id = auth.uid()
  );
$$;

create policy "Members can view their families" on public.families
for select using (public.is_family_member(id));

create policy "Members can view family membership" on public.family_members
for select using (user_id = auth.uid() or public.is_family_member(family_id));

create policy "Members can view family transactions" on public.transactions
for select using (public.is_family_member(family_id));

create policy "Members can add family transactions" on public.transactions
for insert with check (public.is_family_member(family_id) and created_by = auth.uid());

create policy "Members can update family transactions" on public.transactions
for update using (public.is_family_member(family_id))
with check (public.is_family_member(family_id));

create policy "Members can delete family transactions" on public.transactions
for delete using (public.is_family_member(family_id));

grant usage on schema public to authenticated;
grant select on public.families, public.family_members, public.transactions to authenticated;
grant insert, update, delete on public.transactions to authenticated;
revoke all on function public.is_family_member(uuid) from public, anon;
grant execute on function public.is_family_member(uuid) to authenticated;

-- Crie a família e associe o primeiro usuário manualmente após cadastrar
-- os dois usuários em Authentication > Users:
-- insert into public.families (name) values ('Minha família') returning id;
-- insert into public.family_members (family_id, user_id, role)
-- values ('UUID_DA_FAMILIA', 'UUID_DO_USUARIO_1', 'owner'),
--        ('UUID_DA_FAMILIA', 'UUID_DO_USUARIO_2', 'member');
