-- Liste sayfalama: kullanıcı + eklenme sırası
create index if not exists translate_user_tracked_words_user_created_id_idx
  on public.translate_user_tracked_words (user_id, created_at desc, id desc);
