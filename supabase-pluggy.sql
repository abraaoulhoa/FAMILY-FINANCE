-- Pluggy Open Finance integration. Run after supabase-schema.sql and supabase-features.sql.

create table if not exists public.financial_connections (
  id uuid primary key default gen_random_uuid(),
  family_id uuid not null references public.families(id) on delete cascade,
  item_id text not null unique,
  institution_name text not null default 'Instituição financeira',
  status text not null default 'CONNECTED',
  connected_by uuid not null references auth.users(id),
  last_synced_at timestamptz,
  created_at timestamptz not null default now()
);

alter table public.payment_cards
  add column if not exists pluggy_account_id text,
  add column if not exists pluggy_item_id text;

create unique index if not exists payment_cards_family_pluggy_account_idx
  on public.payment_cards(family_id, pluggy_account_id);

alter table public.transactions
  add column if not exists source_provider text,
  add column if not exists external_id text,
  add column if not exists source_item_id text,
  add column if not exists source_account_id text,
  add column if not exists is_pending boolean not null default false,
  add column if not exists is_transfer boolean not null default false;

create unique index if not exists transactions_family_source_external_idx
  on public.transactions(family_id, source_provider, external_id);
create index if not exists transactions_family_source_account_idx
  on public.transactions(family_id, source_account_id);

alter table public.financial_connections enable row level security;

drop policy if exists "Members can view family financial connections" on public.financial_connections;
create policy "Members can view family financial connections" on public.financial_connections
for select using (public.is_family_member(family_id));

drop policy if exists "Members can add family financial connections" on public.financial_connections;
drop policy if exists "Members can update family financial connections" on public.financial_connections;
drop policy if exists "Members can delete family financial connections" on public.financial_connections;

revoke all on public.financial_connections from public, anon, authenticated;
grant select on public.financial_connections to authenticated;
grant all on public.financial_connections to service_role;

revoke insert, update on public.transactions from public, anon, authenticated;
grant insert (family_id, created_by, card_id, description, category, type, amount, transaction_date, payment_method)
  on public.transactions to authenticated;
grant update (family_id, created_by, card_id, description, category, type, amount, transaction_date, payment_method)
  on public.transactions to authenticated;

revoke insert, update on public.payment_cards from public, anon, authenticated;
grant insert (family_id, name, brand, last_four, credit_limit, closing_day, due_day)
  on public.payment_cards to authenticated;
grant update (family_id, name, brand, last_four, credit_limit, closing_day, due_day)
  on public.payment_cards to authenticated;

grant select, insert, update, delete on public.transactions, public.payment_cards to service_role;
