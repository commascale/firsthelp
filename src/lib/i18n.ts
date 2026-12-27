import type { CategoryCode, LangCode } from "./config";

export interface LocalizedEmergencyContact {
  id: string;
  label: string;
  tel: string;
  desc: string;
}

export interface UIStrings {
  skipToContent: string;
  heroTitle: string;
  heroSubtitle: string;
  quickExit: string;
  navHub: string;
  navSearch: string;
  navVolunteer: string;
  navSubmit: string;
  navVerify: string;
  navSources: string;
  filterEvents: string;
  filterOpenNow: string;
  nearMeAction: string;
  nearMeActive: string;
  nearMeLocating: string;
  milesAway: string;
  openNowLabel: string;
  popUpBadge: string;
  calendarView: string;
  saveAction: string;
  savedAction: string;
  savedPlanSuffix: string;
  copyForSms: string;
  printOnePagePlan: string;
  clearLabel: string;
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
  listenAction: string;
  stopListeningAction: string;
  saveOfflineAction: string;
  savedOfflineLabel: string;
  copiedNotice: string;
  flagOutdated: string;
  flaggedThanks: string;
  recentlyReportedNotice: string;
  verifiedLabel: string;
  emptyState: string;
  footerNote: string;
}

export const UI_STRINGS: Record<LangCode, UIStrings> = {
  en: {
    skipToContent: "Skip to main content",
    heroTitle: "Free, verified local help near you",
    heroSubtitle:
      "No login or ID needed to browse. Search in English, Arabic, Spanish, Bosnian, or Bengali.",
    quickExit: "Quick Exit",
    navHub: "Hub",
    navSearch: "Search",
    navVolunteer: "Volunteer",
    navSubmit: "Post",
    navVerify: "Verify",
    navSources: "Sources",
    filterEvents: "Pop-Ups This Week",
    filterOpenNow: "Open Now",
    nearMeAction: "Near Me",
    nearMeActive: "Sorted by distance",
    nearMeLocating: "Locating...",
    milesAway: "mi away",
    openNowLabel: "Open now",
    popUpBadge: "Pop-Up Event",
    calendarView: "Calendar",
    saveAction: "Save",
    savedAction: "Saved",
    savedPlanSuffix: "saved in My Help Plan (private to this device)",
    copyForSms: "Copy for SMS / WhatsApp",
    printOnePagePlan: "Print 1-page plan",
    clearLabel: "Clear",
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
    universalSearchPlaceholder: "Search any US city, county, ZIP, or need: food, shelter, clinic, طعام...",
    universalSearchSearching: "Searching verified directory across all 50 states & 5 languages...",
    universalSearchEmpty: "No exact matches yet — try a city, county, 5-digit ZIP, or need like food or shelter.",
    universalSearchClear: "Clear search",
    searchGroupPaths: "Guided Starter Paths",
    searchGroupServices: "Verified Local Services",
    searchGroupLocations: "Cities & ZIP Codes",
    quickSearchesLabel: "Popular:",
    quickSearches: ["Free food", "Shelter", "Free clinic", "Legal aid", "No ID", "Narcan"],
    starterPathsTitle: "Start by situation",
    printChecklist: "Print Guide",
    directoryTitle: "Verified Local Directory",
    listView: "List",
    mapView: "Map",
    detailsLabel: "Details",
    showMorePrefix: "Show all",
    allCounties: "Location",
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
    listenAction: "Listen",
    stopListeningAction: "Stop audio",
    saveOfflineAction: "Save offline",
    savedOfflineLabel: "Saved offline",
    copiedNotice: "Copied!",
    flagOutdated: "Report",
    flaggedThanks: "Report submitted — thank you.",
    recentlyReportedNotice: "Hours or details recently reported — call ahead to confirm.",
    verifiedLabel: "Verified",
    emptyState: "No verified resources match these filters. Try resetting filters or searching broadly.",
    footerNote:
      "Free, anonymous community help directory. Browsing requires no account.",
  },
  ar: {
    skipToContent: "انتقل إلى المحتوى الرئيسي",
    heroTitle: "مساعدة محلية مجانية وموثّقة بالقرب منك",
    heroSubtitle:
      "دون تسجيل دخول أو هوية للتصفح. ابحث بالعربية أو الإنجليزية أو الإسبانية أو البوسنية أو البنغالية.",
    quickExit: "خروج سريع",
    navHub: "الرئيسية",
    navSearch: "بحث",
    navVolunteer: "تطوّع",
    navSubmit: "نشر",
    navVerify: "تحقق",
    navSources: "المصادر",
    filterEvents: "فعاليات هذا الأسبوع",
    filterOpenNow: "مفتوح الآن",
    nearMeAction: "بالقرب مني",
    nearMeActive: "الأقرب إليك",
    nearMeLocating: "تحديد الموقع...",
    milesAway: "ميل",
    openNowLabel: "مفتوح الآن",
    popUpBadge: "فعالية مؤقتة",
    calendarView: "التقويم",
    saveAction: "حفظ",
    savedAction: "محفوظ",
    savedPlanSuffix: "محفوظ في خطتي الخاصة (على هذا الجهاز فقط)",
    copyForSms: "نسخ للرسائل / واتساب",
    printOnePagePlan: "طباعة خطة صفحة واحدة",
    clearLabel: "مسح",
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
    universalSearchPlaceholder: "ابحث بأي مدينة أو مقاطعة أو رمز بريدي أو حاجة: طعام، مأوى، عيادة...",
    universalSearchSearching: "جارٍ البحث الشامل في جميع الولايات واللغات الخمس...",
    universalSearchEmpty: "لا توجد نتائج مطابقة بعد — جرّب اسم مدينة أو رمزاً بريدياً أو كلمة مثل طعام أو مأوى.",
    universalSearchClear: "مسح البحث",
    searchGroupPaths: "مسارات البداية الموجّهة",
    searchGroupServices: "الخدمات المحلية الموثّقة",
    searchGroupLocations: "المدن والرموز البريدية",
    quickSearchesLabel: "بحث سريع:",
    quickSearches: ["طعام", "مأوى", "عيادة", "مساعدة قانونية", "بدون هوية", "ناركان"],
    starterPathsTitle: "مسارات البداية الموجّهة",
    printChecklist: "طباعة الدليل",
    directoryTitle: "دليل الخدمات المحلية الموثّقة",
    listView: "قائمة",
    mapView: "خريطة",
    detailsLabel: "التفاصيل",
    showMorePrefix: "عرض الكل",
    allCounties: "الموقع",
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
    listenAction: "استماع",
    stopListeningAction: "إيقاف الصوت",
    saveOfflineAction: "حفظ بلا إنترنت",
    savedOfflineLabel: "محفوظ بلا إنترنت",
    copiedNotice: "تم النسخ!",
    flagOutdated: "إبلاغ",
    flaggedThanks: "تم إرسال البلاغ للمراجعة — شكراً لك.",
    recentlyReportedNotice: "تم الإبلاغ مؤخراً عن تغيير في الساعات — يُرجى الاتصال للتأكد.",
    verifiedLabel: "آخر تحقق",
    emptyState: "لا توجد خدمات مطابقة لخيارات البحث الحالية.",
    footerNote:
      "دليل مساعدة محلي مجاني ومجهول الهوية. التصفح لا يتطلب حساباً.",
  },
  es: {
    skipToContent: "Ir al contenido principal",
    heroTitle: "Ayuda local gratuita y verificada cerca de ti",
    heroSubtitle:
      "Sin cuenta ni identificación para buscar. Disponible en 5 idiomas.",
    quickExit: "Salida Rápida",
    navHub: "Inicio",
    navSearch: "Buscar",
    navVolunteer: "Voluntariado",
    navSubmit: "Publicar",
    navVerify: "Verificar",
    navSources: "Fuentes",
    filterEvents: "Eventos Esta Semana",
    filterOpenNow: "Abierto Ahora",
    nearMeAction: "Cerca de Mí",
    nearMeActive: "Más cercanos",
    nearMeLocating: "Ubicando...",
    milesAway: "mi",
    openNowLabel: "Abierto ahora",
    popUpBadge: "Evento Temporal",
    calendarView: "Calendario",
    saveAction: "Guardar",
    savedAction: "Guardado",
    savedPlanSuffix: "en Mi Plan de Ayuda (privado en este dispositivo)",
    copyForSms: "Copiar para SMS / WhatsApp",
    printOnePagePlan: "Imprimir plan de 1 página",
    clearLabel: "Borrar",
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
    universalSearchPlaceholder: "Busque ciudad, condado, código postal o ayuda: alimentos, refugio, clínica...",
    universalSearchSearching: "Buscando en los 50 estados y 5 idiomas...",
    universalSearchEmpty: "Sin coincidencias — pruebe una ciudad, condado, código postal o alimentos.",
    universalSearchClear: "Borrar búsqueda",
    searchGroupPaths: "Guías Paso a Paso",
    searchGroupServices: "Servicios Locales Verificados",
    searchGroupLocations: "Ciudades y Códigos Postales",
    quickSearchesLabel: "Búsqueda rápida:",
    quickSearches: ["Alimentos", "Refugio", "Clínica", "Ayuda legal", "Sin ID", "Narcan"],
    starterPathsTitle: "Guías Paso a Paso",
    printChecklist: "Imprimir Guía",
    directoryTitle: "Directorio Local Verificado",
    listView: "Lista",
    mapView: "Mapa",
    detailsLabel: "Detalles",
    showMorePrefix: "Ver todos",
    allCounties: "Ubicación",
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
    listenAction: "Escuchar",
    stopListeningAction: "Detener audio",
    saveOfflineAction: "Guardar sin conexión",
    savedOfflineLabel: "Guardado sin conexión",
    copiedNotice: "¡Copiado!",
    flagOutdated: "Reportar",
    flaggedThanks: "Reporte enviado — gracias.",
    recentlyReportedNotice: "Horario reportado recientemente — llame antes de ir.",
    verifiedLabel: "Verificado",
    emptyState: "No hay recursos verificados con esos filtros.",
    footerNote:
      "Directorio gratuito y anónimo de ayuda local. Navegar no requiere cuenta.",
  },
  bs: {
    skipToContent: "Preskoči na glavni sadržaj",
    heroTitle: "Besplatna, provjerena lokalna pomoć u vašoj blizini",
    heroSubtitle:
      "Bez prijave i dokumenata za pretragu. Dostupno na 5 jezika.",
    quickExit: "Brzi Izlaz",
    navHub: "Početna",
    navSearch: "Pretraga",
    navVolunteer: "Volontiraj",
    navSubmit: "Objavi",
    navVerify: "Provjera",
    navSources: "Izvori",
    filterEvents: "Događaji Ove Sedmice",
    filterOpenNow: "Otvoreno Sada",
    nearMeAction: "U blizini",
    nearMeActive: "Najbliže vama",
    nearMeLocating: "Lociranje...",
    milesAway: "mi",
    openNowLabel: "Otvoreno sada",
    popUpBadge: "Privremeni Događaj",
    calendarView: "Kalendar",
    saveAction: "Sačuvaj",
    savedAction: "Sačuvano",
    savedPlanSuffix: "sačuvano u Mom Planu (privatno na ovom uređaju)",
    copyForSms: "Kopiraj za SMS / WhatsApp",
    printOnePagePlan: "Isprintaj plan (1 str.)",
    clearLabel: "Očisti",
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
    universalSearchPlaceholder: "Pretražite grad, okrug, poštanski broj ili pomoć: hrana, sklonište, klinika...",
    universalSearchSearching: "Pretraživanje imenika širom SAD-a na 5 jezika...",
    universalSearchEmpty: "Nema tačnih rezultata — probajte grad, poštanski broj, hrana ili sklonište.",
    universalSearchClear: "Očisti pretragu",
    searchGroupPaths: "Vodiči za Prve Korake",
    searchGroupServices: "Provjerene Lokalne Usluge",
    searchGroupLocations: "Gradovi i Poštanski Brojevi",
    quickSearchesLabel: "Brza pretraga:",
    quickSearches: ["Hrana", "Sklonište", "Klinika", "Pravna pomoć", "Bez lične", "Narcan"],
    starterPathsTitle: "Vodiči za Prve Korake",
    printChecklist: "Isprintaj Vodič",
    directoryTitle: "Provjereni Lokalni Imenik",
    listView: "Lista",
    mapView: "Mapa",
    detailsLabel: "Detalji",
    showMorePrefix: "Prikaži sve",
    allCounties: "Lokacija",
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
    listenAction: "Slušaj",
    stopListeningAction: "Zaustavi zvuk",
    saveOfflineAction: "Sačuvaj offline",
    savedOfflineLabel: "Sačuvano offline",
    copiedNotice: "Kopirano!",
    flagOutdated: "Prijavi",
    flaggedThanks: "Prijava poslana — hvala.",
    recentlyReportedNotice: "Radno vrijeme nedavno prijavljeno — pozovite prije dolaska.",
    verifiedLabel: "Provjereno",
    emptyState: "Nema provjerenih resursa za odabrane filtere.",
    footerNote:
      "Besplatan i anoniman imenik lokalne pomoći. Pregledanje ne zahtijeva nalog.",
  },
  bn: {
    skipToContent: "মূল বিষয়বস্তুতে যান",
    heroTitle: "আপনার কাছাকাছি বিনামূল্যে, যাচাইকৃত স্থানীয় সহায়তা",
    heroSubtitle:
      "খুঁজতে কোনো লগইন বা পরিচয়পত্র লাগবে না। ৫টি ভাষায় উপলব্ধ।",
    quickExit: "দ্রুত বের হন",
    navHub: "হোম",
    navSearch: "খুঁজুন",
    navVolunteer: "স্বেচ্ছাসেবক",
    navSubmit: "পোস্ট",
    navVerify: "যাচাই",
    navSources: "উৎস",
    filterEvents: "এই সপ্তাহের ইভেন্ট",
    filterOpenNow: "এখন খোলা",
    nearMeAction: "আমার কাছে",
    nearMeActive: "সবচেয়ে কাছের",
    nearMeLocating: "অবস্থান খুঁজছে...",
    milesAway: "মাইল",
    openNowLabel: "এখন খোলা",
    popUpBadge: "পপ-আপ ইভেন্ট",
    calendarView: "ক্যালেন্ডার",
    saveAction: "সংরক্ষণ",
    savedAction: "সংরক্ষিত",
    savedPlanSuffix: "আমার সহায়তা পরিকল্পনায় সংরক্ষিত (শুধু এই ডিভাইসে)",
    copyForSms: "SMS / WhatsApp-এর জন্য কপি",
    printOnePagePlan: "১-পৃষ্ঠার পরিকল্পনা প্রিন্ট",
    clearLabel: "মুছুন",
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
    universalSearchPlaceholder: "যেকোনো শহর, কাউন্টি, জিপ কোড বা সহায়তা খুঁজুন: খাবার, আশ্রয়, ক্লিনিক...",
    universalSearchSearching: "৫০টি অঙ্গরাজ্য ও ৫টি ভাষায় অনুসন্ধান হচ্ছে...",
    universalSearchEmpty: "কোনো মিল পাওয়া যায়নি — শহর, জিপ কোড, খাবার বা আশ্রয় লিখে চেষ্টা করুন।",
    universalSearchClear: "খোঁজা মুছুন",
    searchGroupPaths: "ধাপে ধাপে শুরুর গাইড",
    searchGroupServices: "যাচাইকৃত স্থানীয় সেবা",
    searchGroupLocations: "শহর ও জিপ কোড",
    quickSearchesLabel: "দ্রুত খুঁজুন:",
    quickSearches: ["খাবার", "আশ্রয়", "ক্লিনিক", "আইনি সহায়তা", "আইডি লাগে না", "নারকান"],
    starterPathsTitle: "ধাপে ধাপে শুরুর পথনির্দেশ",
    printChecklist: "গাইড প্রিন্ট করুন",
    directoryTitle: "যাচাইকৃত স্থানীয় তালিকা",
    listView: "তালিকা",
    mapView: "মানচিত্র",
    detailsLabel: "বিস্তারিত",
    showMorePrefix: "সব দেখুন",
    allCounties: "অবস্থান",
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
    listenAction: "শুনুন",
    stopListeningAction: "থামান",
    saveOfflineAction: "অফলাইনে সংরক্ষণ",
    savedOfflineLabel: "অফলাইনে সংরক্ষিত",
    copiedNotice: "কপি হয়েছে!",
    flagOutdated: "রিপোর্ট",
    flaggedThanks: "রিপোর্ট পাঠানো হয়েছে — ধন্যবাদ।",
    recentlyReportedNotice: "সময়সূচি পরিবর্তনের রিপোর্ট এসেছে — যাওয়ার আগে কল করে নিশ্চিত হন।",
    verifiedLabel: "যাচাইকৃত",
    emptyState: "বর্তমান ফিল্টারে কোনো যাচাইকৃত সেবা পাওয়া যায়নি।",
    footerNote:
      "বিনামূল্যে ও গোপনীয় স্থানীয় সহায়তা তালিকা। দেখতে কোনো অ্যাকাউন্ট লাগবে না।",
  },
};
