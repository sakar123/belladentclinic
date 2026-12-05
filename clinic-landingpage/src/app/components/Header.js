'use client';

import { Menu, X } from 'lucide-react';
import { useLanguage } from '../context/LanguageContext';
import { translations } from '../lib/translations';

const navigationLinks = [
  { href: '/', key: 'navHome' },
  { href: '/about/', key: 'navAbout' },
  { href: '/services/', key: 'navServices' },
  { href: '/get-directions/', key: 'navGetDirections' },
  { href: '/contact/', key: 'navContact' },
];

export default function Header() {
  const { language, toggleLanguage, isInteractive } = useLanguage();
  const t = translations[language];

  return (
    <header className="fixed top-0 left-0 right-0 z-50 bg-background/80 backdrop-blur-md shadow-sm">
      <div className="container mx-auto flex h-20 items-center justify-between px-6">
        <a href="/" className="text-2xl font-bold text-primary">
          BellaDent
        </a>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center space-x-8">
          {navigationLinks.map(({ href, key }) => (
            <a key={href} href={href} className="text-lg font-medium text-foreground hover:text-primary transition-colors">
              {t[key]}
            </a>
          ))}
        </nav>

        <div className="flex items-center space-x-4">
          <button
            type="button"
            onClick={toggleLanguage}
            disabled={!isInteractive}
            aria-label={language === 'en' ? 'Switch to Nepali' : 'अङ्ग्रेजीमा बदल्नुहोस्'}
            className="inline-flex min-h-11 min-w-11 items-center justify-center rounded-md text-sm font-semibold text-muted-foreground hover:text-primary focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
          >
            {language === 'en' ? 'ने' : 'EN'}
          </button>
          <a href="/book-appointment/" className="hidden md:inline-block bg-primary text-primary-foreground px-6 py-2 rounded-lg font-semibold hover:bg-primary/90 transition-colors">
            {t.bookNow}
          </a>
          <details className="group md:hidden">
            <summary
              aria-label={language === 'en' ? 'Toggle menu' : 'मेनु खोल्नुहोस्'}
              className="flex min-h-11 min-w-11 cursor-pointer list-none items-center justify-center rounded-md [&::-webkit-details-marker]:hidden"
            >
              <Menu aria-hidden="true" className="h-6 w-6 group-open:hidden" />
              <X aria-hidden="true" className="hidden h-6 w-6 group-open:block" />
            </summary>
            <nav className="absolute inset-x-0 top-full flex max-h-[calc(100dvh-5rem)] flex-col items-stretch overflow-auto border-b bg-background px-6 py-3 shadow-md">
              {navigationLinks.map(({ href, key }) => (
                <a key={href} href={href} className="flex min-h-11 items-center px-3 font-medium hover:text-primary">
                  {t[key]}
                </a>
              ))}
              <a href="/book-appointment/" className="mt-2 flex min-h-11 items-center justify-center rounded-lg bg-primary px-4 py-2 font-semibold text-primary-foreground">
                {t.bookNow}
              </a>
            </nav>
          </details>
        </div>
      </div>

    </header>
  );
}
