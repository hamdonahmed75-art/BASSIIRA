import { useEffect, useState } from 'react';
import { Analytics } from '@vercel/analytics/react';
import { SupportedLanguage } from './types';
import { isRtlLanguage } from './i18n/translations';
import { ErrorBoundary } from './components/ErrorBoundary';
import { LanguageSelector } from './components/LanguageSelector';
import { Dashboard } from './components/Dashboard';

const LOCAL_LANG_KEY = 'baseera_preferred_language';
const LOCAL_ONBOARDED_KEY = 'baseera_language_selected';

function getStoredLanguage(): SupportedLanguage {
  try {
    const val = localStorage.getItem(LOCAL_LANG_KEY);
    if (val === 'ar' || val === 'darija' || val === 'fr' || val === 'en') {
      return val;
    }
  } catch {
    // Ignore storage access errors
  }
  return 'darija';
}

function isLanguageChosen(): boolean {
  try {
    return localStorage.getItem(LOCAL_ONBOARDED_KEY) === 'true';
  } catch {
    return false;
  }
}

function BaseeraApp() {
  const [language, setLanguage] = useState<SupportedLanguage>(() => getStoredLanguage());
  const [hasChosenLanguage, setHasChosenLanguage] = useState<boolean>(() => isLanguageChosen());

  useEffect(() => {
    const rtl = isRtlLanguage(language);
    document.documentElement.dir = rtl ? 'rtl' : 'ltr';
    document.documentElement.lang = language === 'darija' ? 'ar-MA' : language;
  }, [language]);

  const handleSelectLanguage = (lang: SupportedLanguage) => {
    setLanguage(lang);
    setHasChosenLanguage(true);
    try {
      localStorage.setItem(LOCAL_LANG_KEY, lang);
      localStorage.setItem(LOCAL_ONBOARDED_KEY, 'true');
    } catch {
      // Ignore storage access errors
    }
  };

  if (!hasChosenLanguage) {
    return (
      <LanguageSelector
        mode="onboarding"
        currentLanguage={language}
        onSelectLanguage={handleSelectLanguage}
      />
    );
  }

  return (
    <Dashboard
      language={language}
      onSelectLanguage={handleSelectLanguage}
    />
  );
}

export default function App() {
  return (
    <ErrorBoundary>
      <BaseeraApp />
      <Analytics />
    </ErrorBoundary>
  );
}
