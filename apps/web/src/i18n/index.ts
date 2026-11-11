import { defaultLocale, type Locale } from './config';
import { en } from './dictionaries/en';
import { tr, type Dictionary } from './dictionaries/tr';

const dictionaries: Record<Locale, Dictionary> = { tr, en };

/** Synchronous on purpose: dictionaries are small and usable in client components. */
export function getDictionary(locale: Locale = defaultLocale): Dictionary {
  return dictionaries[locale] ?? dictionaries[defaultLocale];
}

export type { Dictionary };
export * from './config';
