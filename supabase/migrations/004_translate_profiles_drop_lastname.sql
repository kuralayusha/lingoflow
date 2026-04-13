-- Soyad alanı kaldırıldı; tetikleyici yalnızca id, email, name yazar.
alter table public.translate_profiles
  drop column if exists lastname;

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
  return new;
end;
$$;
