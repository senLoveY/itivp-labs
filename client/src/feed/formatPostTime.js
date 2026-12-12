function dateFormats(locale) {
  return {
    shortDate: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }),
    fullDate: new Intl.DateTimeFormat(locale, { dateStyle: 'long', timeStyle: 'short' }),
    dateWithYear: new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short', year: 'numeric' })
  };
}

const formats = {
  ru: { ...dateFormats('ru-RU'), now: 'только что', minutes: 'мин', hours: 'ч', yesterday: 'вчера' },
  en: { ...dateFormats('en-US'), now: 'just now', minutes: 'min', hours: 'h', yesterday: 'yesterday' }
};

export function formatPostTime(value, now, language = 'ru') {
  const format = formats[language] ?? formats.ru;
  const date = new Date(value);
  if (value == null || !Number.isFinite(date.getTime())) return null;

  const today = new Date(now);
  today.setHours(0, 0, 0, 0);
  const yesterday = new Date(today);
  yesterday.setDate(yesterday.getDate() - 1);
  const minutes = Math.max(0, Math.floor((now - date) / 60_000));

  let label;
  if (date >= today) {
    label = minutes < 1 ? format.now : minutes < 60 ? `${minutes} ${format.minutes}` : `${Math.floor(minutes / 60)} ${format.hours}`;
  } else if (date >= yesterday) {
    label = format.yesterday;
  } else {
    label = (date.getFullYear() === today.getFullYear() ? format.shortDate : format.dateWithYear).format(date);
  }
  return { label, exact: format.fullDate.format(date), dateTime: date.toISOString() };
}
