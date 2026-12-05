'use client';

import { createContext, useContext, useEffect, useState } from 'react';

const LanguageContext = createContext();
const languagePreference = 'belladent-language';

export function LanguageProvider({ children }) {
  const [language, setLanguage] = useState('en');
  const [isInteractive, setIsInteractive] = useState(false);

  useEffect(() => {
    const url = new URL(window.location.href);
    const requestedLanguage = url.searchParams.get('lang');
    if (requestedLanguage === 'en' || requestedLanguage === 'ne') {
      setLanguage(requestedLanguage);
      url.searchParams.delete('lang');
      window.history.replaceState(window.history.state, '', url.toString());
      setIsInteractive(true);
      return;
    }
    try {
      if (localStorage.getItem(languagePreference) === 'ne') setLanguage('ne');
    } catch {
      // The language switch still works for this page when browser storage is unavailable.
    }
    setIsInteractive(true);
  }, []);

  useEffect(() => {
    if (!isInteractive) return;
    document.documentElement.lang = language;
    try {
      localStorage.setItem(languagePreference, language);
    } catch {
      // The current page still uses the selected language.
    }
  }, [isInteractive, language]);

  const toggleLanguage = () => {
    setLanguage((prev) => (prev === 'en' ? 'ne' : 'en'));
  };

  return (
    <LanguageContext.Provider value={{ language, toggleLanguage, isInteractive }}>
      {children}
    </LanguageContext.Provider>
  );
}

export function useLanguage() {
  return useContext(LanguageContext);
}
