import type { AttendanceEventType, MyAttendanceDayDto } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';

type Movement = 'in' | 'break' | 'exit' | 'out';
type Answer = Movement | 'none' | 'leave' | 'off';

const SENTENCES: Record<Locale, Record<Answer, string>> = {
  fr: {
    in: 'Oui, votre arrivée est enregistrée à {time}.',
    break: 'Oui, et vous êtes en pause depuis {time}.',
    exit: 'Oui, avec une sortie temporaire à {time}.',
    out: 'Votre journée est terminée : sortie à {time}.',
    none: 'Non, aucune arrivée enregistrée aujourd’hui.',
    leave: 'Vous êtes en congé aujourd’hui.',
    off: 'Rien n’est prévu pour vous aujourd’hui.',
  },
  en: {
    in: 'Yes, your arrival is recorded at {time}.',
    break: 'Yes, and you have been on a break since {time}.',
    exit: 'Yes, with a temporary exit at {time}.',
    out: 'Your day is over: you left at {time}.',
    none: 'No arrival is recorded today.',
    leave: 'You are on leave today.',
    off: 'Nothing is planned for you today.',
  },
  ar: {
    in: 'نعم، سُجّل وصولك على الساعة {time}.',
    break: 'نعم، وأنت في استراحة منذ {time}.',
    exit: 'نعم، مع خروج مؤقت على الساعة {time}.',
    out: 'انتهى يومك: خرجت على الساعة {time}.',
    none: 'لا، لم يُسجَّل أي وصول اليوم.',
    leave: 'أنت في عطلة اليوم.',
    off: 'لا يوجد شيء مبرمج لك اليوم.',
  },
};

const QUESTIONS: Record<Locale, string> = {
  fr: 'Mon arrivée est-elle enregistrée ?',
  en: 'Am I checked in?',
  ar: 'هل سُجّل وصولي؟',
};

const WAITING: Record<Locale, string> = {
  fr: 'Pointage de {time} gardé sur cet appareil, pas encore envoyé.',
  en: 'The {time} punch is kept on this device and not sent yet.',
  ar: 'تسجيل الساعة {time} محفوظ على هذا الجهاز ولم يُرسل بعد.',
};

const MOVEMENTS: Record<AttendanceEventType, Movement> = {
  check_in: 'in',
  return: 'in',
  break_end: 'in',
  break_start: 'break',
  temporary_exit: 'exit',
  check_out: 'out',
};

const put = (text: string, time: string) => text.replace('{time}', time);

/** The question that the panel answers. */
export const nowQuestion = (locale: Locale): string => QUESTIONS[locale];

/** One sentence: am I checked in? `time` writes an instant for the reader. */
export function nowAnswer(
  today: Pick<MyAttendanceDayDto, 'status' | 'checkInAt' | 'checkOutAt' | 'events'>,
  locale: Locale,
  time: (iso: string) => string,
): string {
  const words = SENTENCES[locale];
  if (today.checkOutAt) return put(words.out, time(today.checkOutAt));
  const events = [...today.events].sort((a, b) => a.occurredAt.localeCompare(b.occurredAt));
  const arrivedAt = today.checkInAt ?? events.find(({ type }) => type === 'check_in')?.occurredAt;
  if (!arrivedAt) {
    if (today.status === 'on_leave') return words.leave;
    return today.status === 'off' ? words.off : words.none;
  }
  const last = events.at(-1);
  const movement = last ? MOVEMENTS[last.type] : 'in';
  return movement === 'in' || !last
    ? put(words.in, time(arrivedAt))
    : put(words[movement], time(last.occurredAt));
}

/** A punch kept on the device is not recorded yet, and must not look like it. */
export const waitingAnswer = (locale: Locale, time: string): string => put(WAITING[locale], time);
