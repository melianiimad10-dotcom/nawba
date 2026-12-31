import type { AttendanceEventType, AttendanceSource } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';

export interface ControlCopy {
  title: string;
  back: string;
  live: string;
  stale: string;
  full: string;
  presence: string;
  onSite: string;
  expected: string;
  late: string;
  absent: string;
  branches: string;
  country: string;
  noPosition: string;
  coverage: Record<'good' | 'warn' | 'bad' | 'idle', string>;
  events: string;
  noEvents: string;
  register: string;
  verify: string;
  verifying: string;
  intact: string;
  altered: string;
  unknown: string;
  entries: string;
  verifiedAt: string;
  cameras: string;
  openCameras: string;
  map: string;
  types: Record<AttendanceEventType, string>;
  sources: Record<AttendanceSource, string>;
}

export const controlCopy: Record<Locale, ControlCopy> = {
  fr: {
    title: 'Centre de contrôle',
    back: 'Quitter',
    live: 'En direct',
    stale: 'Données figées depuis {time}',
    full: 'Plein écran',
    presence: 'Présence',
    onSite: 'Sur place',
    expected: 'Attendus à cette heure',
    late: 'Retards',
    absent: 'Absents',
    branches: 'Agences',
    country: 'Tout le pays',
    noPosition: 'Position non renseignée',
    coverage: { good: 'Effectif normal', warn: 'Effectif réduit', bad: 'Sous-effectif', idle: 'Hors horaire' },
    events: 'Pointages',
    noEvents: 'Aucun pointage aujourd’hui.',
    register: 'Registre scellé',
    verify: 'Vérifier',
    verifying: 'Vérification…',
    intact: 'Intact',
    altered: '{count} anomalie(s)',
    unknown: 'Non vérifié',
    entries: '{count} entrées',
    verifiedAt: 'Vérifié à {time}',
    cameras: 'Caméras',
    openCameras: 'Ouvrir le mur d’images',
    map: 'Carte des agences en Algérie',
    types: { check_in: 'Entrée', check_out: 'Sortie', break_start: 'Début de pause', break_end: 'Fin de pause', temporary_exit: 'Sortie temporaire', return: 'Retour' },
    sources: { kiosk: 'Borne', mobile: 'Mobile', manual: 'Manuel', rfid: 'NFC', pin: 'Code', qr: 'QR', web: 'Web' },
  },
  ar: {
    title: 'مركز التحكم',
    back: 'خروج',
    live: 'مباشر',
    stale: 'البيانات متوقفة منذ {time}',
    full: 'ملء الشاشة',
    presence: 'الحضور',
    onSite: 'في مكان العمل',
    expected: 'المنتظرون في هذه الساعة',
    late: 'المتأخرون',
    absent: 'الغائبون',
    branches: 'الفروع',
    country: 'كامل الوطن',
    noPosition: 'الموقع غير محدد',
    coverage: { good: 'عدد عادي', warn: 'عدد منخفض', bad: 'نقص في العمال', idle: 'خارج الدوام' },
    events: 'التسجيلات',
    noEvents: 'لا توجد تسجيلات اليوم.',
    register: 'السجل المختوم',
    verify: 'تحقق',
    verifying: 'جارٍ التحقق…',
    intact: 'سليم',
    altered: 'عدد الاختلافات: {count}',
    unknown: 'لم يُتحقق منه',
    entries: 'عدد القيود: {count}',
    verifiedAt: 'تم التحقق على {time}',
    cameras: 'الكاميرات',
    openCameras: 'فتح شاشة الكاميرات',
    map: 'خريطة الفروع في الجزائر',
    types: { check_in: 'دخول', check_out: 'خروج', break_start: 'بداية استراحة', break_end: 'نهاية استراحة', temporary_exit: 'خروج مؤقت', return: 'عودة' },
    sources: { kiosk: 'جهاز', mobile: 'هاتف', manual: 'يدوي', rfid: 'NFC', pin: 'رمز', qr: 'QR', web: 'ويب' },
  },
  en: {
    title: 'Control centre',
    back: 'Exit',
    live: 'Live',
    stale: 'Data frozen since {time}',
    full: 'Full screen',
    presence: 'Presence',
    onSite: 'On site',
    expected: 'Expected now',
    late: 'Late',
    absent: 'Absent',
    branches: 'Branches',
    country: 'Whole country',
    noPosition: 'No position set',
    coverage: { good: 'Normal staffing', warn: 'Reduced staffing', bad: 'Understaffed', idle: 'Outside hours' },
    events: 'Attendance events',
    noEvents: 'No events today.',
    register: 'Sealed register',
    verify: 'Verify',
    verifying: 'Verifying…',
    intact: 'Intact',
    altered: '{count} anomalies',
    unknown: 'Not verified',
    entries: '{count} entries',
    verifiedAt: 'Verified at {time}',
    cameras: 'Cameras',
    openCameras: 'Open the camera wall',
    map: 'Map of the branches in Algeria',
    types: { check_in: 'Check-in', check_out: 'Check-out', break_start: 'Break start', break_end: 'Break end', temporary_exit: 'Temporary exit', return: 'Return' },
    sources: { kiosk: 'Kiosk', mobile: 'Mobile', manual: 'Manual', rfid: 'NFC', pin: 'PIN', qr: 'QR', web: 'Web' },
  },
};
