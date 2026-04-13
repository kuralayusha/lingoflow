/**
 * dashboard.activity.subtitle — tüm locale dosyalarında
 * "Son 7 günde kitaplığa eklenen kelimeler" anlamına güncellenir.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const localesDir = path.join(__dirname, "../src/lib/i18n/locales");

/** locale kodu → çeviri */
const SUBTITLE_BY_LOCALE = {
  af: "Woorde by jou biblioteek gevoeg in die afgelope 7 dae",
  am: "በባለፉት 7 ቀናት ውስጥ ወደ ቤተ መጽሐፍትዎ የተጨመሩ ቃላት",
  ar: "الكلمات المضافة إلى مكتبتك في آخر 7 أيام",
  az: "Son 7 gündə kitablığınıza əlavə edilən sözlər",
  be: "Слова, даданыя ў вашу бібліятэку за апошнія 7 дзён",
  bg: "Думи, добавени към вашата библиотека през последните 7 дни",
  bn: "গত ৭ দিনে আপনার লাইব্রেরিতে যোগ করা শব্দ",
  bs: "Riječi dodane u vašu biblioteku u posljednjih 7 dana",
  ca: "Paraules afegides a la biblioteca en els últims 7 dies",
  cs: "Slova přidaná do knihovny za posledních 7 dní",
  da: "Ord tilføjet til dit bibliotek i de sidste 7 dage",
  de: "In den letzten 7 Tagen zur Bibliothek hinzugefügte Wörter",
  el: "Λέξεις που προστέθηκαν στη βιβλιοθήκη σας τις τελευταίες 7 ημέρες",
  en: "Words added to your library in the last 7 days",
  es: "Palabras añadidas a tu biblioteca en los últimos 7 días",
  et: "Viimase 7 päeva jooksul teie raamatukoguga lisatud sõnad",
  eu: "Azken 7 egunetan zure liburutegira gehitutako hitzak",
  fa: "واژه‌های افزوده‌شده به کتابخانه شما در ۷ روز گذشته",
  fi: "Viimeisen 7 päivän aikana kirjastoosi lisätyt sanat",
  fil: "Mga salitang idinagdag sa iyong library sa nakalipas na 7 araw",
  fr: "Mots ajoutés à votre bibliothèque sur les 7 derniers jours",
  ga: "Focail curtha le do leabharlann sna 7 lá anuas",
  gl: "Palabras engadidas á túa biblioteca nos últimos 7 días",
  he: "מילים שנוספו לספרייה שלך ב-7 הימים האחרונים",
  hi: "पिछले 7 दिनों में आपकी लाइब्रेरी में जोड़े गए शब्द",
  hr: "Riječi dodane u vašu biblioteku u posljednjih 7 dana",
  ht: "Mo ki te ajoute nan bibliyotè ou nan 7 dènye jou yo",
  hu: "Az elmúlt 7 napban a könyvtáradhoz adott szavak",
  hy: "Բառեր, որոնք ավելացվել են ձեր գրադարանը վերջին 7 օրվա ընթացքում",
  id: "Kata yang ditambahkan ke perpustakaanmu dalam 7 hari terakhir",
  is: "Orð bætt við safnið þitt síðustu 7 daga",
  it: "Parole aggiunte alla tua libreria negli ultimi 7 giorni",
  ja: "過去7日間にライブラリに追加された単語",
  ka: "სიტყვები, რომლებიც ბოლო 7 დღეში დაემატა თქვენს ბიბლიოთეკას",
  kk: "Соңғы 7 күнде кітапханаңызға қосылған сөздер",
  km: "ពាក្យដែលបានបន្ថែមទៅបណ្ណាល័យរបស់អ្នកក្នុងរយៈពេល 7 ថ្ងៃចុងក្រោយ",
  ko: "지난 7일간 라이브러리에 추가된 단어",
  ky: "Акыркы 7 күндө китепканаңызга кошулган сөздөр",
  lb: "Wierder déi an déi lescht 7 Deeg zu der Bibliothék derbäi kommen sinn",
  lo: "ຄຳສັບທີ່ເພີ່ມເຂົ້າໃຫ້ຫ້ອງສະໝຸດຂອງທ່ານໃນ 7 ມື້ທີ່ຜ່ານມາ",
  lt: "Žodžiai, pridėti į jūsų biblioteką per pastarąsias 7 dienas",
  lv: "Vārdi, kas pievienoti jūsu bibliotēkai pēdējo 7 dienu laikā",
  mg: "Teny nampiana amin'ny tranomboky ny 7 andro farany",
  mk: "Зборови додадени во вашата библиотека во последните 7 дена",
  mn: "Сүүлийн 7 хоногт номын санд нэмэгдсэн үгс",
  ms: "Perkataan ditambah ke perpustakaan anda dalam 7 hari lepas",
  mt: "Kliem miżjud mal-librerija tiegħek fl-aħħar 7 ijiem",
  my: "ပြီးခဲ့သော 7 ရက်အတွင်း သင့်စာကြည့်တိုက်သို့ ထည့်သွင်းထားသော စာလုံးများ",
  ne: "पछिल्लो 7 दिनमा तपाईंको लाइब्रेरीमा थपिएका शब्दहरू",
  nl: "Woorden toegevoegd aan je bibliotheek in de afgelopen 7 dagen",
  no: "Ord lagt til biblioteket ditt de siste 7 dagene",
  pl: "Słowa dodane do biblioteki w ciągu ostatnich 7 dni",
  ps: "په تیرو ۷ ورځو کې ستاسو کتابتون ته اضافه شوي ټکي",
  pt: "Palavras adicionadas à sua biblioteca nos últimos 7 dias",
  ro: "Cuvinte adăugate la biblioteca ta în ultimele 7 zile",
  ru: "Слова, добавленные в библиотеку за последние 7 дней",
  si: "පසුගිය දින 7 තුළ ඔබේ පුස්තකාලයට එකතු කළ වචන",
  sk: "Slová pridané do knižnice za posledných 7 dní",
  sl: "Besede dodane v knjižnico v zadnjih 7 dneh",
  so: "Ereyada lagu daray maktabaddaada 7ka maalmood ee la soo dhaafay",
  sq: "Fjalë të shtuara në bibliotekën tuaj në 7 ditët e fundit",
  sr: "Reči dodate u tvoju biblioteku u poslednjih 7 dana",
  sv: "Ord tillagda i ditt bibliotek de senaste 7 dagarna",
  sw: "Maneno yaliyoongezwa kwenye maktaba yako katika siku 7 zilizopita",
  ta: "கடந்த 7 நாட்களில் உங்கள் நூலகத்தில் சேர்க்கப்பட்ட சொற்கள்",
  te: "గత 7 రోజులలో మీ లైబ్రరీకి జోడించిన పదాలు",
  th: "คำที่เพิ่มในคลังของคุณในช่วง 7 วันที่ผ่านมา",
  tr: "Son 7 günde kitaplığa eklenen kelimeler",
  uk: "Слова, додані до вашої бібліотеки за останні 7 днів",
  ur: "گزشتہ 7 دنوں میں آپ کی لائبریری میں شامل کیے گئے الفاظ",
  uz: "So'nggi 7 kunda kutubxonangizga qo'shilgan so'zlar",
  vi: "Từ đã thêm vào thư viện của bạn trong 7 ngày qua",
  xh: "Amagama afakwe kwincwadi zakho kwiintsuku ezi-7 ezidlulileyo",
  zu: "Amagama engezwe kwi-library yakho ezinsukwini eziyi-7 ezedlule",
  zh: "过去 7 天内添加到资料库的单词",
};

function main() {
  const files = fs.readdirSync(localesDir).filter((f) => f.endsWith(".json"));
  let ok = 0;
  let missing = [];

  for (const file of files) {
    const code = file.replace(/\.json$/, "");
    const subtitle = SUBTITLE_BY_LOCALE[code];
    if (!subtitle) {
      missing.push(code);
      continue;
    }
    const fp = path.join(localesDir, file);
    const j = JSON.parse(fs.readFileSync(fp, "utf8"));
    if (!j.dashboard?.activity) {
      console.warn("Atlanıyor (dashboard.activity yok):", code);
      continue;
    }
    j.dashboard.activity.subtitle = subtitle;
    fs.writeFileSync(fp, JSON.stringify(j, null, 2) + "\n", "utf8");
    ok += 1;
  }

  if (missing.length) {
    console.error("Eksik çeviri anahtarı:", missing.join(", "));
    process.exit(1);
  }
  console.log("Güncellendi:", ok, "locale");
}

main();
