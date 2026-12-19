/**
 * The language you speak (decisions §100.8): Automatic, where Whisper guesses, or one of
 * these. The code goes to Whisper on the laptop; the English name goes into the task's
 * prompt, so the model answers in it. Whisper base knows each of them. No React, no Node.
 */
export const SPOKEN_LANGUAGES: readonly { code: string; name: string; own: string }[] = [
  { code: 'en', name: 'English', own: 'English' },
  { code: 'ro', name: 'Romanian', own: 'Română' },
  { code: 'de', name: 'German', own: 'Deutsch' },
  { code: 'fr', name: 'French', own: 'Français' },
  { code: 'es', name: 'Spanish', own: 'Español' },
  { code: 'it', name: 'Italian', own: 'Italiano' },
  { code: 'pt', name: 'Portuguese', own: 'Português' },
  { code: 'nl', name: 'Dutch', own: 'Nederlands' },
  { code: 'pl', name: 'Polish', own: 'Polski' },
  { code: 'hu', name: 'Hungarian', own: 'Magyar' },
  { code: 'cs', name: 'Czech', own: 'Čeština' },
  { code: 'bg', name: 'Bulgarian', own: 'Български' },
  { code: 'el', name: 'Greek', own: 'Ελληνικά' },
  { code: 'sv', name: 'Swedish', own: 'Svenska' },
  { code: 'da', name: 'Danish', own: 'Dansk' },
  { code: 'no', name: 'Norwegian', own: 'Norsk' },
  { code: 'fi', name: 'Finnish', own: 'Suomi' },
  { code: 'uk', name: 'Ukrainian', own: 'Українська' },
  { code: 'ru', name: 'Russian', own: 'Русский' },
  { code: 'tr', name: 'Turkish', own: 'Türkçe' },
  { code: 'ar', name: 'Arabic', own: 'العربية' },
  { code: 'hi', name: 'Hindi', own: 'हिन्दी' },
  { code: 'zh', name: 'Chinese', own: '中文' },
  { code: 'ja', name: 'Japanese', own: '日本語' },
  { code: 'ko', name: 'Korean', own: '한국어' }
]

/** A language the user chose, by its code; null for Automatic or anything unknown. */
export function spokenLanguage(code: unknown): { code: string; name: string } | null {
  if (typeof code !== 'string') return null
  return SPOKEN_LANGUAGES.find((l) => l.code === code) ?? null
}
