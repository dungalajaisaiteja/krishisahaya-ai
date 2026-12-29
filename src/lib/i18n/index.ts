import type { SupportedLanguage } from "../constants";
import en from "./en.json";
import te from "./te.json";
import hi from "./hi.json";
import ta from "./ta.json";
import mr from "./mr.json";

export type TranslationBundle = typeof en;
export type TranslationKey = keyof TranslationBundle;

const BUNDLES: Record<SupportedLanguage, TranslationBundle> = {
  en,
  te,
  hi,
  ta,
  mr,
};

export function getTranslations(lang: SupportedLanguage): TranslationBundle {
  return BUNDLES[lang] ?? BUNDLES.en;
}

export function t(lang: SupportedLanguage, key: TranslationKey): string {
  return BUNDLES[lang]?.[key] ?? BUNDLES.en[key] ?? key;
}
