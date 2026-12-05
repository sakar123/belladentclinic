'use client';

import { useLanguage } from '../context/LanguageContext';
import { translations } from '../lib/translations';

export default function ReviewInvite() {
  const { language } = useLanguage();
  return (
    <div className="mx-auto mt-12 max-w-6xl px-6">
      <a
        href="/review-us/"
        className="inline-flex min-h-11 items-center rounded-md px-3 py-2 font-medium text-primary underline-offset-4 hover:underline"
      >
        {translations[language].reviewFollowTitle}
      </a>
    </div>
  );
}
