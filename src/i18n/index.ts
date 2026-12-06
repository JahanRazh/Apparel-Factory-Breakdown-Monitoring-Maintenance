import { en } from "./en";
import { si } from "./si";
import type { SupportedLanguage } from "@/types/auth";

export const dictionaries = {
  en,
  si,
} as const;

export function getNestedTranslation(
  lang: SupportedLanguage,
  key: string
): string {
  const dict = dictionaries[lang] ?? dictionaries.en;
  const parts = key.split(".");
  let current: unknown = dict;

  for (const part of parts) {
    if (current && typeof current === "object" && part in current) {
      current = (current as Record<string, unknown>)[part];
    } else {
      return key;
    }
  }

  return typeof current === "string" ? current : key;
}
