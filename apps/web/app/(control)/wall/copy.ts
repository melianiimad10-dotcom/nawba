import type { Locale } from '@/lib/i18n/locales';
import type { WallState } from '@/lib/wall';

export interface WallCopy {
  title: string;
  live: string;
  stale: string;
  noData: string;
  full: string;
  back: string;
  hideNames: string;
  showNames: string;
  view3d: string;
  viewGrid: string;
  overview: string;
  noGroup: string;
  here: string;
  late: string;
  missing: string;
  later: string;
  nobodyMissing: string;
  nobodyExpected: string;
  range: string;
  scene: string;
  states: Record<WallState, string>;
}

export const wallCopy: Record<Locale, WallCopy> = {
  fr: {
    title: 'Écran de présence',
    live: 'En direct',
    stale: 'Données arrêtées depuis {time}',
    noData: 'Aucune donnée reçue',
    full: 'Plein écran',
    back: 'Quitter',
    hideNames: 'Masquer les noms',
    showNames: 'Afficher les noms',
    view3d: 'Vue 3D',
    viewGrid: 'Vue grille',
    overview: 'Vue d’ensemble',
    noGroup: 'Sans {group}',
    here: '{people} présents',
    late: 'En retard',
    missing: 'Absents',
    later: 'Attendus plus tard',
    nobodyMissing: 'Personne ne manque.',
    nobodyExpected: 'Personne n’est attendu aujourd’hui.',
    range: '{from}–{to} sur {count}',
    scene: 'Présence par groupe : {here} présents sur {expected}, {missing} absents',
    states: { present: 'Présent', late: 'Retard', extra: 'Hors horaire', missing: 'Absent', waiting: 'Plus tard', off: 'Non attendu' },
  },
  en: {
    title: 'Presence screen',
    live: 'Live',
    stale: 'Data stopped since {time}',
    noData: 'No data received',
    full: 'Full screen',
    back: 'Exit',
    hideNames: 'Hide names',
    showNames: 'Show names',
    view3d: '3D view',
    viewGrid: 'Grid view',
    overview: 'Overview',
    noGroup: 'No {group}',
    here: '{people} present',
    late: 'Late',
    missing: 'Missing',
    later: 'Expected later',
    nobodyMissing: 'Nobody is missing.',
    nobodyExpected: 'Nobody is expected today.',
    range: '{from}–{to} of {count}',
    scene: 'Presence by group: {here} present out of {expected}, {missing} missing',
    states: { present: 'Present', late: 'Late', extra: 'Unscheduled', missing: 'Missing', waiting: 'Later', off: 'Not expected' },
  },
  ar: {
    title: 'شاشة الحضور',
    live: 'مباشر',
    stale: 'البيانات متوقفة منذ {time}',
    noData: 'لم تصل أي بيانات',
    full: 'ملء الشاشة',
    back: 'خروج',
    hideNames: 'إخفاء الأسماء',
    showNames: 'إظهار الأسماء',
    view3d: 'عرض ثلاثي الأبعاد',
    viewGrid: 'عرض شبكي',
    overview: 'عرض عام',
    noGroup: 'بدون {group}',
    here: '{people} الحاضرون',
    late: 'المتأخرون',
    missing: 'الغائبون',
    later: 'منتظرون لاحقًا',
    nobodyMissing: 'لا أحد غائب.',
    nobodyExpected: 'لا أحد منتظر اليوم.',
    range: '{from}–{to} من {count}',
    scene: 'الحضور حسب المجموعة: الحاضرون {here} من {expected}، الغائبون {missing}',
    states: { present: 'حاضر', late: 'متأخر', extra: 'خارج الجدول', missing: 'غائب', waiting: 'لاحقًا', off: 'غير منتظر' },
  },
};
