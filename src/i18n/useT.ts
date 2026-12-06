import { useAppStore } from '../store/useAppStore';
import { TRANSLATIONS, type Translations } from './translations';

export function useT(): Translations {
  const lang = useAppStore((s) => s.lang);
  return TRANSLATIONS[lang];
}
