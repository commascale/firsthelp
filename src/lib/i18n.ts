import type { CategoryCode, LangCode } from "./config";

export interface UIStrings {
  skipToContent: string;
  tagline: string;
  heroTitle: string;
  heroSubtitle: string;
  anonymousBadge: string;
  freeBadge: string;
  navHub: string;
  navSubmit: string;
  navVerify: string;
  crisisHeading: string;
  crisisUrgentHeading: string;
  crisisSubtext: string;
  starterPathsTitle: string;
  starterPathsSubtitle: string;
  printChecklist: string;
  directoryTitle: string;
  searchLabel: string;
  searchPlaceholder: string;
  allCounties: string;
  allCategories: string;
  filterNoId: string;
  filterWalkIn: string;
  filterFree: string;
  categories: Record<CategoryCode, string>;
  noIdBadge: string;
  walkInBadge: string;
  freeResourceBadge: string;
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
      "Plain-language guides and verified Metro Detroit services for newcomers, free food drives, addiction recovery, shelter, and legal aid.",
    anonymousBadge: "100% Anonymous — No Account Needed",
    freeBadge: "Cached in 5 Languages",
    navHub: "Help Hub",
    navSubmit: "Submit a Flyer / Link",
    navVerify: "Verifier Portal",
    crisisHeading: "Need urgent crisis support right now?",
    crisisUrgentHeading: "Immediate 24/7 Emergency & Crisis Support",
    crisisSubtext: "Free, confidential, available right now — no account or ID needed.",
    starterPathsTitle: "Guided Starter Paths",
    starterPathsSubtitle: "Pick your situation for a clear 3-step roadmap you can also print.",
    printChecklist: "Print / Save Offline",
    directoryTitle: "Verified Metro Detroit Directory",
    searchLabel: "Search resources by need, city, or organization",
    searchPlaceholder: "Try: food, Dearborn, Narcan, eviction, ESL...",
    allCounties: "All Counties",
    allCategories: "All Needs",
    filterNoId: "No ID Needed",
    filterWalkIn: "Walk-In",
    filterFree: "100% Free",
    categories: {
      newcomer: "New to the Country",
      food: "Food & Pantries",
      addiction: "Addiction & Recovery",
      housing: "Shelter & Housing",
      legal: "Legal Aid",
      health: "Free Health",
    },
    noIdBadge: "No ID Needed",
    walkInBadge: "Walk-In",
    freeResourceBadge: "Free",
    whatToBring: "What to bring",
    howToStart: "How to start",
    hoursLabel: "Hours",
    callAction: "Call",
    directionsAction: "Directions",
    officialSource: "Official Source",
    shareAction: "Copy Info",
    copiedNotice: "Copied!",
    flagOutdated: "Flag Outdated",
    flaggedThanks: "Flagged for verifier review — thank you.",
    verifiedLabel: "Last verified",
    loadingDb: "Connecting to Serverless PostgreSQL (waking if idle)...",
    emptyState: "No verified resources match your current filters. Try clearing one filter.",
    footerNote:
      "Built on AWS Amplify Gen 3 (Serverless PostgreSQL 17 + Better Auth + RLS). Help-seekers never need an account.",
  },
  ar: {
    skipToContent: "انتقل إلى المحتوى الرئيسي",
    tagline: "مجهول الهوية · متعدد اللغات · مساعدة محلية موثّقة",
    heroTitle: "من أين أبدأ؟ مساعدة محلية مجانية وموثّقة — دون تسجيل دخول.",
    heroSubtitle:
      "أدلة بلغة بسيطة وخدمات موثّقة في ديترويت الكبرى للقادمين الجدد، وتوزيع الطعام المجاني، والتعافي من الإدمان، والمأوى، والمساعدة القانونية.",
    anonymousBadge: "مجهول تماماً — لا يلزم حساب",
    freeBadge: "متوفر بـ 5 لغات فوراً",
    navHub: "مركز المساعدة",
    navSubmit: "أضف منشوراً أو رابطاً",
    navVerify: "بوابة الموثّقين",
    crisisHeading: "هل تحتاج إلى مساعدة طارئة الآن؟",
    crisisUrgentHeading: "دعم الطوارئ والأزمات الفوري على مدار الساعة 24/7",
    crisisSubtext: "مجاني وسري ومتاح فوراً — دون حساب أو هوية.",
    starterPathsTitle: "مسارات البداية الموجّهة",
    starterPathsSubtitle: "اختر وضعك للحصول على خطة واضحة من 3 خطوات قابلة للطباعة.",
    printChecklist: "طباعة / حفظ بدون إنترنت",
    directoryTitle: "دليل ديترويت الكبرى الموثّق",
    searchLabel: "ابحث حسب الحاجة أو المدينة أو المؤسسة",
    searchPlaceholder: "جرّب: طعام، ديربورن، مأوى، إخلاء...",
    allCounties: "جميع المقاطعات",
    allCategories: "جميع الاحتياجات",
    filterNoId: "بدون هوية",
    filterWalkIn: "حضور مباشر",
    filterFree: "مجاني 100%",
    categories: {
      newcomer: "جديد في البلاد",
      food: "طعام ومخازن غذائية",
      addiction: "التعافي من الإدمان",
      housing: "المأوى والسكن",
      legal: "مساعدة قانونية",
      health: "رعاية صحية مجانية",
    },
    noIdBadge: "بدون هوية",
    walkInBadge: "حضور مباشر",
    freeResourceBadge: "مجاني",
    whatToBring: "ماذا تحضر معك",
    howToStart: "كيف تبدأ",
    hoursLabel: "ساعات العمل",
    callAction: "اتصال",
    directionsAction: "الاتجاهات",
    officialSource: "المصدر الرسمي",
    shareAction: "نسخ المعلومات",
    copiedNotice: "تم النسخ!",
    flagOutdated: "إبلاغ عن تحديث قديم",
    flaggedThanks: "تم إرسال البلاغ للمراجعة — شكراً لك.",
    verifiedLabel: "آخر تحقق",
    loadingDb: "جارٍ الاتصال بقاعدة البيانات...",
    emptyState: "لا توجد خدمات مطابقة لخيارات البحث الحالية.",
    footerNote:
      "مبني على AWS Amplify Gen 3 (Serverless PostgreSQL 17 + Better Auth). لا يحتاج طالبو المساعدة إلى إنشاء حساب أبداً.",
  },
  es: {
    skipToContent: "Ir al contenido principal",
    tagline: "Anónimo · Multilingüe · Ayuda Local Verificada",
    heroTitle: "¿Por dónde empiezo? Ayuda local gratuita y verificada — sin crear cuenta.",
    heroSubtitle:
      "Guías claras y servicios verificados en Metro Detroit para recién llegados, alimentos gratis, recuperación de adicciones, refugio y ayuda legal.",
    anonymousBadge: "100% Anónimo — Sin Cuenta",
    freeBadge: "Disponible en 5 Idiomas",
    navHub: "Centro de Ayuda",
    navSubmit: "Enviar Volante / Enlace",
    navVerify: "Portal de Verificadores",
    crisisHeading: "¿Necesita ayuda urgente en este momento?",
    crisisUrgentHeading: "Apoyo Inmediato de Emergencia y Crisis 24/7",
    crisisSubtext: "Gratis, confidencial y disponible ahora — sin cuenta ni identificación.",
    starterPathsTitle: "Guías Paso a Paso",
    starterPathsSubtitle: "Elija su situación para ver 3 pasos claros que también puede imprimir.",
    printChecklist: "Imprimir / Guardar sin Conexión",
    directoryTitle: "Directorio Verificado de Metro Detroit",
    searchLabel: "Buscar por necesidad, ciudad u organización",
    searchPlaceholder: "Ej.: alimentos, Dearborn, Narcan, desalojo...",
    allCounties: "Todos los Condados",
    allCategories: "Todas las Necesidades",
    filterNoId: "Sin Identificación",
    filterWalkIn: "Sin Cita",
    filterFree: "100% Gratis",
    categories: {
      newcomer: "Recién Llegado",
      food: "Alimentos",
      addiction: "Adicciones y Recuperación",
      housing: "Refugio y Vivienda",
      legal: "Ayuda Legal",
      health: "Salud Gratuita",
    },
    noIdBadge: "Sin ID",
    walkInBadge: "Sin Cita",
    freeResourceBadge: "Gratis",
    whatToBring: "Qué llevar",
    howToStart: "Cómo empezar",
    hoursLabel: "Horario",
    callAction: "Llamar",
    directionsAction: "Cómo llegar",
    officialSource: "Fuente Oficial",
    shareAction: "Copiar Datos",
    copiedNotice: "¡Copiado!",
    flagOutdated: "Reportar Desactualizado",
    flaggedThanks: "Enviado a revisión — gracias.",
    verifiedLabel: "Última verificación",
    loadingDb: "Conectando con Serverless PostgreSQL...",
    emptyState: "No hay recursos verificados con esos filtros.",
    footerNote:
      "Construido con AWS Amplify Gen 3 (Serverless PostgreSQL 17 + Better Auth). Quienes buscan ayuda nunca necesitan cuenta.",
  },
  bs: {
    skipToContent: "Preskoči na glavni sadržaj",
    tagline: "Anonimno · Višejezično · Provjerena Lokalna Pomoć",
    heroTitle: "Odakle da počnem? Besplatna, provjerena lokalna pomoć — bez prijave.",
    heroSubtitle:
      "Jednostavni vodiči i provjerene organizacije u Metro Detroitu za nove stanovnike, besplatnu hranu, oporavak od ovisnosti, sklonište i pravnu pomoć.",
    anonymousBadge: "100% Anonimno — Bez Naloga",
    freeBadge: "Dostupno na 5 Jezika",
    navHub: "Centar Pomoći",
    navSubmit: "Pošalji Letak / Link",
    navVerify: "Portal za Verifikatore",
    crisisHeading: "Treba li vam hitna podrška odmah?",
    crisisUrgentHeading: "Hitna 24/7 Pomoć i Krizna Podrška",
    crisisSubtext: "Besplatno, povjerljivo i dostupno odmah — bez naloga i lične karte.",
    starterPathsTitle: "Vodiči za Prve Korake",
    starterPathsSubtitle: "Odaberite situaciju za jasan plan u 3 koraka koji možete i isprintati.",
    printChecklist: "Isprintaj / Sačuvaj Offline",
    directoryTitle: "Provjereni Imenik za Metro Detroit",
    searchLabel: "Pretražite po potrebi, gradu ili organizaciji",
    searchPlaceholder: "Probajte: hrana, Dearborn, Narcan, sklonište...",
    allCounties: "Svi Okruzi",
    allCategories: "Sve Potrebe",
    filterNoId: "Bez Lične Karte",
    filterWalkIn: "Bez Najave",
    filterFree: "100% Besplatno",
    categories: {
      newcomer: "Novi u Državi",
      food: "Hrana i Paketi",
      addiction: "Oporavak od Ovisnosti",
      housing: "Sklonište i Stanovanje",
      legal: "Pravna Pomoć",
      health: "Besplatno Zdravstvo",
    },
    noIdBadge: "Bez Lične",
    walkInBadge: "Bez Najave",
    freeResourceBadge: "Besplatno",
    whatToBring: "Šta ponijeti",
    howToStart: "Kako početi",
    hoursLabel: "Radno vrijeme",
    callAction: "Nazovi",
    directionsAction: "Upute",
    officialSource: "Zvanični Izvor",
    shareAction: "Kopiraj Info",
    copiedNotice: "Kopirano!",
    flagOutdated: "Prijavi Zastarjelo",
    flaggedThanks: "Prijavljeno na provjeru — hvala.",
    verifiedLabel: "Zadnja provjera",
    loadingDb: "Povezivanje na Serverless PostgreSQL...",
    emptyState: "Nema provjerenih resursa za odabrane filtere.",
    footerNote:
      "Izgrađeno na AWS Amplify Gen 3 (Serverless PostgreSQL 17 + Better Auth). Tražioci pomoći nikad ne trebaju nalog.",
  },
  bn: {
    skipToContent: "মূল বিষয়বস্তুতে যান",
    tagline: "গোপনীয় · বহুভাষিক · যাচাইকৃত স্থানীয় সহায়তা",
    heroTitle: "কোথা থেকে শুরু করব? বিনামূল্যে, যাচাইকৃত স্থানীয় সহায়তা — লগইন ছাড়াই।",
    heroSubtitle:
      "নতুন অভিবাসী, বিনামূল্যে খাবার, আসক্তি নিরাময়, জরুরি আশ্রয় এবং আইনি সহায়তার জন্য মেট্রো ডেট্রয়েটের সহজ ও যাচাইকৃত নির্দেশিকা।",
    anonymousBadge: "১০০% গোপনীয় — অ্যাকাউন্ট লাগে না",
    freeBadge: "৫টি ভাষায় তাৎক্ষণিক",
    navHub: "সহায়তা কেন্দ্র",
    navSubmit: "ফ্লায়ার / লিংক জমা দিন",
    navVerify: "ভেরিফায়ার পোর্টাল",
    crisisHeading: "এখনই জরুরি সহায়তা প্রয়োজন?",
    crisisUrgentHeading: "তাৎক্ষণিক ২৪/৭ জরুরি ও সংকট সহায়তা",
    crisisSubtext: "বিনামূল্যে ও গোপনীয় — কোনো অ্যাকাউন্ট বা পরিচয়পত্র লাগবে না।",
    starterPathsTitle: "ধাপে ধাপে শুরুর পথনির্দেশ",
    starterPathsSubtitle: "আপনার পরিস্থিতি বেছে নিন এবং ৩ ধাপের সহজ তালিকা দেখুন বা প্রিন্ট করুন।",
    printChecklist: "প্রিন্ট / অফলাইনে সংরক্ষণ",
    directoryTitle: "মেট্রো ডেট্রয়েটের যাচাইকৃত তালিকা",
    searchLabel: "প্রয়োজন, শহর বা সংস্থা অনুযায়ী খুঁজুন",
    searchPlaceholder: "লিখুন: খাবার, Dearborn, নারকান, আশ্রয়...",
    allCounties: "সব কাউন্টি",
    allCategories: "সব সহায়তা",
    filterNoId: "পরিচয়পত্র লাগবে না",
    filterWalkIn: "সরাসরি যাওয়া যায়",
    filterFree: "১০০% বিনামূল্যে",
    categories: {
      newcomer: "দেশে নতুন",
      food: "খাবার ও প্যান্ট্রি",
      addiction: "আসক্তি ও নিরাময়",
      housing: "আশ্রয় ও আবাসন",
      legal: "আইনি সহায়তা",
      health: "বিনামূল্যে চিকিৎসা",
    },
    noIdBadge: "আইডি লাগবে না",
    walkInBadge: "সরাসরি প্রবেশ",
    freeResourceBadge: "বিনামূল্যে",
    whatToBring: "সাথে যা আনবেন",
    howToStart: "কীভাবে শুরু করবেন",
    hoursLabel: "সময়সূচি",
    callAction: "কল করুন",
    directionsAction: "দিকনির্দেশনা",
    officialSource: "অফিশিয়াল উৎস",
    shareAction: "তথ্য কপি করুন",
    copiedNotice: "কপি হয়েছে!",
    flagOutdated: "পুরোনো তথ্য জানান",
    flaggedThanks: "যাচাইয়ের জন্য পাঠানো হয়েছে — ধন্যবাদ।",
    verifiedLabel: "সর্বশেষ যাচাই",
    loadingDb: "সার্ভারলেস PostgreSQL-এ সংযুক্ত হচ্ছে...",
    emptyState: "বর্তমান ফিল্টারে কোনো যাচাইকৃত সেবা পাওয়া যায়নি।",
    footerNote:
      "AWS Amplify Gen 3 (Serverless PostgreSQL 17 + Better Auth) দিয়ে নির্মিত। সাহায্যপ্রার্থীদের কোনো অ্যাকাউন্ট লাগে না।",
  },
};
