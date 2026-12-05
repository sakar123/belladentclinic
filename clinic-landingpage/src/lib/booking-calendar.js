import NepaliDateModule, { dateConfigMap } from 'nepali-date-converter';

const NepaliDate = NepaliDateModule.default ?? NepaliDateModule;
const kathmanduDate = new Intl.DateTimeFormat('en', {
  timeZone: 'Asia/Kathmandu', year: 'numeric', month: '2-digit', day: '2-digit',
});

const nepaliMonths = [
  'वैशाख', 'जेठ', 'असार', 'साउन', 'भदौ', 'असोज',
  'कात्तिक', 'मंसिर', 'पुस', 'माघ', 'फागुन', 'चैत',
];

export function clinicToday(instant = new Date()) {
  const parts = Object.fromEntries(kathmanduDate.formatToParts(instant).map(({ type, value }) => [type, value]));
  return `${parts.year}-${parts.month}-${parts.day}`;
}

export function toBikramSambat(dateKey) {
  const [year, month, day] = dateKey.split('-').map(Number);
  const date = new Date(year, month - 1, day, 12);
  return NepaliDate.fromAD(date).getDateObject().BS;
}

export function toGregorianDateKey(year, month, day) {
  const ad = new NepaliDate(year, month, day).getDateObject().AD;
  return `${ad.year}-${String(ad.month + 1).padStart(2, '0')}-${String(ad.date).padStart(2, '0')}`;
}

export function bookingYears(minimumYear) {
  return Object.keys(dateConfigMap).map(Number).filter((year) => year >= minimumYear);
}

export function bookingMonths(year, language) {
  return Object.entries(dateConfigMap[year]).map(([name, days], month) => ({
    name: language === 'ne' ? nepaliMonths[month] : name,
    days,
  }));
}

export function bookingDigits(value, language) {
  const text = String(value);
  return language === 'ne' ? text.replace(/[0-9]/g, (digit) => '०१२३४५६७८९'[Number(digit)]) : text;
}
