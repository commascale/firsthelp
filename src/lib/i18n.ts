import type { CategoryCode, LangCode } from "./config";

export interface LocalizedEmergencyContact {
  id: string;
  label: string;
  tel: string;
  desc: string;
}

export interface UIStrings {
  skipToContent: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  anonymousBadge: string;
  freeBadge: string;
  quickExit: string;
  navHub: string;
  navSearch: string;
  navSubmit: string;
  navVerify: string;
  navSources: string;
  filterEvents: string;
  popUpBadge: string;
  crisisHeading: string;
  crisisUrgentHeading: string;
  crisisSubtext: string;
  crisisMoreLines: string;
  crisisHideLines: string;
  crisis988Short: string;
  crisisContacts: readonly LocalizedEmergencyContact[];
  universalSearchLabel: string;
  universalSearchPlaceholder: string;
  universalSearchSearching: string;
  universalSearchEmpty: string;
  universalSearchClear: string;
  searchGroupPaths: string;
  searchGroupServices: string;
  searchGroupLocations: string;
  quickSearchesLabel: string;
  quickSearches: readonly string[];
  starterPathsTitle: string;
  starterPathsSubtitle: string;
  printChecklist: string;
  directoryTitle: string;
  listView: string;
  mapView: string;
  detailsLabel: string;
  showMorePrefix: string;
  allCounties: string;
  allCategories: string;
  filterNoId: string;
  filterWalkIn: string;
  filterFree: string;
  clearFilters: string;
  categories: Record<CategoryCode, string>;
  noIdBadge: string;
  walkInBadge: string;
  freeResourceBadge: string;
  confidentialNote: string;
  showSteps: string;
  hideSteps: string;
  whatToBring: string;
  howToStart: string;
  hoursLabel: string;
  callAction: string;
  directionsAction: string;
  officialSource: string;
  shareAction: string;
  copiedNotice: string;
  flagOutdated: string;
  flaggedThanks: string;
  verifiedLabel: string;
  loadingDb: string;
  emptyState: string;
  footerNote: string;
}

export const UI_STRINGS: Record<LangCode, UIStrings> = {
  en: {
    skipToContent: "Skip to main content",
    tagline: "Anonymous · Multilingual · Verified Local Help",
    heroTitle: "Where do I start? Free, verified local help — no login required.",
    heroSubtitle:
      "Plain-language guides and verified Metro Detroit services for newcomers, free food drives, addiction recovery, shelter, free clinics, and legal aid.",
    anonymousBadge: "100% Anonymous",
    freeBadge: "5 Languages",
    quickExit: "Quick Exit",
    navHub: "Hub",
    navSearch: "Search",
    navSubmit: "Post",
    navVerify: "Verify",
    navSources: "Sources",
    filterEvents: "Pop-Ups This Week",
    popUpBadge: "Pop-Up Event",
    crisisHeading: "Need urgent help now?",
    crisisUrgentHeading: "Immediate 24/7 Emergency & Crisis Support",
    crisisSubtext: "Free, confidential, available right now — no account or ID needed.",
    crisisMoreLines: "All 24/7 lines",
    crisisHideLines: "Hide",
    crisis988Short: "988 Crisis",
    crisisContacts: [
      { id: "911", label: "911", tel: "911", desc: "Immediate danger or overdose emergency" },
      { id: "988", label: "988 Crisis Lifeline", tel: "988", desc: "Call or text 24/7 — free & confidential" },
      { id: "samhsa", label: "SAMHSA: 1-800-662-4357", tel: "18006624357", desc: "24/7 addiction & mental health referrals" },
      { id: "dv", label: "DV Hotline: 1-800-799-7233", tel: "18007997233", desc: "24/7 confidential domestic safety help" },
    ],
    universalSearchLabel: "Universal search across services, guides, ZIP codes, and all 5 languages",
    universalSearchPlaceholder: "Search anything: food, 48120, Narcan, Dearborn, no ID, طعام...",
    universalSearchSearching: "Searching verified directory across all 5 languages...",
    universalSearchEmpty: "No exact matches yet — try a county, ZIP (48120), or need like food or shelter.",
    universalSearchClear: "Clear search",
    searchGroupPaths: "Guided Starter Paths",
    searchGroupServices: "Verified Local Services",
    searchGroupLocations: "Cities & ZIP Codes",
    quickSearchesLabel: "Try a quick search:",
    quickSearches: ["Free food", "48120", "No ID", "Narcan", "Shelter", "Clinic"],
    starterPathsTitle: "Guided Starter Paths",
    starterPathsSubtitle: "Swipe or tap your situation for a clear 3-step roadmap.",
    printChecklist: "Print Guide",
    directoryTitle: "Verified Metro Detroit Directory",
    listView: "List",
    mapView: "Map",
    detailsLabel: "Details",
    showMorePrefix: "Show all",
    allCounties: "All Counties",
    allCategories: "All Needs",
    filterNoId: "No ID Needed",
    filterWalkIn: "Walk-In",
    filterFree: "100% Free",
    clearFilters: "Reset filters",
    categories: {
      newcomer: "New to the Country",
      food: "Food & Pantries",
      addiction: "Addiction & Recovery",
      housing: "Shelter & Housing",
      health: "Free Health",
      legal: "Legal Aid",
    },
    noIdBadge: "No ID Needed",
    walkInBadge: "Walk-In",
    freeResourceBadge: "Free",
    confidentialNote: "Confidential / phone or mail service — address shared privately by phone",
    showSteps: "What to bring & 3 steps",
    hideSteps: "Hide steps",
    whatToBring: "What to bring",
    howToStart: "How to start",
    hoursLabel: "Hours",
    callAction: "Call",
    directionsAction: "Directions",
    officialSource: "Official Source",
    shareAction: "Share",
    copiedNotice: "Copied!",
    flagOutdated: "Flag Outdated",
    flaggedThanks: "Flagged for verifier review — thank you.",
    verifiedLabel: "Verified",
    loadingDb: "Connecting to Serverless PostgreSQL...",
    emptyState: "No verified resources match these filters. Try resetting filters or searching broadly.",
    footerNote:
      "Built on AWS Amplify Gen 3 (Serverless PostgreSQL 17 + Better Auth + RLS). Browsing stays 100% anonymous; posting requires authorized login.",
  },
  ar: {
    skipToContent: "انتقل إلى المحتوى الرئيسي",
    tagline: "مجهول الهوية · متعدد اللغات · مساعدة محلية موثّقة",
    heroTitle: "من أين أبدأ؟ مساعدة محلية مجانية وموثّقة — دون تسجيل دخول.",
    heroSubtitle:
      "أدلة بلغة بسيطة وخدمات موثّقة في ديترويت الكبرى للقادمين الجدد، وتوزيع الطعام المجاني، والتعافي من الإدمان، والمأوى، والعيادات المجانية، والمساعدة القانونية.",
    anonymousBadge: "مجهول 100%",
    freeBadge: "5 لغات فورية",
    quickExit: "خروج سريع",
    navHub: "الرئيسية",
    navSearch: "بحث",
    navSubmit: "نشر",
    navVerify: "تحقق",
    navSources: "المصادر",
    filterEvents: "فعاليات هذا الأسبوع",
    popUpBadge: "فعالية مؤقتة",
    crisisHeading: "هل تحتاج مساعدة طارئة الآن؟",
    crisisUrgentHeading: "دعم الطوارئ والأزمات الفوري على مدار الساعة 24/7",
    crisisSubtext: "مجاني وسري ومتاح فوراً — دون حساب أو هوية.",
    crisisMoreLines: "كل خطوط الطوارئ",
    crisisHideLines: "إخفاء",
    crisis988Short: "خط الأزمات 988",
    crisisContacts: [
      { id: "911", label: "911", tel: "911", desc: "خطر فوري أو طوارئ الجرعة الزائدة" },
      { id: "988", label: "خط الأزمات 988", tel: "988", desc: "اتصال أو رسالة 24/7 — مجاني وسري" },
      { id: "samhsa", label: "SAMHSA: 1-800-662-4357", tel: "18006624357", desc: "إحالات الإدمان والصحة النفسية 24/7" },
      { id: "dv", label: "العنف الأسري: 1-800-799-7233", tel: "18007997233", desc: "دعم أمان سري على مدار الساعة 24/7" },
    ],
    universalSearchLabel: "بحث شامل في الخدمات والأدلة والرموز البريدية وبكل اللغات الخمس",
    universalSearchPlaceholder: "ابحث عن أي شيء: طعام، 48120، ديربورن، مأوى، بدون هوية...",
    universalSearchSearching: "جارٍ البحث الشامل في جميع اللغات...",
    universalSearchEmpty: "لا توجد نتائج مطابقة بعد — جرّب كلمة مثل طعام أو مأوى أو الرمز 48120.",
    universalSearchClear: "مسح البحث",
    searchGroupPaths: "مسارات البداية الموجّهة",
    searchGroupServices: "الخدمات المحلية الموثّقة",
    searchGroupLocations: "المدن والرموز البريدية",
    quickSearchesLabel: "بحث سريع:",
    quickSearches: ["طعام", "48120", "بدون هوية", "مأوى", "ناركان", "عيادة"],
    starterPathsTitle: "مسارات البداية الموجّهة",
    starterPathsSubtitle: "اختر وضعك للحصول على خطة واضحة من 3 خطوات قابلة للطباعة.",
    printChecklist: "طباعة الدليل",
    directoryTitle: "دليل ديترويت الكبرى الموثّق",
    listView: "قائمة",
    mapView: "خريطة",
    detailsLabel: "التفاصيل",
    showMorePrefix: "عرض الكل",
    allCounties: "جميع المقاطعات",
    allCategories: "جميع الاحتياجات",
    filterNoId: "بدون هوية",
    filterWalkIn: "حضور مباشر",
    filterFree: "مجاني 100%",
    clearFilters: "إعادة ضبط",
    categories: {
      newcomer: "جديد في البلاد",
      food: "طعام ومخازن غذائية",
      addiction: "التعافي من الإدمان",
      housing: "المأوى والسكن",
      health: "رعاية صحية مجانية",
      legal: "مساعدة قانونية",
    },
    noIdBadge: "بدون هوية",
    walkInBadge: "حضور مباشر",
    freeResourceBadge: "مجاني",
    confidentialNote: "خدمة سرية أو هاتفية — يُشارك العنوان بخصوصية عبر الهاتف",
    showSteps: "ماذا تحضر و 3 خطوات للبدء",
    hideSteps: "إخفاء الخطوات",
    whatToBring: "ماذا تحضر معك",
    howToStart: "كيف تبدأ",
    hoursLabel: "ساعات العمل",
    callAction: "اتصال",
    directionsAction: "الاتجاهات",
    officialSource: "المصدر الرسمي",
    shareAction: "مشاركة",
    copiedNotice: "تم النسخ!",
    flagOutdated: "إبلاغ عن تحديث قديم",
    flaggedThanks: "تم إرسال البلاغ للمراجعة — شكراً لك.",
    verifiedLabel: "آخر تحقق",
    loadingDb: "جارٍ الاتصال بقاعدة البيانات...",
    emptyState: "لا توجد خدمات مطابقة لخيارات البحث الحالية.",
    footerNote:
      "مبني على AWS Amplify Gen 3. التصفح مجهول بالكامل؛ النشر يتطلب تسجيل دخول موثّق.",
  },
  es: {
    skipToContent: "Ir al contenido principal",
    tagline: "Anónimo · Multilingüe · Ayuda Local Verificada",
    heroTitle: "¿Por dónde empiezo? Ayuda local gratuita y verificada — sin cuenta.",
    heroSubtitle:
      "Guías claras y servicios verificados en Metro Detroit para recién llegados, alimentos gratis, recuperación de adicciones, refugio, clínicas gratuitas y ayuda legal.",
    anonymousBadge: "100% Anónimo",
    freeBadge: "5 Idiomas",
    quickExit: "Salida Rápida",
    navHub: "Inicio",
    navSearch: "Buscar",
    navSubmit: "Publicar",
    navVerify: "Verificar",
    navSources: "Fuentes",
    filterEvents: "Eventos Esta Semana",
    popUpBadge: "Evento Temporal",
    crisisHeading: "¿Necesita ayuda urgente ahora?",
    crisisUrgentHeading: "Apoyo Inmediato de Emergencia y Crisis 24/7",
    crisisSubtext: "Gratis, confidencial y disponible ahora — sin cuenta ni identificación.",
    crisisMoreLines: "Todas las líneas",
    crisisHideLines: "Ocultar",
    crisis988Short: "Crisis 988",
    crisisContacts: [
      { id: "911", label: "911", tel: "911", desc: "Peligro inmediato o emergencia por sobredosis" },
      { id: "988", label: "Línea de Crisis 988", tel: "988", desc: "Llame o envíe texto 24/7 — gratis y confidencial" },
      { id: "samhsa", label: "SAMHSA: 1-800-662-4357", tel: "18006624357", desc: "Referencias 24/7 de adicciones y salud mental" },
      { id: "dv", label: "Violencia Doméstica: 1-800-799-7233", tel: "18007997233", desc: "Apoyo confidencial de seguridad 24/7" },
    ],
    universalSearchLabel: "Búsqueda universal en servicios, guías, códigos postales y 5 idiomas",
    universalSearchPlaceholder: "Busque lo que necesite: alimentos, 48120, Narcan, Dearborn, sin ID...",
    universalSearchSearching: "Buscando en todo el directorio multilingüe...",
    universalSearchEmpty: "Sin coincidencias exactas — pruebe alimentos, refugio o el código 48120.",
    universalSearchClear: "Borrar búsqueda",
    searchGroupPaths: "Guías Paso a Paso",
    searchGroupServices: "Servicios Locales Verificados",
    searchGroupLocations: "Ciudades y Códigos Postales",
    quickSearchesLabel: "Búsqueda rápida:",
    quickSearches: ["Alimentos", "48120", "Sin ID", "Narcan", "Refugio", "Clínica"],
    starterPathsTitle: "Guías Paso a Paso",
    starterPathsSubtitle: "Deslice o elija su situación para ver 3 pasos claros.",
    printChecklist: "Imprimir Guía",
    directoryTitle: "Directorio Verificado de Metro Detroit",
    listView: "Lista",
    mapView: "Mapa",
    detailsLabel: "Detalles",
    showMorePrefix: "Ver todos",
    allCounties: "Todos los Condados",
    allCategories: "Todas las Necesidades",
    filterNoId: "Sin ID",
    filterWalkIn: "Sin Cita",
    filterFree: "100% Gratis",
    clearFilters: "Limpiar filtros",
    categories: {
      newcomer: "Recién Llegado",
      food: "Alimentos",
      addiction: "Adicciones y Recuperación",
      housing: "Refugio y Vivienda",
      health: "Salud Gratuita",
      legal: "Ayuda Legal",
    },
    noIdBadge: "Sin ID",
    walkInBadge: "Sin Cita",
    freeResourceBadge: "Gratis",
    confidentialNote: "Ubicación confidencial o línea telefónica — dirección solo por teléfono",
    showSteps: "Qué llevar y 3 pasos",
    hideSteps: "Ocultar pasos",
    whatToBring: "Qué llevar",
    howToStart: "Cómo empezar",
    hoursLabel: "Horario",
    callAction: "Llamar",
    directionsAction: "Mapa",
    officialSource: "Fuente Oficial",
    shareAction: "Compartir",
    copiedNotice: "¡Copiado!",
    flagOutdated: "Reportar Desactualizado",
    flaggedThanks: "Enviado a revisión — gracias.",
    verifiedLabel: "Verificado",
    loadingDb: "Conectando con Serverless PostgreSQL...",
    emptyState: "No hay recursos verificados con esos filtros.",
    footerNote:
      "Construido con AWS Amplify Gen 3. Navegar es 100% anónimo; publicar requiere inicio de sesión autorizado.",
  },
  bs: {
    skipToContent: "Preskoči na glavni sadržaj",
    tagline: "Anonimno · Višejezično · Provjerena Lokalna Pomoć",
    heroTitle: "Odakle da počnem? Besplatna, provjerena lokalna pomoć — bez prijave.",
    heroSubtitle:
      "Jednostavni vodiči i provjerene organizacije u Metro Detroitu za nove stanovnike, besplatnu hranu, oporavak od ovisnosti, sklonište, besplatne klinike i pravnu pomoć.",
    anonymousBadge: "100% Anonimno",
    freeBadge: "5 Jezika",
    quickExit: "Brzi Izlaz",
    navHub: "Početna",
    navSearch: "Pretraga",
    navSubmit: "Objavi",
    navVerify: "Provjera",
    navSources: "Izvori",
    filterEvents: "Događaji Ove Sedmice",
    popUpBadge: "Privremeni Događaj",
    crisisHeading: "Treba li vam hitna pomoć sada?",
    crisisUrgentHeading: "Hitna 24/7 Pomoć i Krizna Podrška",
    crisisSubtext: "Besplatno, povjerljivo i dostupno odmah — bez naloga i lične karte.",
    crisisMoreLines: "Sve 24/7 linije",
    crisisHideLines: "Sakrij",
    crisis988Short: "988 Krizna",
    crisisContacts: [
      { id: "911", label: "911", tel: "911", desc: "Neposredna opasnost ili hitno predoziranje" },
      { id: "988", label: "988 Krizna Linija", tel: "988", desc: "Poziv ili SMS 24/7 — besplatno i povjerljivo" },
      { id: "samhsa", label: "SAMHSA: 1-800-662-4357", tel: "18006624357", desc: "24/7 podrška za ovisnosti i mentalno zdravlje" },
      { id: "dv", label: "Porodično nasilje: 1-800-799-7233", tel: "18007997233", desc: "24/7 povjerljiva zaštita i sigurne kuće" },
    ],
    universalSearchLabel: "Univerzalna pretraga kroz servise, vodiče, poštanske brojeve i 5 jezika",
    universalSearchPlaceholder: "Pretražite sve: hrana, 48120, Narcan, Dearborn, bez lične...",
    universalSearchSearching: "Pretraživanje provjerenog imenika na 5 jezika...",
    universalSearchEmpty: "Nema tačnih rezultata — probajte hrana, sklonište ili 48120.",
    universalSearchClear: "Očisti pretragu",
    searchGroupPaths: "Vodiči za Prve Korake",
    searchGroupServices: "Provjerene Lokalne Usluge",
    searchGroupLocations: "Gradovi i Poštanski Brojevi",
    quickSearchesLabel: "Brza pretraga:",
    quickSearches: ["Hrana", "48120", "No ID", "Narcan", "Sklonište", "Klinika"],
    starterPathsTitle: "Vodiči za Prve Korake",
    starterPathsSubtitle: "Odaberite situaciju za jasan plan u 3 koraka.",
    printChecklist: "Isprintaj Vodič",
    directoryTitle: "Provjereni Imenik za Metro Detroit",
    listView: "Lista",
    mapView: "Mapa",
    detailsLabel: "Detalji",
    showMorePrefix: "Prikaži sve",
    allCounties: "Svi Okruzi",
    allCategories: "Sve Potrebe",
    filterNoId: "Bez Lične",
    filterWalkIn: "Bez Najave",
    filterFree: "100% Besplatno",
    clearFilters: "Poništi filtere",
    categories: {
      newcomer: "Novi u Državi",
      food: "Hrana i Paketi",
      addiction: "Oporavak od Ovisnosti",
      housing: "Sklonište i Stanovanje",
      health: "Besplatno Zdravstvo",
      legal: "Pravna Pomoć",
    },
    noIdBadge: "Bez Lične",
    walkInBadge: "Bez Najave",
    freeResourceBadge: "Besplatno",
    confidentialNote: "Povjerljiva lokacija ili telefonska usluga — adresa se daje telefonom",
    showSteps: "Šta ponijeti i 3 koraka",
    hideSteps: "Sakrij korake",
    whatToBring: "Šta ponijeti",
    howToStart: "Kako početi",
    hoursLabel: "Radno vrijeme",
    callAction: "Nazovi",
    directionsAction: "Upute",
    officialSource: "Zvanični Izvor",
    shareAction: "Podijeli",
    copiedNotice: "Kopirano!",
    flagOutdated: "Prijavi Zastarjelo",
    flaggedThanks: "Prijavljeno na provjeru — hvala.",
    verifiedLabel: "Provjereno",
    loadingDb: "Povezivanje na Serverless PostgreSQL...",
    emptyState: "Nema provjerenih resursa za odabrane filtere.",
    footerNote:
      "Izgrađeno na AWS Amplify Gen 3. Pregledanje je 100% anonimno; objavljivanje zahtijeva prijavu.",
  },
  bn: {
    skipToContent: "মূল বিষয়বস্তুতে যান",
    tagline: "গোপনীয় · বহুভাষিক · যাচাইকৃত স্থানীয় সহায়তা",
    heroTitle: "কোথা থেকে শুরু করব? বিনামূল্যে, যাচাইকৃত স্থানীয় সহায়তা — লগইন ছাড়াই।",
    heroSubtitle:
      "নতুন অভিবাসী, বিনামূল্যে খাবার, আসক্তি নিরাময়, জরুরি আশ্রয়, ফ্রি ক্লিনিক এবং আইনি সহায়তার জন্য মেট্রো ডেট্রয়েটের সহজ ও যাচাইকৃত নির্দেশিকা।",
    anonymousBadge: "১০০% গোপনীয়",
    freeBadge: "৫টি ভাষা",
    quickExit: "দ্রুত বের হন",
    navHub: "হোম",
    navSearch: "খুঁজুন",
    navSubmit: "পোস্ট",
    navVerify: "যাচাই",
    navSources: "উৎস",
    filterEvents: "এই সপ্তাহের ইভেন্ট",
    popUpBadge: "পপ-আপ ইভেন্ট",
    crisisHeading: "এখনই জরুরি সহায়তা প্রয়োজন?",
    crisisUrgentHeading: "তাৎক্ষণিক ২৪/৭ জরুরি ও সংকট সহায়তা",
    crisisSubtext: "বিনামূল্যে ও গোপনীয় — কোনো অ্যাকাউন্ট বা পরিচয়পত্র লাগবে না।",
    crisisMoreLines: "সব ২৪/৭ হেল্পলাইন",
    crisisHideLines: "লুকান",
    crisis988Short: "৯৮৮ ক্রাইসিস",
    crisisContacts: [
      { id: "911", label: "911", tel: "911", desc: "তাৎক্ষণিক বিপদ বা ওভারডোজ জরুরি অবস্থা" },
      { id: "988", label: "988 ক্রাইসিস লাইফলাইন", tel: "988", desc: "২৪/৭ কল বা টেক্সট — বিনামূল্যে ও গোপনীয়" },
      { id: "samhsa", label: "SAMHSA: 1-800-662-4357", tel: "18006624357", desc: "২৪/৭ আসক্তি ও মানসিক স্বাস্থ্য রেফারেল" },
      { id: "dv", label: "পারিবারিক সহিংসতা: 1-800-799-7233", tel: "18007997233", desc: "২৪/৭ গোপনীয় নিরাপত্তা সহায়তা" },
    ],
    universalSearchLabel: "সব সেবা, গাইড, জিপ কোড এবং ৫টি ভাষায় সার্বজনীন অনুসন্ধান",
    universalSearchPlaceholder: "যেকোনো কিছু খুঁজুন: খাবার, 48120, নারকান, Dearborn, আশ্রয়...",
    universalSearchSearching: "৫টি ভাষায় যাচাইকৃত তালিকা অনুসন্ধান হচ্ছে...",
    universalSearchEmpty: "কোনো মিল পাওয়া যায়নি — খাবার, আশ্রয় বা 48120 লিখে চেষ্টা করুন।",
    universalSearchClear: "খোঁজা মুছুন",
    searchGroupPaths: "ধাপে ধাপে শুরুর গাইড",
    searchGroupServices: "যাচাইকৃত স্থানীয় সেবা",
    searchGroupLocations: "শহর ও জিপ কোড",
    quickSearchesLabel: "দ্রুত খুঁজুন:",
    quickSearches: ["খাবার", "48120", "No ID", "নারকান", "আশ্রয়", "ক্লিনিক"],
    starterPathsTitle: "ধাপে ধাপে শুরুর পথনির্দেশ",
    starterPathsSubtitle: "আপনার পরিস্থিতি বেছে নিন এবং ৩ ধাপের সহজ তালিকা দেখুন।",
    printChecklist: "গাইড প্রিন্ট করুন",
    directoryTitle: "মেট্রো ডেট্রয়েটের যাচাইকৃত তালিকা",
    listView: "তালিকা",
    mapView: "মানচিত্র",
    detailsLabel: "বিস্তারিত",
    showMorePrefix: "সব দেখুন",
    allCounties: "সব কাউন্টি",
    allCategories: "সব সহায়তা",
    filterNoId: "আইডি লাগে না",
    filterWalkIn: "সরাসরি প্রবেশ",
    filterFree: "১০০% বিনামূল্যে",
    clearFilters: "ফিল্টার মুছুন",
    categories: {
      newcomer: "দেশে নতুন",
      food: "খাবার ও প্যান্ট্রি",
      addiction: "আসক্তি ও নিরাময়",
      housing: "আশ্রয় ও আবাসন",
      health: "বিনামূল্যে চিকিৎসা",
      legal: "আইনি সহায়তা",
    },
    noIdBadge: "আইডি লাগে না",
    walkInBadge: "সরাসরি প্রবেশ",
    freeResourceBadge: "বিনামূল্যে",
    confidentialNote: "গোপনীয় অবস্থান বা ফোন সেবা — ঠিকানা ফোনে ব্যক্তিগতভাবে জানানো হয়",
    showSteps: "সাথে যা আনবেন ও ৩ ধাপ",
    hideSteps: "ধাপ লুকান",
    whatToBring: "সাথে যা আনবেন",
    howToStart: "কীভাবে শুরু করবেন",
    hoursLabel: "সময়সূচি",
    callAction: "কল করুন",
    directionsAction: "ম্যাপ",
    officialSource: "অফিশিয়াল উৎস",
    shareAction: "শেয়ার",
    copiedNotice: "কপি হয়েছে!",
    flagOutdated: "পুরোনো তথ্য জানান",
    flaggedThanks: "যাচাইয়ের জন্য পাঠানো হয়েছে — ধন্যবাদ।",
    verifiedLabel: "যাচাইকৃত",
    loadingDb: "সার্ভারলেস PostgreSQL-এ সংযুক্ত হচ্ছে...",
    emptyState: "বর্তমান ফিল্টারে কোনো যাচাইকৃত সেবা পাওয়া যায়নি।",
    footerNote:
      "AWS Amplify Gen 3 দিয়ে নির্মিত। দেখা ১০০% গোপনীয়; নতুন তথ্য পোস্ট করতে লগইন প্রয়োজন।",
  },
};
