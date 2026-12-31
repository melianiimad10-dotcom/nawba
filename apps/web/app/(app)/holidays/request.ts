import type { AddedHolidaysDto, AddHolidaysInput } from '@nawba/shared';

/** Returns the answer, or the HTTP status of the refusal (0 without an answer). */
async function send<T>(path: string, init: RequestInit): Promise<{ data: T } | { status: number }> {
  try {
    const response = await fetch(`/api/holidays${path}`, init);
    return response.ok ? { data: (await response.json()) as T } : { status: response.status };
  } catch {
    return { status: 0 };
  }
}

export const addHolidays = (input: AddHolidaysInput) =>
  send<AddedHolidaysDto>('', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(input),
  });

export const removeHoliday = (id: string) =>
  send<{ removed: true }>(`/${id}`, { method: 'DELETE' });
