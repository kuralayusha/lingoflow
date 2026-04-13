-- Kullanıcı başına özet istatistikler (rank_point, takip sayısı, mastery toplamı).
-- translate_profiles.rank_point buraya taşınır; translate_user_tracked_words trigger ile güncellenir.

create table if not exists public.translate_profile_stats (
  user_id uuid primary key references auth.users (id) on delete cascade,
  tracked_words_count integer not null default 0
    check (tracked_words_count >= 0),
  mastery_sum numeric(14, 2) not null default 0
    check (mastery_sum >= 0),
  rank_point integer not null default 0
    check (rank_point >= 0),
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);

-- Mevcut profiller + takip agregasyonu
insert into public.translate_profile_stats (user_id, tracked_words_count, mastery_sum, rank_point)
select
  p.id,
  coalesce(a.cnt, 0)::integer,
  coalesce(a.sm, 0)::numeric(14, 2),
  p.rank_point
from public.translate_profiles p
left join (
  select
    user_id,
    count(*)::integer as cnt,
    sum(mastery_score)::numeric(14, 2) as sm
  from public.translate_user_tracked_words
  group by user_id
) a on a.user_id = p.id
on conflict (user_id) do update set
  tracked_words_count = excluded.tracked_words_count,
  mastery_sum = excluded.mastery_sum,
  rank_point = excluded.rank_point,
  updated_at = now();

-- Profili olmayan ama takibi olan kullanıcılar (edge case)
insert into public.translate_profile_stats (user_id, tracked_words_count, mastery_sum, rank_point)
select
  tw.user_id,
  count(*)::integer,
  sum(tw.mastery_score)::numeric(14, 2),
  0
from public.translate_user_tracked_words tw
where not exists (
  select 1 from public.translate_profile_stats s where s.user_id = tw.user_id
)
group by tw.user_id
on conflict (user_id) do nothing;

alter table public.translate_profile_stats enable row level security;

create policy "translate_profile_stats_select_own"
  on public.translate_profile_stats
  for select
  to authenticated
  using (auth.uid() = user_id);

grant select on table public.translate_profile_stats to authenticated;

-- Profil satırı sonradan oluşturulduğunda boş stats satırı (RLS bypass; auth.uid() kontrolü)
create or replace function public.ensure_translate_profile_stats(p_user_id uuid)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  if auth.uid() is null or auth.uid() is distinct from p_user_id then
    raise exception 'forbidden' using errcode = '42501';
  end if;
  insert into public.translate_profile_stats (user_id)
  values (p_user_id)
  on conflict (user_id) do nothing;
end;
$$;

grant execute on function public.ensure_translate_profile_stats(uuid) to authenticated;

drop trigger if exists translate_profile_stats_updated_at on public.translate_profile_stats;
create trigger translate_profile_stats_updated_at
  before update on public.translate_profile_stats
  for each row
  execute function public.translate_profiles_set_updated_at();

-- translate_user_tracked_words değişince özet satırını güncelle (backfill sonrası)
create or replace function public.translate_profile_stats_sync_from_tracked_words()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
begin
  if tg_op = 'INSERT' then
    insert into public.translate_profile_stats (user_id, tracked_words_count, mastery_sum)
    values (new.user_id, 1, new.mastery_score)
    on conflict (user_id) do update set
      tracked_words_count = public.translate_profile_stats.tracked_words_count + 1,
      mastery_sum = public.translate_profile_stats.mastery_sum + excluded.mastery_sum,
      updated_at = now();
    return new;
  elsif tg_op = 'UPDATE' then
    if old.mastery_score is distinct from new.mastery_score then
      update public.translate_profile_stats
      set
        mastery_sum = mastery_sum - old.mastery_score + new.mastery_score,
        updated_at = now()
      where user_id = new.user_id;
    end if;
    return new;
  elsif tg_op = 'DELETE' then
    update public.translate_profile_stats
    set
      tracked_words_count = greatest(0, tracked_words_count - 1),
      mastery_sum = greatest(0, mastery_sum - old.mastery_score),
      updated_at = now()
    where user_id = old.user_id;

    update public.translate_profile_stats
    set mastery_sum = 0
    where user_id = old.user_id and tracked_words_count = 0;

    return old;
  end if;
  return null;
end;
$$;

drop trigger if exists translate_profile_stats_on_tracked_words on public.translate_user_tracked_words;
create trigger translate_profile_stats_on_tracked_words
  after insert or update or delete on public.translate_user_tracked_words
  for each row
  execute function public.translate_profile_stats_sync_from_tracked_words();

-- Yeni kullanıcıda boş stats satırı
create or replace function public.translate_handle_new_user()
returns trigger
language plpgsql
security definer
set search_path = public
as $$
declare
  meta_name text;
  local_part text;
begin
  meta_name := nullif(trim(new.raw_user_meta_data->>'name'), '');
  local_part := nullif(trim(split_part(coalesce(new.email, ''), '@', 1)), '');
  insert into public.translate_profiles (id, email, name)
  values (
    new.id,
    coalesce(new.email, ''),
    coalesce(meta_name, local_part, '')
  );

  insert into public.translate_profile_stats (user_id)
  values (new.id)
  on conflict (user_id) do nothing;

  return new;
end;
$$;

alter table public.translate_profiles
  drop column if exists rank_point;
