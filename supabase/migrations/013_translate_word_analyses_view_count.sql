-- Kelime analizi önbelleği: görüntülenme sayacı (aynı term + kaynak + hedef için tüm version satırları aynı sayıyı taşır)

alter table public.translate_word_analyses
  add column if not exists view_count bigint not null default 0;

alter table public.translate_word_analyses
  drop constraint if exists translate_word_analyses_view_count_nonnegative;

alter table public.translate_word_analyses
  add constraint translate_word_analyses_view_count_nonnegative
  check (view_count >= 0);

-- Atomik artırım: eşleşen tüm sürümlerde aynı anda +1
create or replace function public.increment_translate_word_analyses_view_count(
  p_term text,
  p_source_lang text,
  p_target_lang text
)
returns void
language plpgsql
security definer
set search_path = public
as $$
begin
  update public.translate_word_analyses
  set
    view_count = view_count + 1,
    updated_at = now()
  where term = p_term
    and source_lang = p_source_lang
    and target_lang = p_target_lang;
end;
$$;

revoke all on function public.increment_translate_word_analyses_view_count(text, text, text) from public;
grant execute on function public.increment_translate_word_analyses_view_count(text, text, text) to service_role;
