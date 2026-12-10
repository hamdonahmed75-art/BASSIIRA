import { LanguageOption, SupportedLanguage } from '../types';

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  {
    code: 'darija',
    nativeName: 'الدارجة المغربية',
    englishName: 'Moroccan Darija',
    subtitle: 'شرح مبسط بالدارجة المغربية باش تفهم كل بند بسهولة',
    dir: 'rtl',
  },
  {
    code: 'ar',
    nativeName: 'العربية',
    englishName: 'Arabic',
    subtitle: 'واجهة عربية وتحليل واضح بالعربية الفصحى المبسطة',
    dir: 'rtl',
  },
  {
    code: 'fr',
    nativeName: 'Français',
    englishName: 'French',
    subtitle: 'Interface claire et analyse détaillée en français courant',
    dir: 'ltr',
  },
  {
    code: 'en',
    nativeName: 'English',
    englishName: 'English',
    subtitle: 'Plain-English interface, summaries, risk flags, and action steps',
    dir: 'ltr',
  },
];

export function isRtlLanguage(lang: SupportedLanguage): boolean {
  return lang === 'ar' || lang === 'darija';
}

export interface TranslationStrings {
  brandName: string;
  brandNative: string;
  onboardingTitle: string;
  onboardingSubtitle: string;
  dashboardSubtitle: string;
  navWorkspace: string;
  navHistory: string;
  changeLanguage: string;
  uploadTitle: string;
  uploadSubtitle: string;
  uploadBrowse: string;
  uploadCamera: string;
  uploadFormats: string;
  analyzingTitle: string;
  analyzingSubtitle: string;
  cardWhatIsThis: string;
  cardKeyPoints: string;
  cardRisks: string;
  cardActionPlan: string;
  cardExtractedData: string;
  noRisksFound: string;
  severityHigh: string;
  severityMedium: string;
  severityLow: string;
  priorityImmediate: string;
  prioritySoon: string;
  priorityOptional: string;
  clauseLabel: string;
  askTitle: string;
  askPlaceholder: string;
  askButton: string;
  askingButton: string;
  historyTitle: string;
  historyEmpty: string;
  historyEmptyHint: string;
  searchPlaceholder: string;
  searchButton: string;
  clearSearch: string;
  searching: string;
  matchScoreLabel: string;
  deleteDocument: string;
  newAnalysis: string;
  analyzeErrorTitle: string;
  modelBusyError: string;
  retryButton: string;
  fileTooLargeError: string;
  unsupportedFileError: string;
  fieldLabel: string;
  fieldValue: string;
  documentsCountLabel: string;
  audioPlayerTitle: string;
  audioPlay: string;
  audioPause: string;
  audioResume: string;
  audioStop: string;
  audioScopeAll: string;
  audioScopeSummary: string;
  audioScopeRisks: string;
  audioScopeActionPlan: string;
  audioSpeed: string;
  audioNowReading: string;
  audioStepLabel: string;
  audioLoading: string;
  audioError: string;
  audioUnsupported: string;
}

export const TRANSLATIONS: Record<SupportedLanguage, TranslationStrings> = {
  en: {
    brandName: 'Baseera',
    brandNative: 'بصيرة',
    onboardingTitle: 'Choose your language',
    onboardingSubtitle: 'Tap the language you prefer for the app and document explanations.',
    dashboardSubtitle: 'Upload or photograph any contract, bill, PDF, or Office file.',
    navWorkspace: 'Analyze',
    navHistory: 'History',
    changeLanguage: 'Language',
    uploadTitle: 'Scan or upload a document',
    uploadSubtitle: 'Drop a file here, browse your device, or snap a photo.',
    uploadBrowse: 'Choose File',
    uploadCamera: 'Take Photo',
    uploadFormats: 'PDF · DOCX · XLSX · PPTX · Images (up to 25 MB)',
    analyzingTitle: 'Reading and auditing your document...',
    analyzingSubtitle: 'Extracting key details, checking risks, and building your action plan.',
    cardWhatIsThis: 'What is this?',
    cardKeyPoints: 'Key Points',
    cardRisks: 'Risks & Red Flags',
    cardActionPlan: 'Action Plan',
    cardExtractedData: 'Extracted Details',
    noRisksFound: 'No high-risk clauses or hidden traps were detected in this document.',
    severityHigh: 'High Risk',
    severityMedium: 'Caution',
    severityLow: 'Note',
    priorityImmediate: 'Immediate',
    prioritySoon: 'Soon',
    priorityOptional: 'Optional',
    clauseLabel: 'Reference',
    askTitle: 'Ask about this document',
    askPlaceholder: 'e.g., What happens if I cancel early?',
    askButton: 'Ask',
    askingButton: 'Checking...',
    historyTitle: 'Saved Documents',
    historyEmpty: 'No analyzed documents yet',
    historyEmptyHint: 'Upload a contract, PDF, or photo to see your analysis here.',
    searchPlaceholder: 'Search by meaning (e.g., deposit, late fee)...',
    searchButton: 'Search',
    clearSearch: 'Reset',
    searching: 'Searching...',
    matchScoreLabel: 'Match',
    deleteDocument: 'Remove',
    newAnalysis: 'New Scan',
    analyzeErrorTitle: 'Could not analyze document',
    modelBusyError: 'The AI service is busy right now. Please tap Retry in a moment.',
    retryButton: 'Retry',
    fileTooLargeError: 'File exceeds the 25 MB limit. Please upload a smaller file.',
    unsupportedFileError: 'Unsupported file format. Please upload PDF, DOCX, XLSX, PPTX, TXT, CSV, or an image.',
    fieldLabel: 'Detail',
    fieldValue: 'Value',
    documentsCountLabel: 'saved',
    audioPlayerTitle: 'Listen to analysis',
    audioPlay: 'Listen',
    audioPause: 'Pause',
    audioResume: 'Resume',
    audioStop: 'Stop',
    audioScopeAll: 'All Useful Points',
    audioScopeSummary: 'Summary',
    audioScopeRisks: 'Risks',
    audioScopeActionPlan: 'Action Plan',
    audioSpeed: 'Speed',
    audioNowReading: 'Reading',
    audioStepLabel: 'Step',
    audioLoading: 'Preparing voice...',
    audioError: 'Could not play audio right now. Please tap Listen to retry.',
    audioUnsupported: 'Audio playback is not supported in this browser.',
  },
  fr: {
    brandName: 'Baseera',
    brandNative: 'بصيرة',
    onboardingTitle: 'Choisissez votre langue',
    onboardingSubtitle: 'Touchez la langue souhaitée pour l’application et les explications.',
    dashboardSubtitle: 'Importez ou photographiez un contrat, une facture, un PDF ou un fichier Office.',
    navWorkspace: 'Analyser',
    navHistory: 'Historique',
    changeLanguage: 'Langue',
    uploadTitle: 'Scanner ou importer un document',
    uploadSubtitle: 'Déposez un fichier, parcourez l’appareil ou prenez une photo.',
    uploadBrowse: 'Choisir un fichier',
    uploadCamera: 'Prendre une photo',
    uploadFormats: 'PDF · DOCX · XLSX · PPTX · Images (jusqu’à 25 Mo)',
    analyzingTitle: 'Lecture et audit de votre document...',
    analyzingSubtitle: 'Extraction des informations, détection des risques et plan d’action.',
    cardWhatIsThis: 'Qu’est-ce que c’est ?',
    cardKeyPoints: 'Points clés',
    cardRisks: 'Risques & Signaux d’alerte',
    cardActionPlan: 'Plan d’action',
    cardExtractedData: 'Détails extraits',
    noRisksFound: 'Aucune clause à haut risque ou piège caché n’a été détecté.',
    severityHigh: 'Risque élevé',
    severityMedium: 'Vigilance',
    severityLow: 'Remarque',
    priorityImmediate: 'Immédiat',
    prioritySoon: 'Bientôt',
    priorityOptional: 'Optionnel',
    clauseLabel: 'Référence',
    askTitle: 'Poser une question sur ce document',
    askPlaceholder: 'Ex. : Quelles sont les conditions de résiliation ?',
    askButton: 'Demander',
    askingButton: 'Vérification...',
    historyTitle: 'Documents enregistrés',
    historyEmpty: 'Aucun document analysé',
    historyEmptyHint: 'Importez votre premier contrat, PDF ou photo pour commencer.',
    searchPlaceholder: 'Recherche par sens (ex. caution, pénalité)...',
    searchButton: 'Rechercher',
    clearSearch: 'Réinitialiser',
    searching: 'Recherche...',
    matchScoreLabel: 'Pertinence',
    deleteDocument: 'Supprimer',
    newAnalysis: 'Nouvelle analyse',
    analyzeErrorTitle: 'Impossible d’analyser le document',
    modelBusyError: 'Le service IA est très sollicité en ce moment. Réessayez dans quelques secondes.',
    retryButton: 'Réessayer',
    fileTooLargeError: 'Le fichier dépasse la limite de 25 Mo.',
    unsupportedFileError: 'Format non pris en charge. Utilisez PDF, DOCX, XLSX, PPTX, TXT, CSV ou image.',
    fieldLabel: 'Champ',
    fieldValue: 'Valeur',
    documentsCountLabel: 'enregistrés',
    audioPlayerTitle: 'Écouter l’analyse',
    audioPlay: 'Écouter',
    audioPause: 'Pause',
    audioResume: 'Reprendre',
    audioStop: 'Arrêter',
    audioScopeAll: 'Tout l’essentiel',
    audioScopeSummary: 'Résumé',
    audioScopeRisks: 'Risques',
    audioScopeActionPlan: 'Plan d’action',
    audioSpeed: 'Vitesse',
    audioNowReading: 'Lecture',
    audioStepLabel: 'Étape',
    audioLoading: 'Préparation de la voix...',
    audioError: 'Impossible de lire l’audio pour le moment. Réessayez.',
    audioUnsupported: 'La lecture audio n’est pas prise en charge par ce navigateur.',
  },
  ar: {
    brandName: 'بصيرة',
    brandNative: 'Baseera',
    onboardingTitle: 'اختر لغتك',
    onboardingSubtitle: 'اضغط على اللغة التي تفضلها لواجهة التطبيق وشرح الوثائق.',
    dashboardSubtitle: 'ارفع أو صوّر أي عقد أو فاتورة أو ملف PDF أو Office لفهمه فوراً.',
    navWorkspace: 'تحليل',
    navHistory: 'السجل',
    changeLanguage: 'اللغة',
    uploadTitle: 'امسح أو ارفع وثيقة',
    uploadSubtitle: 'أسقط الملف هنا، أو اختره من جهازك، أو التقط صورة بالكاميرا.',
    uploadBrowse: 'اختيار ملف',
    uploadCamera: 'التقاط صورة',
    uploadFormats: 'PDF · DOCX · XLSX · PPTX · صور (حتى 25 ميغابايت)',
    analyzingTitle: 'جارٍ قراءة الوثيقة وتدقيق بنودها...',
    analyzingSubtitle: 'استخراج التفاصيل، وكشف المخاطر، وإعداد خطة العمل.',
    cardWhatIsThis: 'ما هذه الوثيقة؟',
    cardKeyPoints: 'أهم النقاط',
    cardRisks: 'المخاطر والتنبيهات',
    cardActionPlan: 'خطة العمل',
    cardExtractedData: 'البيانات المستخرجة',
    noRisksFound: 'لم يتم رصد بنود عالية الخطورة أو فخاخ مخفية في هذه الوثيقة.',
    severityHigh: 'خطر مرتفع',
    severityMedium: 'تنبيه',
    severityLow: 'ملاحظة',
    priorityImmediate: 'فوري',
    prioritySoon: 'قريباً',
    priorityOptional: 'اختياري',
    clauseLabel: 'المرجع',
    askTitle: 'اسأل عن هذه الوثيقة',
    askPlaceholder: 'مثال: ماذا يحدث عند إنهاء العقد مبكراً؟',
    askButton: 'اسأل',
    askingButton: 'جارٍ التحقق...',
    historyTitle: 'الوثائق المحفوظة',
    historyEmpty: 'لا توجد وثائق محفوظة بعد',
    historyEmptyHint: 'ارفع أول عقد أو ملف PDF أو صورة لتظهر هنا.',
    searchPlaceholder: 'ابحث بالمعنى (مثال: غرامة الفسخ، الضمان)...',
    searchButton: 'بحث',
    clearSearch: 'إعادة ضبط',
    searching: 'جارٍ البحث...',
    matchScoreLabel: 'التطابق',
    deleteDocument: 'حذف',
    newAnalysis: 'وثيقة جديدة',
    analyzeErrorTitle: 'تعذر تحليل الوثيقة',
    modelBusyError: 'الخادم يشهد ضغطاً مؤقتاً الآن. يرجى الضغط على إعادة المحاولة بعد ثوانٍ.',
    retryButton: 'إعادة المحاولة',
    fileTooLargeError: 'حجم الملف يتجاوز 25 ميغابايت.',
    unsupportedFileError: 'صيغة الملف غير مدعومة. يرجى رفع PDF أو DOCX أو XLSX أو PPTX أو صورة.',
    fieldLabel: 'البيان',
    fieldValue: 'القيمة',
    documentsCountLabel: 'محفوظة',
    audioPlayerTitle: 'الاستماع إلى التحليل',
    audioPlay: 'استماع',
    audioPause: 'إيقاف مؤقت',
    audioResume: 'متابعة',
    audioStop: 'إيقاف',
    audioScopeAll: 'كل ما هو مفيد',
    audioScopeSummary: 'الملخص',
    audioScopeRisks: 'المخاطر',
    audioScopeActionPlan: 'خطة العمل',
    audioSpeed: 'السرعة',
    audioNowReading: 'يتم الآن قراءة',
    audioStepLabel: 'الخطوة',
    audioLoading: 'جارٍ تجهيز الصوت...',
    audioError: 'تعذر تشغيل الصوت الآن. اضغط على استماع للمحاولة مجدداً.',
    audioUnsupported: 'تشغيل الصوت غير مدعوم في هذا المتصفح.',
  },
  darija: {
    brandName: 'بصيرة',
    brandNative: 'Baseera',
    onboardingTitle: 'ختار اللغة ديالك',
    onboardingSubtitle: 'برك على اللغة اللي بغيتي باش يخدم بيها التطبيق ويشرح ليك الوثائق.',
    dashboardSubtitle: 'حط ولا صوّر أي عقد، فاتورة، PDF، ولا ورقة باش تفهمها دغيا.',
    navWorkspace: 'تحليل',
    navHistory: 'السجل',
    changeLanguage: 'اللغة',
    uploadTitle: 'صوّر ولا حط الوثيقة هنا',
    uploadSubtitle: 'جرّ الملف هنا، ولا عزل من التليفون، ولا صوّر الورقة بالكاميرا.',
    uploadBrowse: 'عزل ملف',
    uploadCamera: 'صور بالكاميرا',
    uploadFormats: 'PDF · DOCX · XLSX · PPTX · تصاور (حتى لـ 25 ميغا)',
    analyzingTitle: 'كنقراو الوثيقة وكنقلبو فالبنود ديالها...',
    analyzingSubtitle: 'كنخرجو المعلومات، كنقلبو على المخاطر، وكنوجدو خطة العمل.',
    cardWhatIsThis: 'شنو هي هاد الوثيقة؟',
    cardKeyPoints: 'أهم النقاط',
    cardRisks: 'المخاطر والحوايج اللي ترد منهم البال',
    cardActionPlan: 'شنو خاصك دير دابا',
    cardExtractedData: 'المعلومات المستخرجة',
    noRisksFound: 'ما بانو لينا حتى شروط خطيرة ولا فخاخ مخبية فهاد الوثيقة.',
    severityHigh: 'خطر كبير',
    severityMedium: 'رد البال',
    severityLow: 'ملاحظة',
    priorityImmediate: 'دابا نيت',
    prioritySoon: 'فالقريب',
    priorityOptional: 'اختياري',
    clauseLabel: 'البند',
    askTitle: 'سول على هاد الوثيقة',
    askPlaceholder: 'مثلاً: شنو غيوقع يلا فسخت العقد قبل الوقت؟',
    askButton: 'سول',
    askingButton: 'كنقلبو...',
    historyTitle: 'الوثائق اللي حللتي',
    historyEmpty: 'باقي ما حللتي حتى وثيقة',
    historyEmptyHint: 'صوّر ولا حط أول وثيقة باش تبقى مسجلة هنا.',
    searchPlaceholder: 'قلب بالمعنى (مثلاً: غرامة، ضمانة، فسخ)...',
    searchButton: 'بحث',
    clearSearch: 'مسح',
    searching: 'كيقلب...',
    matchScoreLabel: 'التطابق',
    deleteDocument: 'مسح',
    newAnalysis: 'وثيقة جديدة',
    analyzeErrorTitle: 'ما قدرناش نحللو الوثيقة دابا',
    modelBusyError: 'السيرفر عامر دابا شوية، عاود برك على إعادة المحاولة بعد ثواني.',
    retryButton: 'عاود جرب',
    fileTooLargeError: 'الملف كبير بزاف (فوق 25 ميغا).',
    unsupportedFileError: 'هاد الصيغة ما مدعوماًش. استعمل PDF أو DOCX أو XLSX أو PPTX أو تصويرة.',
    fieldLabel: 'المعلومة',
    fieldValue: 'القيمة',
    documentsCountLabel: 'محفوظين',
    audioPlayerTitle: 'تسمع للشرح بالصوت',
    audioPlay: 'سمع',
    audioPause: 'حبس شوية',
    audioResume: 'كمل',
    audioStop: 'وقف',
    audioScopeAll: 'كلشي المهم',
    audioScopeSummary: 'الملخص',
    audioScopeRisks: 'المخاطر',
    audioScopeActionPlan: 'خطة العمل',
    audioSpeed: 'السرعة',
    audioNowReading: 'كيقرا دابا',
    audioStepLabel: 'المرحلة',
    audioLoading: 'كنوجدو الصوت...',
    audioError: 'ما قدرناش نخدمو الصوت دابا، عاود برك على سمع.',
    audioUnsupported: 'هاد المتصفح ما كيدعمش القراءة الصوتية.',
  },
};
