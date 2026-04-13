/**
 * page-i18n-data.json üretir — sync-page-i18n.mjs ile kullanılır.
 * Her dil kodu için libraryPage / trainingPage / communityPage çevirileri.
 */
import fs from "fs";
import path from "path";
import { fileURLToPath } from "url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));

/** @type {Record<string, { libraryPage: { subtitle: string }; trainingPage: { title: string; subtitle: string }; communityPage: { title: string; subtitle: string } }>} */
const T = {
  en: {
    libraryPage: { subtitle: "{count} words — your practice list." },
    trainingPage: {
      title: "Flow session",
      subtitle: "Pick a source and practice with flashcards.",
    },
    communityPage: {
      title: "Community",
      subtitle: "Trending words, leaderboards, and curated packs.",
    },
  },
  tr: {
    libraryPage: { subtitle: "{count} kelime — çalışma listen." },
    trainingPage: {
      title: "Akış oturumu",
      subtitle: "Kaynağı seçin; flashcard ile pratik yapın.",
    },
    communityPage: {
      title: "Topluluk",
      subtitle: "Trend olan kelimeler, liderlik tabloları ve seçilmiş paketler.",
    },
  },
  de: {
    libraryPage: { subtitle: "{count} Wörter — deine Übungsliste." },
    trainingPage: {
      title: "Flow-Sitzung",
      subtitle: "Wähle eine Quelle und übe mit Karteikarten.",
    },
    communityPage: {
      title: "Community",
      subtitle: "Trendbegriffe, Bestenlisten und kuratierte Pakete.",
    },
  },
  fr: {
    libraryPage: { subtitle: "{count} mots — ta liste d’entraînement." },
    trainingPage: {
      title: "Séance de flux",
      subtitle: "Choisis une source et entraîne-toi avec des cartes.",
    },
    communityPage: {
      title: "Communauté",
      subtitle: "Mots tendance, classements et packs sélectionnés.",
    },
  },
  es: {
    libraryPage: { subtitle: "{count} palabras — tu lista de práctica." },
    trainingPage: {
      title: "Sesión de flujo",
      subtitle: "Elige una fuente y practica con tarjetas.",
    },
    communityPage: {
      title: "Comunidad",
      subtitle: "Palabras en tendencia, clasificaciones y paquetes seleccionados.",
    },
  },
  it: {
    libraryPage: { subtitle: "{count} parole — la tua lista di pratica." },
    trainingPage: {
      title: "Sessione flow",
      subtitle: "Scegli una fonte e allenati con le flashcard.",
    },
    communityPage: {
      title: "Community",
      subtitle: "Parole di tendenza, classifiche e pacchetti curati.",
    },
  },
  pt: {
    libraryPage: { subtitle: "{count} palavras — a tua lista de prática." },
    trainingPage: {
      title: "Sessão de fluxo",
      subtitle: "Escolhe uma fonte e pratica com flashcards.",
    },
    communityPage: {
      title: "Comunidade",
      subtitle: "Palavras em tendência, tabelas de líderes e pacotes selecionados.",
    },
  },
  nl: {
    libraryPage: { subtitle: "{count} woorden — je oefenlijst." },
    trainingPage: {
      title: "Flow-sessie",
      subtitle: "Kies een bron en oefen met flashcards.",
    },
    communityPage: {
      title: "Community",
      subtitle: "Trendwoorden, ranglijsten en samengestelde pakketten.",
    },
  },
  pl: {
    libraryPage: { subtitle: "{count} słów — twoja lista ćwiczeń." },
    trainingPage: {
      title: "Sesja flow",
      subtitle: "Wybierz źródło i ćwicz fiszkami.",
    },
    communityPage: {
      title: "Społeczność",
      subtitle: "Popularne słowa, rankingi i wybrane zestawy.",
    },
  },
  ru: {
    libraryPage: { subtitle: "{count} слов — твой список для практики." },
    trainingPage: {
      title: "Потоковая сессия",
      subtitle: "Выберите источник и тренируйтесь с карточками.",
    },
    communityPage: {
      title: "Сообщество",
      subtitle: "Тренды, таблицы лидеров и подборки наборов.",
    },
  },
  uk: {
    libraryPage: { subtitle: "{count} слів — твій список для практики." },
    trainingPage: {
      title: "Потокова сесія",
      subtitle: "Оберіть джерело та тренуйтеся з картками.",
    },
    communityPage: {
      title: "Спільнота",
      subtitle: "Тренди, таблиці лідерів і підбірки пакетів.",
    },
  },
  bg: {
    libraryPage: { subtitle: "{count} думи — твоят списък за упражнение." },
    trainingPage: {
      title: "Поточна сесия",
      subtitle: "Изберете източник и упражнявайте с флашкарти.",
    },
    communityPage: {
      title: "Общност",
      subtitle: "Тенденции, класации и подбрани пакети.",
    },
  },
  cs: {
    libraryPage: { subtitle: "{count} slov — tvůj tréninkový seznam." },
    trainingPage: {
      title: "Toková relace",
      subtitle: "Vyber zdroj a procvičuj si s kartičkami.",
    },
    communityPage: {
      title: "Komunita",
      subtitle: "Trendová slova, žebříčky a vybrané balíčky.",
    },
  },
  sk: {
    libraryPage: { subtitle: "{count} slov — tvoj tréningový zoznam." },
    trainingPage: {
      title: "Toková relácia",
      subtitle: "Vyber zdroj a precvičuj si s kartičkami.",
    },
    communityPage: {
      title: "Komunita",
      subtitle: "Trendové slová, rebríčky a vybrané balíčky.",
    },
  },
  hu: {
    libraryPage: { subtitle: "{count} szó — a gyakorlólistád." },
    trainingPage: {
      title: "Flow alkalom",
      subtitle: "Válassz forrást és gyakorolj kártyákkal.",
    },
    communityPage: {
      title: "Közösség",
      subtitle: "Felkapott szavak, ranglisták és válogatott csomagok.",
    },
  },
  ro: {
    libraryPage: { subtitle: "{count} cuvinte — lista ta de practică." },
    trainingPage: {
      title: "Sesiune flow",
      subtitle: "Alege o sursă și exersează cu flashcard-uri.",
    },
    communityPage: {
      title: "Comunitate",
      subtitle: "Cuvinte în tendință, clasamente și pachete selectate.",
    },
  },
  sv: {
    libraryPage: { subtitle: "{count} ord — din träningslista." },
    trainingPage: {
      title: "Flödessession",
      subtitle: "Välj källa och öva med flashcards.",
    },
    communityPage: {
      title: "Community",
      subtitle: "Trendord, topplistor och utvalda paket.",
    },
  },
  no: {
    libraryPage: { subtitle: "{count} ord — øvingslisten din." },
    trainingPage: {
      title: "Flytøkt",
      subtitle: "Velg kilde og øv med flashkort.",
    },
    communityPage: {
      title: "Fellesskap",
      subtitle: "Trendord, topplister og utvalgte pakker.",
    },
  },
  da: {
    libraryPage: { subtitle: "{count} ord — din øvelsesliste." },
    trainingPage: {
      title: "Flow-session",
      subtitle: "Vælg kilde og øv med flashcards.",
    },
    communityPage: {
      title: "Fællesskab",
      subtitle: "Trendord, ranglister og udvalgte pakker.",
    },
  },
  fi: {
    libraryPage: { subtitle: "{count} sanaa — harjoituslistasi." },
    trainingPage: {
      title: "Virtaussessio",
      subtitle: "Valitse lähde ja harjoittele korteilla.",
    },
    communityPage: {
      title: "Yhteisö",
      subtitle: "Trendisanat, tulostaulukot ja kuratoidut paketit.",
    },
  },
  et: {
    libraryPage: { subtitle: "{count} sõna — sinu harjutusnimekiri." },
    trainingPage: {
      title: "Vooluseanss",
      subtitle: "Vali allikas ja harjuta kaartidega.",
    },
    communityPage: {
      title: "Kogukond",
      subtitle: "Trendisõnad, edetabelid ja kureeritud paketid.",
    },
  },
  lv: {
    libraryPage: { subtitle: "{count} vārdi — tava prakses saraksts." },
    trainingPage: {
      title: "Plūsmas sesija",
      subtitle: "Izvēlies avotu un vingro ar kartītēm.",
    },
    communityPage: {
      title: "Kopiena",
      subtitle: "Tendences vārdi, līderu tabulas un atlasīti komplekti.",
    },
  },
  lt: {
    libraryPage: { subtitle: "{count} žodžiai — tavo praktikos sąrašas." },
    trainingPage: {
      title: "Srauto sesija",
      subtitle: "Pasirink šaltinį ir treniruokis su kortelėmis.",
    },
    communityPage: {
      title: "Bendruomenė",
      subtitle: "Populiarūs žodžiai, lyderių lentelės ir atrinkti rinkiniai.",
    },
  },
  el: {
    libraryPage: { subtitle: "{count} λέξεις — η λίστα εξάσκησής σου." },
    trainingPage: {
      title: "Συνεδρία ροής",
      subtitle: "Διάλεξε πηγή και εξασκήσου με κάρτες.",
    },
    communityPage: {
      title: "Κοινότητα",
      subtitle: "Τάσεις λέξεων, κατατάξεις και επιλεγμένα πακέτα.",
    },
  },
  he: {
    libraryPage: { subtitle: "{count} מילים — רשימת התרגול שלך." },
    trainingPage: {
      title: "מפגש זרימה",
      subtitle: "בחר מקור ותרגל עם כרטיסיות.",
    },
    communityPage: {
      title: "קהילה",
      subtitle: "מילים חמות, לוחות מובילים וחבילות נבחרות.",
    },
  },
  ar: {
    libraryPage: { subtitle: "{count} كلمة — قائمة تدربك." },
    trainingPage: {
      title: "جلسة التدفق",
      subtitle: "اختر مصدرًا وتدرّب ببطاقات تعليمية.",
    },
    communityPage: {
      title: "المجتمع",
      subtitle: "كلمات رائجة، لوحات المتصدرين وحزم مختارة.",
    },
  },
  fa: {
    libraryPage: { subtitle: "{count} واژه — فهرست تمرین تو." },
    trainingPage: {
      title: "جلسه جریان",
      subtitle: "منبع را انتخاب کن و با فلش‌کارت تمرین کن.",
    },
    communityPage: {
      title: "جامعه",
      subtitle: "واژه‌های ترند، جدول برترها و بسته‌های گزیده.",
    },
  },
  hi: {
    libraryPage: { subtitle: "{count} शब्द — आपकी अभ्यास सूची।" },
    trainingPage: {
      title: "फ़्लो सत्र",
      subtitle: "स्रोत चुनें और फ़्लैशकार्ड से अभ्यास करें।",
    },
    communityPage: {
      title: "समुदाय",
      subtitle: "ट्रेंडिंग शब्द, लीडरबोर्ड और चयनित पैक।",
    },
  },
  bn: {
    libraryPage: { subtitle: "{count}টি শব্দ — আপনার অনুশীলনের তালিকা।" },
    trainingPage: {
      title: "ফ্লো সেশন",
      subtitle: "উৎস বেছে নিন এবং ফ্ল্যাশকার্ডে অনুশীলন করুন।",
    },
    communityPage: {
      title: "সম্প্রদায়",
      subtitle: "ট্রেন্ডিং শব্দ, লিডারবোর্ড ও নির্বাচিত প্যাক।",
    },
  },
  ta: {
    libraryPage: { subtitle: "{count} சொற்கள் — உங்கள் பயிற்சிப் பட்டியல்." },
    trainingPage: {
      title: "ஃப்ளோ அமர்வு",
      subtitle: "மூலத்தைத் தேர்ந்தெடுத்து ஃபிளாஷ்கார்டுகளுடன் பயிற்சி செய்யுங்கள்.",
    },
    communityPage: {
      title: "சமூகம்",
      subtitle: "பிரபலமான சொற்கள், முன்னணி பட்டியல்கள், தேர்ந்தெடுக்கப்பட்ட தொகுப்புகள்.",
    },
  },
  te: {
    libraryPage: { subtitle: "{count} పదాలు — మీ సాధన జాబితా." },
    trainingPage: {
      title: "ఫ్లో సెషన్",
      subtitle: "మూలాన్ని ఎంచుకుని ఫ్లాష్‌కార్డ్‌లతో సాధన చేయండి.",
    },
    communityPage: {
      title: "సమాజం",
      subtitle: "ట్రెండింగ్ పదాలు, లీడర్‌బోర్డ్‌లు, ఎంపిక చేసిన ప్యాక్‌లు.",
    },
  },
  th: {
    libraryPage: { subtitle: "{count} คำ — รายการฝึกของคุณ" },
    trainingPage: {
      title: "เซสชันฟลว์",
      subtitle: "เลือกแหล่งที่มาแล้วฝึกด้วยแฟลชการ์ด",
    },
    communityPage: {
      title: "ชุมชน",
      subtitle: "คำยอดนิยม กระดานผู้นำ และแพ็กคัดสรร",
    },
  },
  vi: {
    libraryPage: { subtitle: "{count} từ — danh sách luyện tập của bạn." },
    trainingPage: {
      title: "Phiên flow",
      subtitle: "Chọn nguồn và luyện tập với thẻ ghi nhớ.",
    },
    communityPage: {
      title: "Cộng đồng",
      subtitle: "Từ xu hướng, bảng xếp hạng và gói tuyển chọn.",
    },
  },
  id: {
    libraryPage: { subtitle: "{count} kata — daftar latihanmu." },
    trainingPage: {
      title: "Sesi alur",
      subtitle: "Pilih sumber dan berlatih dengan kartu flash.",
    },
    communityPage: {
      title: "Komunitas",
      subtitle: "Kata trending, papan peringkat, dan paket pilihan.",
    },
  },
  ms: {
    libraryPage: { subtitle: "{count} perkataan — senarai latihan anda." },
    trainingPage: {
      title: "Sesi aliran",
      subtitle: "Pilih sumber dan berlatih dengan kad imbas.",
    },
    communityPage: {
      title: "Komuniti",
      subtitle: "Perkataan trending, papan pendahulu dan pakej terpilih.",
    },
  },
  fil: {
    libraryPage: { subtitle: "{count} salita — listahan mo ng pagsasanay." },
    trainingPage: {
      title: "Flow session",
      subtitle: "Pumili ng pinagmulan at mag-practice gamit ang flashcards.",
    },
    communityPage: {
      title: "Komunidad",
      subtitle: "Trending na salita, leaderboard, at curated packs.",
    },
  },
  ja: {
    libraryPage: { subtitle: "{count}語 — 練習リスト" },
    trainingPage: {
      title: "フローセッション",
      subtitle: "ソースを選び、フラッシュカードで練習しましょう。",
    },
    communityPage: {
      title: "コミュニティ",
      subtitle: "トレンド語、ランキング、厳選パック。",
    },
  },
  ko: {
    libraryPage: { subtitle: "{count}개 단어 — 연습 목록" },
    trainingPage: {
      title: "플로우 세션",
      subtitle: "출처를 고르고 플래시카드로 연습하세요.",
    },
    communityPage: {
      title: "커뮤니티",
      subtitle: "인기 단어, 리더보드, 엄선된 팩.",
    },
  },
  zh: {
    libraryPage: { subtitle: "{count} 个词 — 你的练习清单" },
    trainingPage: {
      title: "心流练习",
      subtitle: "选择来源，用闪卡练习。",
    },
    communityPage: {
      title: "社区",
      subtitle: "热门词、排行榜与精选词包。",
    },
  },
  ca: {
    libraryPage: { subtitle: "{count} paraules — la teva llista de pràctica." },
    trainingPage: {
      title: "Sessió de flux",
      subtitle: "Tria una font i practica amb targetes.",
    },
    communityPage: {
      title: "Comunitat",
      subtitle: "Paraules en tendència, classificacions i paquets seleccionats.",
    },
  },
  eu: {
    libraryPage: { subtitle: "{count} hitz — zure praktika-zerrenda." },
    trainingPage: {
      title: "Fluxu-saioa",
      subtitle: "Aukeratu iturria eta praktikatu txarteletan.",
    },
    communityPage: {
      title: "Komunitatea",
      subtitle: "Joerako hitzak, sailkapenak eta pakete aukeratuak.",
    },
  },
  gl: {
    libraryPage: { subtitle: "{count} palabras — a túa lista de práctica." },
    trainingPage: {
      title: "Sesión de fluxo",
      subtitle: "Elixe unha fonte e practica con tarxetas.",
    },
    communityPage: {
      title: "Comunidade",
      subtitle: "Palabras en tendencia, clasificacións e paquetes escollidos.",
    },
  },
  is: {
    libraryPage: { subtitle: "{count} orð — æfingalistinn þinn." },
    trainingPage: {
      title: "Flæðislot",
      subtitle: "Veldu uppruna og æfðu með flísukortum.",
    },
    communityPage: {
      title: "Samfélag",
      subtitle: "Vinsæl orð, stigatöflur og valin pakkar.",
    },
  },
  ga: {
    libraryPage: { subtitle: "{count} focal — do liosta cleachtaidh." },
    trainingPage: {
      title: "Seisiún sreabhadh",
      subtitle: "Roghnaigh foinse agus cleacht le cártaí splanc.",
    },
    communityPage: {
      title: "Pobal",
      subtitle: "Focail treochta, cláir cheannais agus pacáistí roghnaithe.",
    },
  },
  mt: {
    libraryPage: { subtitle: "{count} kelma — il-lista ta’ prattika tiegħek." },
    trainingPage: {
      title: "Sessjoni ta’ fluss",
      subtitle: "Agħżel sors u prattika bil-kards.",
    },
    communityPage: {
      title: "Komunità",
      subtitle: "Kliem trending, klassifiki u pakketti magħżula.",
    },
  },
  af: {
    libraryPage: { subtitle: "{count} woorde — jou oefenlys." },
    trainingPage: {
      title: "Vloei-sessie",
      subtitle: "Kies ’n bron en oefen met flitskaarte.",
    },
    communityPage: {
      title: "Gemeenskap",
      subtitle: "Trendwoorde, ranglyste en geselekteerde pakkette.",
    },
  },
  sq: {
    libraryPage: { subtitle: "{count} fjalë — lista jote e praktikës." },
    trainingPage: {
      title: "Sesioni i rrjedhës",
      subtitle: "Zgjidh një burim dhe praktiko me karta flash.",
    },
    communityPage: {
      title: "Komuniteti",
      subtitle: "Fjalë në trend, renditje dhe paketa të përzgjedhura.",
    },
  },
  az: {
    libraryPage: { subtitle: "{count} söz — məşq siyahın." },
    trainingPage: {
      title: "Axın sessiyası",
      subtitle: "Mənbə seçin və fləşkartlarla məşq edin.",
    },
    communityPage: {
      title: "İcma",
      subtitle: "Trend sözlər, liderlər cədvəli və seçilmiş paketlər.",
    },
  },
  be: {
    libraryPage: { subtitle: "{count} слоў — твой спіс для практыкі." },
    trainingPage: {
      title: "Патокавая сесія",
      subtitle: "Абярыце крыніцу і трэніруйцеся з карткамі.",
    },
    communityPage: {
      title: "Супольнасць",
      subtitle: "Трэнды, табліцы лідараў і падборкі пакетаў.",
    },
  },
  bs: {
    libraryPage: { subtitle: "{count} riječi — tvoja lista za vježbu." },
    trainingPage: {
      title: "Tok sesija",
      subtitle: "Odaberite izvor i vježbajte s karticama.",
    },
    communityPage: {
      title: "Zajednica",
      subtitle: "Popularne riječi, ljestvice i odabrani paketi.",
    },
  },
  hr: {
    libraryPage: { subtitle: "{count} riječi — tvoja lista za vježbu." },
    trainingPage: {
      title: "Tokovna sesija",
      subtitle: "Odaberite izvor i vježbajte s karticama.",
    },
    communityPage: {
      title: "Zajednica",
      subtitle: "Popularne riječi, ljestvice i odabrani paketi.",
    },
  },
  sr: {
    libraryPage: { subtitle: "{count} reči — tvoja lista za vežbu." },
    trainingPage: {
      title: "Tok sesija",
      subtitle: "Izaberite izvor i vežbajte sa karticama.",
    },
    communityPage: {
      title: "Zajednica",
      subtitle: "Popularne reči, tabele lidera i odabrani paketi.",
    },
  },
  sl: {
    libraryPage: { subtitle: "{count} besed — tvoj seznam za vadbo." },
    trainingPage: {
      title: "Tokovna seja",
      subtitle: "Izberi vir in vadite s karticami.",
    },
    communityPage: {
      title: "Skupnost",
      subtitle: "Priljubljene besede, lestvice in izbrane zbirke.",
    },
  },
  mk: {
    libraryPage: { subtitle: "{count} зборови — твојата листа за вежбање." },
    trainingPage: {
      title: "Ток сесија",
      subtitle: "Избери извор и вежбај со картички.",
    },
    communityPage: {
      title: "Заедница",
      subtitle: "Трендови, табели и избрани пакети.",
    },
  },
  hy: {
    libraryPage: { subtitle: "{count} բառ — քո պարապման ցուցակը." },
    trainingPage: {
      title: "Հոսքի սեսիա",
      subtitle: "Ընտրեք աղբյուրը և պարապեք քարտերով։",
    },
    communityPage: {
      title: "Համայնք",
      subtitle: "Թրենդային բառեր, աղյուսակներ և ընտրված փաթեթներ։",
    },
  },
  ka: {
    libraryPage: { subtitle: "{count} სიტყვა — შენი სავარჯიშო სია." },
    trainingPage: {
      title: "ნაკადის სესია",
      subtitle: "აირჩიე წყარო და ივარჯიშე ბარათებით.",
    },
    communityPage: {
      title: "საზოგადოება",
      subtitle: "ტრენდული სიტყვები, რეიტინგები და შერჩეული პაკეტები.",
    },
  },
  kk: {
    libraryPage: { subtitle: "{count} сөз — жаттығу тізімің." },
    trainingPage: {
      title: "Ағын сессиясы",
      subtitle: "Дереккөзді таңдаңыз және карточкамен жаттығыңыз.",
    },
    communityPage: {
      title: "Қауымдастық",
      subtitle: "Тренд сөздер, көшбасшылар кестесі және таңдалған пакеттер.",
    },
  },
  ky: {
    libraryPage: { subtitle: "{count} сөз — машыгуу тизмең." },
    trainingPage: {
      title: "Агым сессиясы",
      subtitle: "Булакты тандаңыз жана карточкалар менен машыгыңыз.",
    },
    communityPage: {
      title: "Коомчулук",
      subtitle: "Тренд сөздөр, лидерлер таблицасы жана тандалган пакеттер.",
    },
  },
  uz: {
    libraryPage: { subtitle: "{count} ta so‘z — mashq ro‘yxatingiz." },
    trainingPage: {
      title: "Oqim sessiyasi",
      subtitle: "Manbani tanlang va flashkartalar bilan mashq qiling.",
    },
    communityPage: {
      title: "Jamiyat",
      subtitle: "Trend so‘zlar, yetakchilar jadvali va tanlangan to‘plamlar.",
    },
  },
  mn: {
    libraryPage: { subtitle: "{count} үг — таны дасгалын жагсаалт." },
    trainingPage: {
      title: "Урсгалын хуралдаан",
      subtitle: "Эх сурвалыг сонгоод карттай дасгал хийнэ үү.",
    },
    communityPage: {
      title: "Нийгэмлэг",
      subtitle: "Тренд үг, удирдагчдын самбар, сонгосон багцууд.",
    },
  },
  ne: {
    libraryPage: { subtitle: "{count} शब्दहरू — तपाईंको अभ्यास सूची।" },
    trainingPage: {
      title: "फ्लो सत्र",
      subtitle: "स्रोत छान्नुहोस् र फ्ल्यासकार्डसँग अभ्यास गर्नुहोस्।",
    },
    communityPage: {
      title: "समुदाय",
      subtitle: "ट्रेन्डिङ शब्द, लिडरबोर्ड र छानिएका प्याकहरू।",
    },
  },
  ps: {
    libraryPage: { subtitle: "{count} کلمې — ستاسو د تمرین لیست." },
    trainingPage: {
      title: "د جریان ناسته",
      subtitle: "سرچینه وټاکئ او د فلش کارټونو سره تمرین وکړئ.",
    },
    communityPage: {
      title: "ټولنه",
      subtitle: "ترند کلمې، مشرانو جدولونه او ټاکل شوي بستې.",
    },
  },
  ur: {
    libraryPage: { subtitle: "{count} الفاظ — آپ کی مشق کی فہرست۔" },
    trainingPage: {
      title: "فلو سیشن",
      subtitle: "ماخذ منتخب کریں اور فلیش کارڈز سے مشق کریں۔",
    },
    communityPage: {
      title: "برادری",
      subtitle: "ٹرینڈنگ الفاظ، لیڈر بورڈز اور منتخب پیکجز۔",
    },
  },
  sw: {
    libraryPage: { subtitle: "{count} maneno — orodha yako ya mazoezi." },
    trainingPage: {
      title: "Kipindi cha mtiririko",
      subtitle: "Chagua chanzo na zoeza kwa kadi.",
    },
    communityPage: {
      title: "Jumuiya",
      subtitle: "Maneno ya mwelekeo, viongozi na vifurushi vilivyochaguliwa.",
    },
  },
  am: {
    libraryPage: { subtitle: "{count} ቃላት — የእርስዎ ልምምድ ዝርዝር።" },
    trainingPage: {
      title: "የፍሰት ክፍለ ጊዜ",
      subtitle: "ምንጭ ይምረጡ እና በፍላሽ ካርዶች ይለማመዱ።",
    },
    communityPage: {
      title: "ማህበረሰብ",
      subtitle: "በመንገድ ላይ ያሉ ቃላት፣ መሪዎች ሰንጠረዥ እና የተመረጡ ጥቅሎች።",
    },
  },
  so: {
    libraryPage: { subtitle: "{count} erey — liiska tababarkaaga." },
    trainingPage: {
      title: "Fadhiga socodka",
      subtitle: "Dooro ilaha oo ku tababar kaararka flash.",
    },
    communityPage: {
      title: "Bulshada",
      subtitle: "Erayada caanka ah, hogaamiyaasha iyo baakadaha la doortay.",
    },
  },
  zu: {
    libraryPage: { subtitle: "Amagama angu-{count} — uhlu lwakho lokuzivocavoca." },
    trainingPage: {
      title: "Iseshini yokugeleza",
      subtitle: "Khetha umthombo bese uzivocavoca ngamakhadi.",
    },
    communityPage: {
      title: "Umphakathi",
      subtitle: "Amagama athandwayo, amabhalwe wabaholi namaqembu akhethiwe.",
    },
  },
  xh: {
    libraryPage: { subtitle: "Amagama angu-{count} — uluhlu lwakho lokuziqhelanisa." },
    trainingPage: {
      title: "Iseshoni yomtsalane",
      subtitle: "Khetha umthombo uze uziqhelanise ngamakhadi.",
    },
    communityPage: {
      title: "Uluntu",
      subtitle: "Amagama atrendayo, iilebhodi zabakhosi namaqela akhethiweyo.",
    },
  },
  ht: {
    libraryPage: { subtitle: "{count} mo — lis pratik ou." },
    trainingPage: {
      title: "Sesyon flux",
      subtitle: "Chwazi yon sous epi pratike ak kat flash.",
    },
    communityPage: {
      title: "Kominote",
      subtitle: "Mo ki an tandans, tablo lidè, ak pake ki chwazi.",
    },
  },
  mg: {
    libraryPage: { subtitle: "{count} teny — ny lisitrao fanazarana." },
    trainingPage: {
      title: "Fotoana mandeha",
      subtitle: "Misafidiana loharano ary manazarana amin’ny karatra.",
    },
    communityPage: {
      title: "Fiaraha-monina",
      subtitle: "Teny malaza, tabilao mpitarika ary fonosana voafantina.",
    },
  },
  lb: {
    libraryPage: { subtitle: "{count} Wierder — deng Übungslëscht." },
    trainingPage: {
      title: "Flow-Sessioun",
      subtitle: "Wielt eng Quell a übt mat Kaarten.",
    },
    communityPage: {
      title: "Communautéit",
      subtitle: "Trend-Wierder, Bestelëschten a kuratéiert Paketen.",
    },
  },
  si: {
    libraryPage: { subtitle: "{count} වචන — ඔබේ පුහුණු ලැයිස්තුව." },
    trainingPage: {
      title: "ප්‍රවාහ සැසිය",
      subtitle: "මූලාශ්‍රය තෝරා කාඩ් සමඟ පුහුණු වන්න.",
    },
    communityPage: {
      title: "ප්‍රජාව",
      subtitle: "ට්‍රෙන්ඩ් වචන, නායක පුවරු සහ තෝරාගත් පැකේජ.",
    },
  },
  my: {
    libraryPage: { subtitle: "{count} စာလုံး — သင့်လေ့ကျင့်ရေးစာရင်း" },
    trainingPage: {
      title: "လှိုင်းစီးအစည်းအဝေး",
      subtitle: "ရင်းမြစ်ကို ရွေးချယ်ပြီး ဖလှယ်ကတ်များဖြင့် လေ့ကျင့်ပါ။",
    },
    communityPage: {
      title: "ရပ်ရွာ",
      subtitle: "ခေတ်စားစာလုံးများ၊ အဆင့်သတ်မှတ်ချက်များနှင့် ရွေးချယ်ထားသော ပက်များ။",
    },
  },
  km: {
    libraryPage: { subtitle: "{count} ពាក្យ — បញ្ជីអំណាប់របស់អ្នក។" },
    trainingPage: {
      title: "សម័យហូរ",
      subtitle: "ជ្រើសរើសប្រភព ហើយអនុវត្តជាមួយកាត។",
    },
    communityPage: {
      title: "សហគមន៍",
      subtitle: "ពាក្យនិយម តារាងឈ្នះ និងកញ្ចប់ដែលបានជ្រើសរើស។",
    },
  },
  lo: {
    libraryPage: { subtitle: "{count} ຄຳ — ລາຍການຝຶກຂອງທ່ານ." },
    trainingPage: {
      title: "ເຊສຊັນກະແສ",
      subtitle: "ເລືອກແຫຼ່ງຂໍ້ມູນແລະຝຶກດ້ວຍແຟລັສກາດ.",
    },
    communityPage: {
      title: "ຊຸມຊົນ",
      subtitle: "ຄຳຍອດນິຍົມ, ກະດານຜູ້ນຳ ແລະແພັກຄັດສັນ.",
    },
  },
};

const outPath = path.join(__dirname, "page-i18n-data.json");
fs.writeFileSync(outPath, JSON.stringify(T, null, 2) + "\n", "utf8");
console.log("Wrote", outPath, "locales:", Object.keys(T).length);
