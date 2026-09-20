/**
 * SUVIDHA — Backend Multilingual & i18n Utilities
 * 
 * Supports Indian regional languages: English, Hindi, Marathi, Gujarati, Tamil, and Hinglish.
 * Provides language detection heuristics, localized refusal messages, and citation templates.
 */

export type SupportedLanguage = 'en' | 'hi' | 'mr' | 'gu' | 'ta' | 'hinglish';

export interface LanguageInfo {
  code: SupportedLanguage;
  name: string;
  nativeName: string;
}

export const SUPPORTED_LANGUAGES: Record<SupportedLanguage, LanguageInfo> = {
  en: { code: 'en', name: 'English', nativeName: 'English' },
  hi: { code: 'hi', name: 'Hindi', nativeName: 'हिन्दी' },
  mr: { code: 'mr', name: 'Marathi', nativeName: 'मराठी' },
  gu: { code: 'gu', name: 'Gujarati', nativeName: 'ગુજરાતી' },
  ta: { code: 'ta', name: 'Tamil', nativeName: 'தமிழ்' },
  hinglish: { code: 'hinglish', name: 'Hinglish', nativeName: 'Hinglish' },
};

/**
 * Localized safety refusal messages for ungrounded or out-of-domain queries
 */
export const LOCALIZED_REFUSAL_MESSAGES: Record<SupportedLanguage, string> = {
  en: "I do not have verified factory training data to safely answer this question. For shop floor safety, I only provide instructions grounded in verified senior technician guides.",
  hi: "मेरे पास इस प्रश्न का सुरक्षित उत्तर देने के लिए सत्यापित फ़ैक्टरी प्रशिक्षण डेटा नहीं है। शॉप फ़्लोर सुरक्षा के लिए, मैं केवल वरिष्ठ तकनीशियनों के सत्यापित दिशा-निर्देशों के आधार पर ही उत्तर देता हूँ।",
  mr: "या प्रश्नाचे सुरक्षित उत्तर देण्यासाठी माझ्याकडे पडताळणी केलेला फॅक्टरी प्रशिक्षण डेटा नाही. कारखान्यातील सुरक्षिततेसाठी, मी केवळ वरिष्ठ तंत्रज्ञांच्या पडताळणी केलेल्या मार्गदर्शनातूनच उत्तरे देतो.",
  gu: "આ પ્રશ્નનો સુરક્ષિત ઉત્તર આપવા માટે મારી પાસે ચકાસાયેલ ફેક્ટરી તાલીમ ડેટા નથી. શોપ ફ્લોર સુરક્ષા માટે, હું માત્ર વરિષ્ઠ ટેકનિશિયનોના ચકાસાયેલ માર્ગદર્શિકાઓમાંથી જ ઉત્તર આપું છું.",
  ta: "இந்தக் கேள்விக்கு பாதுகாப்பாகப் பதிலளிக்க என்னிடம் சரிபார்க்கப்பட்ட தொழிற்சாலை பயிற்சித் தரவு இல்லை. தொழிற்சாலை பாதுகாப்பிற்காக, நான் சரிபார்க்கப்பட்ட மூத்த தொழில்நுட்ப வல்லுநர்களின் வழிகாட்டிகளிலிருந்து மட்டுமே பதிலளிக்கிறேன்.",
  hinglish: "Mere paas is question ka safe answer dene ke liye verified factory training data nahi hai. Shop floor safety ke liye, main sirf verified senior technician guides se hi answers deta hoon.",
};

/**
 * Localized citation header templates
 */
export const LOCALIZED_CITATION_HEADERS: Record<SupportedLanguage, (worker: string, task: string, machine: string) => string> = {
  en: (w, t, m) => `Based on ${w}'s verified procedure for "${t}" on ${m}:`,
  hi: (w, t, m) => `${w} द्वारा ${m} पर "${t}" की सत्यापित प्रक्रिया के अनुसार:`,
  mr: (w, t, m) => `${m} वरील "${t}" साठी ${w} यांच्या पडताळणी केलेल्या कार्यपद्धतीनुसार:`,
  gu: (w, t, m) => `${m} પર "${t}" માટે ${w} ની ચકાસાયેલ પ્રક્રિયા અનુસાર:`,
  ta: (w, t, m) => `${m} இல் "${t}" க்கான ${w} இன் சரிபார்க்கப்பட்ட நடைமுறையின்படி:`,
  hinglish: (w, t, m) => `${w} ke verified procedure ke according for "${t}" on ${m}:`,
};

/**
 * Heuristic language detector for user queries and transcripts
 */
export function detectLanguage(text: string): SupportedLanguage {
  if (!text || text.trim() === '') return 'en';

  // 1. Check for Tamil script: U+0B80 to U+0BFF
  if (/[\u0B80-\u0BFF]/.test(text)) {
    return 'ta';
  }

  // 2. Check for Gujarati script: U+0A80 to U+0AFF
  if (/[\u0A80-\u0AFF]/.test(text)) {
    return 'gu';
  }

  // 3. Check for Devanagari script: U+0900 to U+097F (Used by Hindi & Marathi)
  if (/[\u0900-\u097F]/.test(text)) {
    // Differentiate Marathi using distinctive vocabulary and suffixes
    const marathiMarkers = /\b(आहे|नाही|करा|कसे|काय|मध्ये|वरून|येथे|होते|पाहिजे|असताना|टाका|काढा|दाब|पद्धत|वेळ)\b/i;
    if (marathiMarkers.test(text)) {
      return 'mr';
    }
    return 'hi';
  }

  // 4. Check for code-mixed Hinglish in Latin script
  const hinglishMarkers = /\b(karna|kaise|nahi|hoga|kya|chahiye|bhi|hai|karo|dekho|bolte|lagana|pehle|baad|suno|theek|wala|wali)\b/i;
  if (hinglishMarkers.test(text)) {
    return 'hinglish';
  }

  // Default: English
  return 'en';
}

/**
 * Normalizes language codes / strings (e.g. "Hindi", "hi-IN", "mr") into a SupportedLanguage
 */
export function normalizeLanguageCode(lang?: string): SupportedLanguage {
  if (!lang) return 'en';
  const l = lang.toLowerCase().trim();
  if (l.includes('hindi') || l === 'hi' || l === 'hi-in') return 'hi';
  if (l.includes('marathi') || l === 'mr' || l === 'mr-in') return 'mr';
  if (l.includes('gujarati') || l === 'gu' || l === 'gu-in') return 'gu';
  if (l.includes('tamil') || l === 'ta' || l === 'ta-in') return 'ta';
  if (l.includes('hinglish')) return 'hinglish';
  return 'en';
}
