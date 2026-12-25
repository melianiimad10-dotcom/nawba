export const LESSON_MINUTES = 510;
const USUAL_START = 8 * 60;

/** Lessons at the usual hours, or around now when the demonstration is given outside them. */
export function lessonStart(minuteOfDay: number): number {
  if (minuteOfDay >= USUAL_START + 15 && minuteOfDay < USUAL_START + LESSON_MINUTES - 30) return USUAL_START;
  return Math.max(0, Math.floor(minuteOfDay / 30) * 30 - 30);
}
