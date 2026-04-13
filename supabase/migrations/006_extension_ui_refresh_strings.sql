-- Side panel: önbellekten gelince "Yeniden analiz" düğmesi metinleri
update public.extension_ui
set
  strings = strings || jsonb_build_object(
    'refreshAnalyze', 'Yeniden analiz et',
    'refreshAnalyzeTitle', 'Yeni bir AI analizi çalıştırır (premium sürüm olarak kaydedilir)'
  ),
  updated_at = now()
where locale = 'tr';
