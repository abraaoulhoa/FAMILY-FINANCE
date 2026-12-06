-- Private profile and family photos. Run after the existing Supabase migrations.

alter table public.families
  add column if not exists avatar_path text;

create table if not exists public.family_profiles (
  user_id uuid primary key references auth.users(id) on delete cascade,
  family_id uuid not null references public.families(id) on delete cascade,
  display_name text not null,
  avatar_path text,
  updated_at timestamptz not null default now()
);

insert into public.family_profiles (user_id, family_id, display_name)
select distinct on (members.user_id)
  members.user_id,
  members.family_id,
  coalesce(
    nullif(trim(users.raw_user_meta_data ->> 'full_name'), ''),
    nullif(trim(users.raw_user_meta_data ->> 'name'), ''),
    nullif(split_part(coalesce(users.email, ''), '@', 1), ''),
    'Membro'
  )
from public.family_members members
join auth.users users on users.id = members.user_id
order by members.user_id, members.created_at
on conflict (user_id) do nothing;

alter table public.family_profiles enable row level security;

drop policy if exists "Family members can view shared profiles" on public.family_profiles;
create policy "Family members can view shared profiles" on public.family_profiles
for select using (public.is_family_member(family_id));

drop policy if exists "Users can create their family profile" on public.family_profiles;
create policy "Users can create their family profile" on public.family_profiles
for insert with check (user_id = auth.uid() and public.is_family_member(family_id));

drop policy if exists "Users can update their family profile" on public.family_profiles;
create policy "Users can update their family profile" on public.family_profiles
for update using (user_id = auth.uid() and public.is_family_member(family_id))
with check (user_id = auth.uid() and public.is_family_member(family_id));

grant select, insert, update on public.family_profiles to authenticated;

insert into storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
values (
  'family-profile-images',
  'family-profile-images',
  false,
  5242880,
  array['image/jpeg', 'image/png', 'image/webp']
)
on conflict (id) do update
set public = false,
    file_size_limit = excluded.file_size_limit,
    allowed_mime_types = excluded.allowed_mime_types;

create schema if not exists family_private;
revoke all on schema family_private from public, anon;
grant usage on schema family_private to authenticated;

create or replace function family_private.can_view_family_profile_asset(asset_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
begin
  if asset_path !~* '^(users|families)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/avatar-[0-9a-f-]+\.(jpg|png|webp)$' then
    return false;
  end if;

  owner_id := split_part(asset_path, '/', 2)::uuid;

  if split_part(asset_path, '/', 1) = 'families' then
    return public.is_family_member(owner_id);
  end if;

  return exists (
    select 1
    from public.family_members viewer
    join public.family_members profile_owner on profile_owner.family_id = viewer.family_id
    where viewer.user_id = auth.uid()
      and profile_owner.user_id = owner_id
  );
end;
$$;

create or replace function family_private.can_manage_family_profile_asset(asset_path text)
returns boolean
language plpgsql
stable
security definer
set search_path = ''
as $$
declare
  owner_id uuid;
begin
  if asset_path !~* '^(users|families)/[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}/avatar-[0-9a-f-]+\.(jpg|png|webp)$' then
    return false;
  end if;

  owner_id := split_part(asset_path, '/', 2)::uuid;

  if split_part(asset_path, '/', 1) = 'families' then
    return public.is_family_member(owner_id);
  end if;

  return owner_id = auth.uid();
end;
$$;

revoke all on function family_private.can_view_family_profile_asset(text) from public, anon;
revoke all on function family_private.can_manage_family_profile_asset(text) from public, anon;
grant execute on function family_private.can_view_family_profile_asset(text) to authenticated;
grant execute on function family_private.can_manage_family_profile_asset(text) to authenticated;

drop policy if exists "Family members can view profile images" on storage.objects;
create policy "Family members can view profile images" on storage.objects
for select to authenticated
using (
  bucket_id = 'family-profile-images'
  and family_private.can_view_family_profile_asset(name)
);

drop policy if exists "Members can upload family profile images" on storage.objects;
create policy "Members can upload family profile images" on storage.objects
for insert to authenticated
with check (
  bucket_id = 'family-profile-images'
  and family_private.can_manage_family_profile_asset(name)
);

drop policy if exists "Members can delete family profile images" on storage.objects;
create policy "Members can delete family profile images" on storage.objects
for delete to authenticated
using (
  bucket_id = 'family-profile-images'
  and family_private.can_manage_family_profile_asset(name)
);
