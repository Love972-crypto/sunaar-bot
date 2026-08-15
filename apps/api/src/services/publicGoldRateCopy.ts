import type { TemplateLanguageMode } from './languageService.js';

export function unavailableVerifiedGoldRateCopy(language: TemplateLanguageMode) {
  if (language === 'hindi') {
    return 'आज का verified Sunaar 22kt सोने का rate admin-verified record या official website source से अभी नहीं मिल रहा। मैं अंदाज़ा या पुराना rate share नहीं करूँगा। आज का confirmed rate जानने के लिए Sunaar को call या WhatsApp करें: +91 7028970289.';
  }
  if (language === 'hinglish') {
    return 'Aaj ka verified Sunaar 22kt sone ka rate admin-verified record ya official website source se abhi nahi mil raha. Main andaza ya purana rate share nahi karunga. Aaj ka confirmed rate jaanne ke liye Sunaar ko call ya WhatsApp karein: +91 7028970289.';
  }
  return "Today's verified Sunaar 22kt gold rate is temporarily unavailable because neither an active admin-verified record nor a current rate from the official website source is available. I will not guess or share an old rate. For today's confirmed rate, please call or WhatsApp Sunaar at +91 7028970289.";
}
