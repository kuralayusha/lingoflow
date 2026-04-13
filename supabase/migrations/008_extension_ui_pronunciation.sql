-- Side panel: kelime telaffuz bölümü başlığı
update public.extension_ui
set
  strings = strings || jsonb_build_object(
    'sectionPronunciation', 'Telaffuz'
  ),
  updated_at = now()
where locale = 'tr';
