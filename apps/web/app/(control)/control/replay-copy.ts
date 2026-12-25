import type { Locale } from '@/lib/i18n/locales';

export interface ReplayCopy {
  open: string;
  close: string;
  label: string;
  region: string;
  day: string;
  previous: string;
  next: string;
  play: string;
  pause: string;
  speed: string;
  time: string;
  timeText: string;
  loading: string;
  error: string;
  session: string;
  retry: string;
  empty: string;
  noPunch: string;
  truncated: string;
  noEvents: string;
  events: string;
  late: string;
  others: string;
  lanes: Record<'onSite' | 'expected' | 'arrivals' | 'late' | 'departures', string>;
  keys: string;
}

export const replayCopy: Record<Locale, ReplayCopy> = {
  fr: {
    open: 'Rejouer',
    close: 'Revenir au direct',
    label: 'Journée enregistrée du {date}. Ce n’est pas le direct.',
    region: 'Rejouer une journée',
    day: 'Jour',
    previous: 'Jour précédent',
    next: 'Jour suivant',
    play: 'Lecture',
    pause: 'Pause',
    speed: 'Vitesse',
    time: 'Heure rejouée',
    timeText: '{time}, {count} sur place',
    loading: 'Lecture des pointages…',
    error: 'La journée n’a pas pu être lue. Ce n’est pas une journée vide.',
    session: 'Votre session a expiré. Reconnectez-vous.',
    retry: 'Réessayer',
    empty: 'Journée vide : aucun horaire prévu et aucun pointage enregistré.',
    noPunch: 'Aucun pointage enregistré ce jour-là. Seuls les horaires prévus sont rejoués.',
    truncated: 'Journée trop volumineuse : une partie du personnel ou des pointages manque.',
    noEvents: 'Aucun pointage à cette heure.',
    events: 'Pointages rejoués',
    late: 'Entrée en retard',
    others: 'et {count} de plus',
    lanes: { onSite: 'Sur place', expected: 'Attendus', arrivals: 'Entrées', late: 'dont retards', departures: 'Sorties' },
    keys: 'Espace : lecture ou pause. Flèches : 5 min, avec Maj 30 min. Début et Fin : bornes de la journée.',
  },
  en: {
    open: 'Replay',
    close: 'Back to live',
    label: 'Recorded day of {date}. This is not live.',
    region: 'Replay a day',
    day: 'Day',
    previous: 'Previous day',
    next: 'Next day',
    play: 'Play',
    pause: 'Pause',
    speed: 'Speed',
    time: 'Replayed time',
    timeText: '{time}, {count} on site',
    loading: 'Reading the punches…',
    error: 'The day could not be read. This is not an empty day.',
    session: 'Your session has expired. Sign in again.',
    retry: 'Try again',
    empty: 'Empty day: no planned shift and no recorded punch.',
    noPunch: 'No punch was recorded that day. Only the planned shifts are replayed.',
    truncated: 'This day is too large: some staff or punches are missing.',
    noEvents: 'No punch at this time.',
    events: 'Replayed punches',
    late: 'Late check-in',
    others: 'and {count} more',
    lanes: { onSite: 'On site', expected: 'Expected', arrivals: 'Check-ins', late: 'of which late', departures: 'Check-outs' },
    keys: 'Space: play or pause. Arrows: 5 min, 30 min with Shift. Home and End: start and end of the day.',
  },
  ar: {
    open: 'إعادة عرض يوم',
    close: 'العودة إلى المباشر',
    label: 'يوم مسجل: {date}. هذا ليس بثًا مباشرًا.',
    region: 'إعادة عرض يوم',
    day: 'اليوم',
    previous: 'اليوم السابق',
    next: 'اليوم التالي',
    play: 'تشغيل',
    pause: 'إيقاف مؤقت',
    speed: 'السرعة',
    time: 'الوقت المعروض',
    timeText: '{time}، في مكان العمل: {count}',
    loading: 'جارٍ قراءة التسجيلات…',
    error: 'تعذرت قراءة هذا اليوم. هذا لا يعني أنه يوم فارغ.',
    session: 'انتهت الجلسة. سجّل الدخول من جديد.',
    retry: 'إعادة المحاولة',
    empty: 'يوم فارغ: لا يوجد دوام مقرر ولا أي تسجيل.',
    noPunch: 'لا يوجد أي تسجيل في هذا اليوم. يُعرض الدوام المقرر فقط.',
    truncated: 'بيانات هذا اليوم كثيرة: ينقص بعض الموظفين أو التسجيلات.',
    noEvents: 'لا توجد تسجيلات في هذا الوقت.',
    events: 'التسجيلات المعروضة',
    late: 'دخول متأخر',
    others: 'و{count} آخرون',
    lanes: { onSite: 'في مكان العمل', expected: 'المنتظرون', arrivals: 'الدخول', late: 'منها المتأخر', departures: 'الخروج' },
    keys: 'المسافة: تشغيل أو إيقاف. الأسهم: 5 دقائق، ومع Shift ‏30 دقيقة. Home وEnd: بداية اليوم ونهايته.',
  },
};
