'use client';

import { useEffect, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useLanguage } from '../context/LanguageContext';
import { translations } from '../lib/translations';
import ReCAPTCHA from 'react-google-recaptcha';
import { bookAppointment } from '@/lib/api';

const initialForm = {
  fullName: '', email: '', phone: '', gender: '', date: '', time: '', message: '', botField: '',
};
const captchaEnabled = process.env.NEXT_PUBLIC_FEATURE_ENABLE_RECAPTCHA === 'true';
const preferredTimes = Array.from({ length: 27 }, (_, index) => {
  const hour = String(7 + Math.floor(index / 2)).padStart(2, '0');
  return `${hour}:${index % 2 === 0 ? '00' : '30'}`;
});
const dayFormat = new Intl.DateTimeFormat('en', {
  year: 'numeric', month: '2-digit', day: '2-digit',
});
const selectClass = 'w-full min-h-10 rounded-md border border-input bg-white px-3 py-2 text-base font-normal text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

function today() {
  const parts = dayFormat.formatToParts(new Date());
  const date = Object.fromEntries(parts.map(({ type, value }) => [type, value]));
  return `${date.year}-${date.month}-${date.day}`;
}

export default function BookAppointmentPage() {
  const { language, isInteractive } = useLanguage();
  const t = translations[language];
  const [form, setForm] = useState(initialForm);
  const [captchaValue, setCaptchaValue] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submissionError, setSubmissionError] = useState(null);
  const [bookingReady, setBookingReady] = useState(false);

  useEffect(() => {
    if (!isInteractive) return;
    const current = new URL(window.location.href);
    if (current.hostname === 'www.belladentclinic.com') {
      current.hostname = 'belladentclinic.com';
      current.searchParams.set('lang', language);
      window.location.replace(current.toString());
      return;
    }
    setBookingReady(true);
  }, [isInteractive, language]);

  function handleChange(event) {
    const { name, value } = event.target;
    if (name === 'phone' && !/^[0-9+]*$/.test(value)) return;
    setForm((previous) => ({ ...previous, [name]: value }));
  }

  async function handleSubmit(event) {
    event.preventDefault();
    if (!bookingReady || form.botField || loading || submitted) return;

    const fullName = form.fullName.trim();
    if (!fullName || form.date < today()) {
      setSubmissionError('bookingCheckFields');
      return;
    }
    if (captchaEnabled && !captchaValue) {
      setSubmissionError('bookingCompleteCaptcha');
      return;
    }

    setLoading(true);
    setSubmissionError(null);
    try {
      await bookAppointment({ ...form, fullName });
      setSubmitted(true);
    } catch {
      setSubmissionError('bookingRequestFailed');
    } finally {
      setLoading(false);
    }
  }

  return (
    <section className="mx-auto max-w-2xl px-4 py-12 sm:px-6 sm:py-20">
      <h1 className="mb-4 text-4xl font-bold tracking-tight">{t.bookingRequestHeading}</h1>
      <p className="mb-8 text-slate-700">{t.bookingRequestHint}</p>
      <a href={`tel:${t.PHONE_NUMBER}`} className="mb-5 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
        {t.phoneLabel} {t.PHONE_NUMBER}
      </a>
      <p role="status" className={submitted ? 'rounded-xl border border-emerald-200 bg-emerald-50 p-5 text-emerald-950' : 'sr-only'}>
        {submitted && t.bookingRequestReceived}
      </p>
      {!submitted && (
        <form method="post" onSubmit={handleSubmit}>
          <fieldset disabled={!bookingReady || loading} className="min-w-0 space-y-5">
            <input name="botField" hidden onChange={handleChange} value={form.botField} tabIndex={-1} autoComplete="off" />
            <label className="block space-y-2 font-medium">
              <span>{t.formFullNameLabel}</span>
              <Input name="fullName" autoComplete="name" required value={form.fullName} onChange={handleChange} />
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block space-y-2 font-medium">
                <span>{t.formEmailLabel}</span>
                <Input type="email" name="email" autoComplete="email" required value={form.email} onChange={handleChange} />
              </label>
              <label className="block space-y-2 font-medium">
                <span>{t.phonePlaceholder}</span>
                <Input type="tel" name="phone" autoComplete="tel" required value={form.phone} onChange={handleChange} />
              </label>
            </div>
            <label className="block space-y-2 font-medium">
              <span>{t.bookingGenderLabel}</span>
              <select name="gender" required value={form.gender} onChange={handleChange} className={selectClass}>
                <option value="" disabled>{t.bookingChooseGender}</option>
                <option value="Male">{t.bookingMale}</option>
                <option value="Female">{t.bookingFemale}</option>
                <option value="Other">{t.bookingOther}</option>
                <option value="Prefer not to say">{t.bookingPreferNotToSay}</option>
              </select>
            </label>
            <div className="grid gap-5 sm:grid-cols-2">
              <label className="block space-y-2 font-medium">
                <span>{t.bookingDateLabel}</span>
                <Input type="date" name="date" required min={isInteractive ? today() : undefined} value={form.date} onChange={handleChange} />
              </label>
              <label className="block space-y-2 font-medium">
                <span>{t.bookingTimeLabel}</span>
                <select name="time" required value={form.time} onChange={handleChange} className={selectClass}>
                  <option value="" disabled>{t.bookingChooseTime}</option>
                  {preferredTimes.map((time) => <option key={time} value={time}>{time}</option>)}
                </select>
              </label>
            </div>
            <label className="block space-y-2 font-medium">
              <span>{t.bookingMessageLabel}</span>
              <Textarea name="message" value={form.message} onChange={handleChange} />
            </label>
            {captchaEnabled && (
              <ReCAPTCHA sitekey={process.env.NEXT_PUBLIC_RECAPTCHA_SITE_KEY} onChange={setCaptchaValue} />
            )}
            {submissionError && <p role="alert" className="text-sm text-red-800">{t[submissionError]}</p>}
            <Button type="submit" size="lg" className="w-full sm:w-auto">
              {loading ? t.formSending : t.bookingRequestAction}
            </Button>
          </fieldset>
        </form>
      )}
    </section>
  );
}
