-- YouTube dual-subtitle full-job cache (video + track + line config + cue hash).
-- Segment-level translate_page_segments remains for gloss / partial sentence reuse.

create table if not exists public.translate_youtube_cue_sets (
  id uuid primary key default gen_random_uuid(),
  video_id text not null
    check (char_length(video_id) between 6 and 32),
  source_track_key text not null
    check (char_length(source_track_key) between 1 and 120),
  source_track_lang text not null
    check (char_length(source_track_lang) between 2 and 16),
  main_mode text not null
    check (main_mode in ('original', 'lang')),
  main_lang text not null
    check (char_length(main_lang) between 2 and 16),
  secondary_mode text not null
    check (secondary_mode in ('off', 'original', 'lang')),
  secondary_lang text not null default ''
    check (char_length(secondary_lang) <= 16),
  source_cues_hash text not null
    check (char_length(source_cues_hash) = 64),
  payload jsonb not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint translate_youtube_cue_sets_unique_key
    unique (
      video_id,
      source_track_key,
      main_mode,
      main_lang,
      secondary_mode,
      secondary_lang,
      source_cues_hash
    )
);

create index if not exists translate_youtube_cue_sets_video_idx
  on public.translate_youtube_cue_sets (video_id);

alter table public.translate_youtube_cue_sets enable row level security;

drop policy if exists "translate_youtube_cue_sets_select_authenticated"
  on public.translate_youtube_cue_sets;
create policy "translate_youtube_cue_sets_select_authenticated"
  on public.translate_youtube_cue_sets
  for select
  to authenticated
  using (true);

grant select on table public.translate_youtube_cue_sets to authenticated;
grant all on table public.translate_youtube_cue_sets to service_role;

drop trigger if exists translate_youtube_cue_sets_updated_at
  on public.translate_youtube_cue_sets;
create trigger translate_youtube_cue_sets_updated_at
  before update on public.translate_youtube_cue_sets
  for each row
  execute function public.translate_profiles_set_updated_at();

comment on table public.translate_youtube_cue_sets is
  'YouTube learning-subtitle full cue-set cache keyed by video, track, main/secondary line config, and source cues hash.';
comment on column public.translate_youtube_cue_sets.source_cues_hash is
  'SHA-256 of normalized source cue timestamps+text; invalidate when track content changes.';
comment on column public.translate_youtube_cue_sets.payload is
  'JSON: { cues: [{ startMs, endMs, main, secondary }] }.';
