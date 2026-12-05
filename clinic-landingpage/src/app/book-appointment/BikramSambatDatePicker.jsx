'use client';

import { useState } from 'react';
import { bookingDigits, bookingMonths, bookingYears, toBikramSambat, toGregorianDateKey } from '@/lib/booking-calendar';

export default function BikramSambatDatePicker({ language, labels, minimum, onChange, controlClass }) {
  const min = toBikramSambat(minimum);
  const [selection, setSelection] = useState({ year: min.year, month: min.month, day: '' });
  const months = bookingMonths(selection.year, language);
  const firstMonth = selection.year === min.year ? min.month : 0;
  const firstDay = selection.year === min.year && selection.month === min.month ? min.date : 1;
  const days = months[selection.month].days;

  function update(year, month, day = '') {
    setSelection({ year, month, day });
    onChange(day ? toGregorianDateKey(year, month, Number(day)) : '');
  }

  function changeYear(event) {
    const year = Number(event.target.value);
    const month = year === min.year ? Math.max(selection.month, min.month) : selection.month;
    update(year, month);
  }

  return (
    <fieldset className="min-w-0 space-y-2">
      <legend className="font-medium">{labels.bookingDateLabel}</legend>
      <div className="grid grid-cols-[minmax(0,0.9fr)_minmax(0,1.5fr)_minmax(0,1fr)] gap-2 sm:gap-3">
        <label className="min-w-0 space-y-1">
          <span className="text-sm text-slate-700">{labels.bookingDay}</span>
          <select className={controlClass} name="bookingDay" value={selection.day} required
            onChange={(event) => update(selection.year, selection.month, event.target.value)}
          >
            <option value="" disabled>{labels.bookingDay}</option>
            {Array.from({ length: days }, (_, index) => index + 1).map((day) => (
              <option key={day} value={day} disabled={day < firstDay}>{bookingDigits(day, language)}</option>
            ))}
          </select>
        </label>
        <label className="min-w-0 space-y-1">
          <span className="text-sm text-slate-700">{labels.bookingMonth}</span>
          <select className={controlClass} name="bookingMonth" value={selection.month}
            onChange={(event) => update(selection.year, Number(event.target.value))}
          >
            {months.map(({ name }, month) => (
              <option key={month} value={month} disabled={month < firstMonth}>{name}</option>
            ))}
          </select>
        </label>
        <label className="min-w-0 space-y-1">
          <span className="text-sm text-slate-700">{labels.bookingYear}</span>
          <select className={controlClass} name="bookingYear" value={selection.year} onChange={changeYear}>
            {bookingYears(min.year).map((year) => (
              <option key={year} value={year}>{bookingDigits(year, language)}</option>
            ))}
          </select>
        </label>
      </div>
    </fieldset>
  );
}
