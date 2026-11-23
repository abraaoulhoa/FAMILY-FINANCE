-- Functional modules for cards, recurring bills, savings goals, and settings.
-- Run this once after supabase-schema.sql in the Supabase SQL Editor.

create table if not exists public.payment_cards (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  name text not null,
  brand text not null default 'Outro',
  last_four text check (last_four is null or last_four ~ '^[0-9]{4}$'),
  credit_limit numeric(12,2) not null default 0 check (credit_limit >= 0),
  closing_day smallint not null check (closing_day between 1 and 31),
  due_day smallint not null check (due_day between 1 and 31),
  created_at timestamptz not null default now()
);

create table if not exists public.recurring_bills (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  description text not null,
  category text not null default 'Contas da casa',
  amount numeric(12,2) not null check (amount > 0),
  due_day smallint not null check (due_day between 1 and 31),
  payment_method text not null default 'Pix',
  is_active boolean not null default true,
  last_paid_date date,
  created_at timestamptz not null default now()
);

create table if not exists public.savings_goals (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  title text not null,
  target_amount numeric(12,2) not null check (target_amount > 0),
  current_amount numeric(12,2) not null default 0 check (current_amount >= 0),
  target_date date,
  created_at timestamptz not null default now()
);

alter table public.transactions
  add column if not exists card_id uuid references public.payment_cards(id) on delete set null;

create index if not exists payment_cards_family_idx on public.payment_cards(family_id);
create index if not exists recurring_bills_family_idx on public.recurring_bills(family_id);
create index if not exists savings_goals_family_idx on public.savings_goals(family_id);
create index if not exists transactions_card_idx on public.transactions(card_id);

alter table public.payment_cards enable row level security;
alter table public.recurring_bills enable row level security;
alter table public.savings_goals enable row level security;

drop policy if exists "Members can view family cards" on public.payment_cards;
create policy "Members can view family cards" on public.payment_cards
for select using (public.is_family_member(family_id));

drop policy if exists "Members can add family cards" on public.payment_cards;
create policy "Members can add family cards" on public.payment_cards
for insert with check (public.is_family_member(family_id));

drop policy if exists "Members can update family cards" on public.payment_cards;
create policy "Members can update family cards" on public.payment_cards
for update using (public.is_family_member(family_id))
with check (public.is_family_member(family_id));

drop policy if exists "Members can delete family cards" on public.payment_cards;
create policy "Members can delete family cards" on public.payment_cards
for delete using (public.is_family_member(family_id));

drop policy if exists "Members can view family recurring bills" on public.recurring_bills;
create policy "Members can view family recurring bills" on public.recurring_bills
for select using (public.is_family_member(family_id));

drop policy if exists "Members can add family recurring bills" on public.recurring_bills;
create policy "Members can add family recurring bills" on public.recurring_bills
for insert with check (public.is_family_member(family_id));

drop policy if exists "Members can update family recurring bills" on public.recurring_bills;
create policy "Members can update family recurring bills" on public.recurring_bills
for update using (public.is_family_member(family_id))
with check (public.is_family_member(family_id));

drop policy if exists "Members can delete family recurring bills" on public.recurring_bills;
create policy "Members can delete family recurring bills" on public.recurring_bills
for delete using (public.is_family_member(family_id));

drop policy if exists "Members can view family savings goals" on public.savings_goals;
create policy "Members can view family savings goals" on public.savings_goals
for select using (public.is_family_member(family_id));

drop policy if exists "Members can add family savings goals" on public.savings_goals;
create policy "Members can add family savings goals" on public.savings_goals
for insert with check (public.is_family_member(family_id));

drop policy if exists "Members can update family savings goals" on public.savings_goals;
create policy "Members can update family savings goals" on public.savings_goals
for update using (public.is_family_member(family_id))
with check (public.is_family_member(family_id));

drop policy if exists "Members can delete family savings goals" on public.savings_goals;
create policy "Members can delete family savings goals" on public.savings_goals
for delete using (public.is_family_member(family_id));

drop policy if exists "Members can update family settings" on public.families;
create policy "Members can update family settings" on public.families
for update using (public.is_family_member(id))
with check (public.is_family_member(id));

drop policy if exists "Members can add family transactions" on public.transactions;
create policy "Members can add family transactions" on public.transactions
for insert with check (
  public.is_family_member(family_id)
  and created_by = auth.uid()
  and (
    card_id is null
    or exists (
      select 1
      from public.payment_cards c
      where c.id = transactions.card_id
        and c.family_id = transactions.family_id
    )
  )
);

drop policy if exists "Members can update family transactions" on public.transactions;
create policy "Members can update family transactions" on public.transactions
for update using (public.is_family_member(family_id))
with check (
  public.is_family_member(family_id)
  and (
    card_id is null
    or exists (
      select 1
      from public.payment_cards c
      where c.id = transactions.card_id
        and c.family_id = transactions.family_id
    )
  )
);

create or replace function public.pay_recurring_bill(
  target_bill uuid,
  paid_on date default current_date
)
returns uuid
language plpgsql
security definer
set search_path = ''
as $$
declare
  bill public.recurring_bills%rowtype;
  transaction_id uuid;
begin
  select * into bill
  from public.recurring_bills
  where id = target_bill
  for update;

  if not found or not public.is_family_member(bill.family_id) then
    raise exception using errcode = '42501', message = 'Recurring bill not found for this family';
  end if;

  if not bill.is_active then
    raise exception using errcode = '23514', message = 'Recurring bill is inactive';
  end if;

  if bill.last_paid_date >= date_trunc('month', paid_on)::date
     and bill.last_paid_date < (date_trunc('month', paid_on) + interval '1 month')::date then
    raise exception using errcode = '23505', message = 'Recurring bill already paid this month';
  end if;

  insert into public.transactions (
    family_id, created_by, description, category, type, amount,
    transaction_date, payment_method
  ) values (
    bill.family_id, auth.uid(), bill.description, bill.category, 'expense',
    bill.amount, paid_on, bill.payment_method
  )
  returning id into transaction_id;

  update public.recurring_bills
  set last_paid_date = paid_on
  where id = bill.id;

  return transaction_id;
end;
$$;

grant update on public.families to authenticated;
grant select, insert, update, delete on public.payment_cards, public.recurring_bills, public.savings_goals to authenticated;
grant execute on function public.pay_recurring_bill(uuid, date) to authenticated;
revoke all on function public.pay_recurring_bill(uuid, date) from public, anon;

-- Onboarding and shareable family invitations.
create table if not exists public.family_invites (
  code text primary key,
  family_id uuid not null references public.families(id) on delete cascade,
  created_by uuid not null references auth.users(id) on delete cascade,
  created_at timestamptz not null default now()
);
alter table public.family_invites enable row level security;
revoke all on public.family_invites from anon, authenticated;

create or replace function public.create_family_for_current_user(family_name text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare new_family uuid;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'Authentication required'; end if;
  if exists (select 1 from public.family_members where user_id = auth.uid()) then
    raise exception using errcode = '23505', message = 'User already belongs to a family';
  end if;
  insert into public.families(name) values (coalesce(nullif(trim(family_name), ''), 'Minha família')) returning id into new_family;
  insert into public.family_members(family_id, user_id, role) values (new_family, auth.uid(), 'owner');
  return new_family;
end;
$$;

create or replace function public.create_family_invite(target_family uuid)
returns text language plpgsql security definer set search_path = '' as $$
declare new_code text;
begin
  if not public.is_family_member(target_family) then
    raise exception using errcode = '42501', message = 'Family membership required';
  end if;
  new_code := upper(substr(replace(gen_random_uuid()::text, '-', ''), 1, 10));
  insert into public.family_invites(code, family_id, created_by) values (new_code, target_family, auth.uid());
  return new_code;
end;
$$;

create or replace function public.join_family_with_code(invite_code text)
returns uuid language plpgsql security definer set search_path = '' as $$
declare target_family uuid;
begin
  if auth.uid() is null then raise exception using errcode = '42501', message = 'Authentication required'; end if;
  if exists (select 1 from public.family_members where user_id = auth.uid()) then
    raise exception using errcode = '23505', message = 'User already belongs to a family';
  end if;
  select family_id into target_family from public.family_invites where code = upper(trim(invite_code));
  if target_family is null then raise exception using errcode = '22023', message = 'Invalid invitation code'; end if;
  insert into public.family_members(family_id, user_id, role) values (target_family, auth.uid(), 'member');
  return target_family;
end;
$$;

revoke all on function public.create_family_for_current_user(text) from public, anon;
revoke all on function public.create_family_invite(uuid) from public, anon;
revoke all on function public.join_family_with_code(text) from public, anon;
grant execute on function public.create_family_for_current_user(text) to authenticated;
grant execute on function public.create_family_invite(uuid) to authenticated;
grant execute on function public.join_family_with_code(text) to authenticated;
