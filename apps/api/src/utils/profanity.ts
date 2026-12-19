import badwords from "indonesian-badwords";

/**
 * Filter kata tidak sopan menggunakan `indonesian-badwords` (drizki/indonesian-badwords).
 * Mendukung leetspeak, evasion, fuzzy matching, dan pengecualian frasa aman (scoped exceptions).
 */
export function containsProfanity(text: string): boolean {
  if (!text || !text.trim()) return false;
  return badwords.flag(text);
}
