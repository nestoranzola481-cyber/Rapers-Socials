import React, { createContext, useContext, useState } from 'react';
import { TRANSLATIONS } from '../i18n/translations';

const LangContext = createContext(null);

export function LangProvider({ children }) {
  const [lang, setLangState] = useState(() => localStorage.getItem('rappers_lang') || 'es');

  const setLang = (next) => {
    setLangState(next);
    localStorage.setItem('rappers_lang', next);
  };

  const t = TRANSLATIONS[lang] || TRANSLATIONS.es;

  return (
    <LangContext.Provider value={{ lang, setLang, t }}>
      {children}
    </LangContext.Provider>
  );
}

export function useLang() {
  return useContext(LangContext);
}
