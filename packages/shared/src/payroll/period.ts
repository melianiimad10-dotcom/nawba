/**
 * Paid calendar days of a YYYY-MM month for someone hired on `startDate`
 * (YYYY-MM-DD), hiring day included. Zero when the hire comes after the month.
 */
export function paidCalendarDays(month: string, startDate: string) {
  const [year = 0, monthNumber = 0] = month.split('-').map(Number);
  const daysInMonth = new Date(Date.UTC(year, monthNumber, 0)).getUTCDate();
  const startMonth = startDate.slice(0, 7);
  if (startMonth > month) return { paidDays: 0, daysInMonth };
  if (startMonth < month) return { paidDays: daysInMonth, daysInMonth };
  return { paidDays: daysInMonth - Number(startDate.slice(8, 10)) + 1, daysInMonth };
}
