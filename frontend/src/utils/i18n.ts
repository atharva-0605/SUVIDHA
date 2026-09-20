/**
 * SUVIDHA — Frontend i18n Dictionary & Language Context
 * 
 * Supports English, Hindi (हिन्दी), Marathi (मराठी), Gujarati (ગુજરાતી), Tamil (தமிழ்).
 */

export type AppLanguage = 'en' | 'hi' | 'mr' | 'gu' | 'ta';
export type SupportedLanguage = AppLanguage;

export interface LanguageOption {
  code: AppLanguage;
  label: string;
  nativeLabel: string;
}

export const LANGUAGE_OPTIONS: LanguageOption[] = [
  { code: 'en', label: 'English', nativeLabel: 'English' },
  { code: 'hi', label: 'Hindi', nativeLabel: 'हिन्दी' },
  { code: 'mr', label: 'Marathi', nativeLabel: 'मराठी' },
  { code: 'gu', label: 'Gujarati', nativeLabel: 'ગુજરાતી' },
  { code: 'ta', label: 'Tamil', nativeLabel: 'தமிழ்' },
];

export const TRANSLATIONS: Record<AppLanguage, Record<string, string>> = {
  en: {
    // Navigation
    'nav.home': 'Home',
    'nav.knowledge': 'Knowledge Capture',
    'nav.reviewQueue': 'Review Queue',
    'nav.marketplace': 'Capacity Marketplace',
    'nav.sustainability': 'Sustainability Advisor',
    'nav.architecture': '</> Architecture',
    
    // Roles
    'role.senior': 'Senior Supervisor',
    'role.junior': 'Junior Operator',
    'role.toggle': 'Role Mode',

    // Knowledge Capture
    'kc.title': 'Tacit Knowledge Capture & AI Mentor',
    'kc.recordTab': 'Record & Structure',
    'kc.reviewTab': 'Review Queue',
    'kc.mentorTab': 'AI RAG Mentor',
    'kc.startRecord': 'Start Recording',
    'kc.stopRecord': 'Stop Recording',
    'kc.listening': 'Listening...',
    'kc.processing': 'Transcribing & Extracting...',
    'kc.detectedLang': 'Detected Language',
    'kc.originalTranscript': 'Original Shop Floor Transcript',
    'kc.englishTranslation': 'English Translation',
    'kc.stepsTitle': 'Operational Steps',
    'kc.warningsTitle': 'Safety Warnings',
    'kc.toolsTitle': 'Tools Required',
    'kc.draftBadge': 'Draft (Pending Review)',
    'kc.verifiedBadge': 'Verified',
    'kc.rejectedBadge': 'Rejected',

    // Review Queue
    'rq.title': 'Senior Verification Queue',
    'rq.subtitle': 'Review, edit, and certify raw operator procedures before indexing into AI Mentor.',
    'rq.empty': 'No pending drafts in the review queue.',
    'rq.approveBtn': 'Approve & Publish to Mentor',
    'rq.rejectBtn': 'Reject Procedure',
    'rq.editStep': 'Edit Step',
    'rq.addStep': '+ Add Step',
    'rq.versionHistory': 'Version History & Diffs',
    'rq.seniorOnly': 'Supervisor approval required to certify draft procedures.',

    // Mentor Chat
    'mentor.title': 'AI Shop Floor Mentor',
    'mentor.subtitle': 'Ask any factory procedure in your native language.',
    'mentor.placeholder': 'Ask in English, हिन्दी, मराठी, ગુજરાતી, தமிழ்...',
    'mentor.send': 'Ask Mentor',
    'mentor.verifiedBy': 'Verified by',
    'mentor.onDate': 'on',
    'mentor.confidence': 'Confidence Match',
    'mentor.sources': 'Sources Cited',
    'mentor.refusalBadge': 'Safety Guardrail Triggered',
    'mentor.originalStep': 'Original Technician Step',
  },

  hi: {
    // Navigation
    'nav.home': 'मुख्य पृष्ठ',
    'nav.knowledge': 'ज्ञान संकलन',
    'nav.reviewQueue': 'समीक्षा कतार',
    'nav.marketplace': 'क्षमता बाज़ार',
    'nav.sustainability': 'सस्टेनेबिलिटी सलाहकार',
    'nav.architecture': '</> आर्किटेक्चर',

    // Roles
    'role.senior': 'वरिष्ठ पर्यवेक्षक',
    'role.junior': 'कनिष्ठ ऑपरेटर',
    'role.toggle': 'भूमिका मोड',

    // Knowledge Capture
    'kc.title': 'तकनीकी ज्ञान संकलन एवं AI मेंटर',
    'kc.recordTab': 'रिकॉर्ड और संरचना',
    'kc.reviewTab': 'समीक्षा कतार',
    'kc.mentorTab': 'AI मेंटर चैट',
    'kc.startRecord': 'रिकॉर्डिंग शुरू करें',
    'kc.stopRecord': 'रिकॉर्डिंग रोकें',
    'kc.listening': 'सुन रहा है...',
    'kc.processing': 'प्रतिलेखन और निष्कर्षण जारी है...',
    'kc.detectedLang': 'पहचानी गई भाषा',
    'kc.originalTranscript': 'मूल शॉप-फ़्लोर रिकॉर्डिंग',
    'kc.englishTranslation': 'अंग्रेज़ी अनुवाद',
    'kc.stepsTitle': 'कार्य प्रक्रिया के चरण',
    'kc.warningsTitle': 'सुरक्षा चेतावनियाँ',
    'kc.toolsTitle': 'आवश्यक उपकरण',
    'kc.draftBadge': 'प्रारूप (समीक्षा लंबित)',
    'kc.verifiedBadge': 'सत्यापित',
    'kc.rejectedBadge': 'अस्वीकृत',

    // Review Queue
    'rq.title': 'वरिष्ठ सत्यापन कतार',
    'rq.subtitle': 'AI मेंटर में जोड़ने से पहले ऑपरेटर प्रक्रियाओं की समीक्षा, संपादन और प्रमाणीकरण करें।',
    'rq.empty': 'समीक्षा कतार में कोई लंबित प्रारूप नहीं है।',
    'rq.approveBtn': 'स्वीकृत करें और मेंटर में प्रकाशित करें',
    'rq.rejectBtn': 'प्रक्रिया अस्वीकार करें',
    'rq.editStep': 'चरण संपादित करें',
    'rq.addStep': '+ नया चरण जोड़ें',
    'rq.versionHistory': 'संस्करण इतिहास और अंतर',
    'rq.seniorOnly': 'प्रारूप प्रक्रियाओं को प्रमाणित करने के लिए पर्यवेक्षक की मंज़ूरी आवश्यक है।',

    // Mentor Chat
    'mentor.title': 'AI शॉप फ़्लोर मेंटर',
    'mentor.subtitle': 'अपनी मातृभाषा में किसी भी फ़ैक्टरी प्रक्रिया के बारे में पूछें।',
    'mentor.placeholder': 'हिन्दी, मराठी, ગુજરાતી, தமிழ் या English में पूछें...',
    'mentor.send': 'प्रश्न पूछें',
    'mentor.verifiedBy': 'द्वारा सत्यापित',
    'mentor.onDate': 'दिनांक',
    'mentor.confidence': 'विश्वास मिलान',
    'mentor.sources': 'उद्धृत स्रोत',
    'mentor.refusalBadge': 'सुरक्षा गार्डरेल सक्रिय',
    'mentor.originalStep': 'मूल तकनीशियन चरण',
  },

  mr: {
    // Navigation
    'nav.home': 'मुख्य पान',
    'nav.knowledge': 'ज्ञान संकलन',
    'nav.reviewQueue': 'तपासणी रांग',
    'nav.marketplace': 'क्षमता बाजारपेठ',
    'nav.sustainability': 'शाश्वतता सल्लागार',
    'nav.architecture': '</> आर्किटेक्चर',

    // Roles
    'role.senior': 'वरिष्ठ पर्यवेक्षक',
    'role.junior': 'कनिष्ठ ऑपरेटर',
    'role.toggle': 'भूमिका पद्धत',

    // Knowledge Capture
    'kc.title': 'तंत्रज्ञान संकलन आणि AI मेंटॉर',
    'kc.recordTab': 'रेकॉर्ड आणि रचना',
    'kc.reviewTab': 'तपासणी रांग',
    'kc.mentorTab': 'AI मेंटॉर संवाद',
    'kc.startRecord': 'रेकॉर्डिंग सुरू करा',
    'kc.stopRecord': 'रेकॉर्डिंग थांबवा',
    'kc.listening': 'ऐकत आहे...',
    'kc.processing': 'भाषांतर आणि माहिती काढणे सुरू आहे...',
    'kc.detectedLang': 'ओळखलेली भाषा',
    'kc.originalTranscript': 'मूळ कारखान्यातील संभाषण',
    'kc.englishTranslation': 'इंग्रजी अनुवाद',
    'kc.stepsTitle': 'कामाच्या पायऱ्या',
    'kc.warningsTitle': 'सुरक्षितता इशारे',
    'kc.toolsTitle': 'आवश्यक साधने',
    'kc.draftBadge': 'मसुदा (तपासणी बाकी)',
    'kc.verifiedBadge': 'पडताळणी पूर्ण',
    'kc.rejectedBadge': 'नाकारले',

    // Review Queue
    'rq.title': 'वरिष्ठ पडताळणी रांग',
    'rq.subtitle': 'AI मेंटॉरमध्ये जोडण्यापूर्वी ऑपरेटर कार्यपद्धती तपासा, सुधारा आणि प्रमाणित करा.',
    'rq.empty': 'तपासणी रांगेत कोणतीही प्रलंबित कार्यपद्धती नाही.',
    'rq.approveBtn': 'मंजूर करा आणि मेंटॉरमध्ये जोडा',
    'rq.rejectBtn': 'कार्यपद्धती नाकारा',
    'rq.editStep': 'पायरी सुधारा',
    'rq.addStep': '+ नवीन पायरी जोडा',
    'rq.versionHistory': 'आवृत्ती इतिहास आणि बदल',
    'rq.seniorOnly': 'कार्यपद्धती प्रमाणित करण्यासाठी पर्यवेक्षक मंजुरी आवश्यक आहे.',

    // Mentor Chat
    'mentor.title': 'AI शॉप फ्लोअर मेंटॉर',
    'mentor.subtitle': 'आपल्या मातृभाषेत कोणत्याही फॅक्टरी प्रक्रियेबद्दल विचारा.',
    'mentor.placeholder': 'मराठी, हिन्दी, ગુજરાતી किंवा English मध्ये विचारा...',
    'mentor.send': 'विचारा',
    'mentor.verifiedBy': 'पडताळणी करणारे',
    'mentor.onDate': 'तारीख',
    'mentor.confidence': 'विश्वसनीयता',
    'mentor.sources': 'संदर्भित स्रोत',
    'mentor.refusalBadge': 'सुरक्षा गार्डरेल सक्रिय',
    'mentor.originalStep': 'मूळ तंत्रज्ञ पायरी',
  },

  gu: {
    // Navigation
    'nav.home': 'મુખ્ય પૃષ્ઠ',
    'nav.knowledge': 'જ્ઞાન સંકલન',
    'nav.reviewQueue': 'સમીક્ષા કતાર',
    'nav.marketplace': 'ક્ષમતા બજાર',
    'nav.sustainability': 'ટકાઉપણું સલાહકાર',
    'nav.architecture': '</> આર્કિટેક્ચર',

    // Roles
    'role.senior': 'વરિષ્ઠ સુપરવાઇઝર',
    'role.junior': 'જુનિયર ઓપરેટર',
    'role.toggle': 'ભૂમિકા મોડ',

    // Knowledge Capture
    'kc.title': 'ટેકનિકલ જ્ઞાન સંગ્રહ અને AI માર્ગદર્શક',
    'kc.recordTab': 'રેકોર્ડ અને રચના',
    'kc.reviewTab': 'સમીક્ષા કતાર',
    'kc.mentorTab': 'AI માર્ગદર્શક ચેટ',
    'kc.startRecord': 'રેકોર્ડિંગ શરૂ કરો',
    'kc.stopRecord': 'રેકોર્ડિંગ રોકો',
    'kc.listening': 'સાંભળી રહ્યું છે...',
    'kc.processing': 'પ્રોસેસિંગ ચાલુ છે...',
    'kc.detectedLang': 'ઓળખાયેલી ભાષા',
    'kc.originalTranscript': 'મૂળ રેકોર્ડિંગ ટ્રાન્સક્રિપ્ટ',
    'kc.englishTranslation': 'અંગ્રેજી અનુવાદ',
    'kc.stepsTitle': 'કામગીરીના પગલાં',
    'kc.warningsTitle': 'સુરક્ષા ચેતવણીઓ',
    'kc.toolsTitle': 'જરૂરી સાધનો',
    'kc.draftBadge': 'ડ્રાફ્ટ (સમીક્ષા બાકી)',
    'kc.verifiedBadge': 'ચકાસાયેલ',
    'kc.rejectedBadge': 'અસ્વીકાર્ય',

    // Review Queue
    'rq.title': 'વરિષ્ઠ ચકાસણી કતાર',
    'rq.subtitle': 'AI માર્ગદર્શકમાં ઉમેરતા પહેલાં ઓપરેટર પ્રક્રિયાઓની સમીક્ષા કરો અને મંજૂર કરો.',
    'rq.empty': 'સમીક્ષા કતારમાં કોઈ બાકી ડ્રાફ્ટ નથી.',
    'rq.approveBtn': 'મંજૂર કરો અને પ્રકાશિત કરો',
    'rq.rejectBtn': 'પ્રક્રિયા નકારો',
    'rq.editStep': 'પગલું સંપાદિત કરો',
    'rq.addStep': '+ નવું પગલું ઉમેરો',
    'rq.versionHistory': 'આવૃત્તિ ઇતિહાસ',
    'rq.seniorOnly': 'ડ્રાફ્ટ પ્રક્રિયાઓને પ્રમાણિત કરવા માટે સુપરવાઇઝરની મંજૂરી આવશ્યક છે.',

    // Mentor Chat
    'mentor.title': 'AI શોપ ફ્લોર માર્ગદર્શક',
    'mentor.subtitle': 'તમારી માતૃભાષામાં ફેક્ટરી પ્રક્રિયાઓ વિશે પૂછો.',
    'mentor.placeholder': 'ગુજરાતી, हिन्दी, मराठी કે English માં પૂછો...',
    'mentor.send': 'પ્રશ્ન પૂછો',
    'mentor.verifiedBy': 'દ્વારા ચકાસાયેલ',
    'mentor.onDate': 'તારીખ',
    'mentor.confidence': 'વિશ્વાસ સ્કોર',
    'mentor.sources': 'સંદર્ભિત સ્ત્રોતો',
    'mentor.refusalBadge': 'સુરક્ષા ગાર્ડરેલ સક્રિય',
    'mentor.originalStep': 'મૂળ ટેકનિશિયન પગલું',
  },

  ta: {
    // Navigation
    'nav.home': 'முகப்பு',
    'nav.knowledge': 'அறிவுப் பதிவு',
    'nav.reviewQueue': 'மதிப்பாய்வு வரிசை',
    'nav.marketplace': 'திறன் சந்தை',
    'nav.sustainability': 'நிலைத்தன்மை ஆலோசகர்',
    'nav.architecture': '</> கட்டமைப்பு',

    // Roles
    'role.senior': 'மூத்த மேற்பார்வையாளர்',
    'role.junior': 'இளநிலை பணியாளர்',
    'role.toggle': 'பங்கு முறை',

    // Knowledge Capture
    'kc.title': 'தொழிற்சாலை அறிவு & AI வழிகாட்டி',
    'kc.recordTab': 'பதிவு செய்து கட்டமைக்கவும்',
    'kc.reviewTab': 'மதிப்பாய்வு வரிசை',
    'kc.mentorTab': 'AI வழிகாட்டி',
    'kc.startRecord': 'பதிவைத் தொடங்கவும்',
    'kc.stopRecord': 'பதிவை நிறுத்தவும்',
    'kc.listening': 'கேட்கிறது...',
    'kc.processing': 'செயலாக்கம் நடக்கிறது...',
    'kc.detectedLang': 'கண்டறியப்பட்ட மொழி',
    'kc.originalTranscript': 'தொழிற்சாலை மூல உரை',
    'kc.englishTranslation': 'ஆங்கில மொழிபெயர்ப்பு',
    'kc.stepsTitle': 'செயல்முறை படிகள்',
    'kc.warningsTitle': 'பாதுகாப்பு எச்சரிக்கைகள்',
    'kc.toolsTitle': 'தேவையான கருவிகள்',
    'kc.draftBadge': 'வரைவு (மதிப்பாய்வில்)',
    'kc.verifiedBadge': 'சரிபார்க்கப்பட்டது',
    'kc.rejectedBadge': 'நிராகரிக்கப்பட்டது',

    // Review Queue
    'rq.title': 'மூத்த சரிபார்ப்பு வரிசை',
    'rq.subtitle': 'AI வழிகாட்டியில் சேர்ப்பதற்கு முன் செயல்முறைகளை மதிப்பாய்வு செய்து அங்கீகரிக்கவும்.',
    'rq.empty': 'மதிப்பாய்வு வரிசையில் நிலுவையில் உள்ள வரைவுகள் இல்லை.',
    'rq.approveBtn': 'அங்கீகரித்து வெளியிடவும்',
    'rq.rejectBtn': 'நிராகரிக்கவும்',
    'rq.editStep': 'படியைத் திருத்து',
    'rq.addStep': '+ புதிய படி சேர்க்க',
    'rq.versionHistory': 'பதிப்பு வரலாறு',
    'rq.seniorOnly': 'வரைவுகளை அங்கீகரிக்க மேற்பார்வையாளர் அனுமதி தேவை.',

    // Mentor Chat
    'mentor.title': 'AI தொழிற்சாலை வழிகாட்டி',
    'mentor.subtitle': 'உங்கள் தாய்மொழியில் தொழிற்சாலை நடைமுறைகளைக் கேட்கவும்.',
    'mentor.placeholder': 'தமிழ், हिन्दी, English இல் கேட்கவும்...',
    'mentor.send': 'கேளுங்கள்',
    'mentor.verifiedBy': 'சரிபார்த்தவர்',
    'mentor.onDate': 'தேதி',
    'mentor.confidence': 'நம்பகத்தன்மை',
    'mentor.sources': 'மேற்கோள் காட்டப்பட்டவை',
    'mentor.refusalBadge': 'பாதுகாப்பு தடுப்பு இயங்குகிறது',
    'mentor.originalStep': 'மூத்த பணியாளரின் மூலப் படி',
  },
};

export function t(key: string, lang: AppLanguage = 'en'): string {
  const dict = TRANSLATIONS[lang] || TRANSLATIONS['en'];
  return dict[key] || TRANSLATIONS['en'][key] || key;
}
