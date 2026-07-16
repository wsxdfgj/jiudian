export const pad = (n: number) => String(n).padStart(2, '0');

export const toDateString = (date: Date) => `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}`;

export const parseLocalDate = (value: string) => {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return null;
  const [year, month, day] = value.split('-').map(Number);
  const date = new Date(year, month - 1, day);
  if (date.getFullYear() !== year || date.getMonth() !== month - 1 || date.getDate() !== day) return null;
  date.setHours(0, 0, 0, 0);
  return date;
};

export const addDays = (date: Date, days: number) => {
  const next = new Date(date);
  next.setDate(next.getDate() + days);
  return next;
};

export const listStayDates = (checkIn: string, checkOut: string) => {
  const start = parseLocalDate(checkIn);
  const end = parseLocalDate(checkOut);
  if (!start || !end || end <= start) return [];

  const dates: string[] = [];
  for (let date = start; date < end; date = addDays(date, 1)) {
    dates.push(toDateString(date));
  }
  return dates;
};

export const nightsBetween = (checkIn: string, checkOut: string) => listStayDates(checkIn, checkOut).length;
