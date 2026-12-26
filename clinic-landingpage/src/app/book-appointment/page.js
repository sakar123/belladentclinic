'use client';

import { useEffect, useRef, useState } from 'react';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
import { Button } from '@/components/ui/button';
import { useLanguage } from '../context/LanguageContext';
import { clinicPhoneHref, translations } from '../lib/translations';
import ReCAPTCHA from 'react-google-recaptcha';
import { bookAppointment } from '@/lib/api';
import { bookingDigits, clinicToday } from '@/lib/booking-calendar';
import BikramSambatDatePicker from './BikramSambatDatePicker';

const initialForm = {
  fullName: '', email: '', phone: '', gender: '', date: '', time: '', message: '', botField: '',
};
const captchaEnabled = process.env.NEXT_PUBLIC_FEATURE_ENABLE_RECAPTCHA === 'true';
const preferredTimes = Array.from({ length: 27 }, (_, index) => {
  const hour = String(7 + Math.floor(index / 2)).padStart(2, '0');
  return `${hour}:${index % 2 === 0 ? '00' : '30'}`;
});
const selectClass = 'w-full min-h-11 rounded-md border border-input bg-white px-2 py-2 text-base font-normal text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring';

export default function BookAppointmentPage() {
  const { language, isInteractive } = useLanguage();
  const t = translations[language];
  const [form, setForm] = useState(initialForm);
  const [captchaValue, setCaptchaValue] = useState(null);
  const [loading, setLoading] = useState(false);
  const [submitted, setSubmitted] = useState(false);
  const [submissionError, setSubmissionError] = useState(null);
  const [bookingReady, setBookingReady] = useState(false);
  const submission = useRef(null);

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
    if (!fullName || form.date < clinicToday()) {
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
      const payload = { ...form, fullName };
      const fields = JSON.stringify(payload);
      if (submission.current?.fields !== fields) {
        submission.current = { fields, id: crypto.randomUUID() };
      }
      await bookAppointment({ ...payload, submissionId: submission.current.id });
      submission.current = null;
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
      <a href={clinicPhoneHref} className="mb-5 inline-flex min-h-11 items-center font-medium text-primary underline underline-offset-4">
        {t.bookingCallReception}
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
            <div className="grid gap-5 sm:grid-cols-[minmax(0,2fr)_minmax(0,1fr)]">
              {bookingReady && (
                <BikramSambatDatePicker
                  language={language}
                  labels={t}
                  minimum={clinicToday()}
                  onChange={(date) => setForm((previous) => ({ ...previous, date }))}
                  controlClass={selectClass}
                />
              )}
              <label className="block self-end space-y-2 font-medium">
                <span>{t.bookingTimeLabel}</span>
                <select name="time" required value={form.time} onChange={handleChange} className={selectClass}>
                  <option value="" disabled>{t.bookingChooseTime}</option>
                  {preferredTimes.map((time) => <option key={time} value={time}>{bookingDigits(time, language)}</option>)}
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
