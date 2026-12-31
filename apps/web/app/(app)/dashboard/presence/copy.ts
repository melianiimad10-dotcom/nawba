import type { AttendanceEventType, AttendanceSource } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/locales';
import type { SortKey } from './model';
import type { StateGroup, StateKey } from './state';

interface PresenceCopy {
  title: string;
  live: string;
  past: string;
  staleSince: string;
  connecting: string;
  staleNetwork: string;
  staleSession: string;
  figures: Record<'onSite' | 'expected' | 'late' | 'absent' | 'peakOnSite' | 'peakPlanned', string>;
  notes: Record<'paused' | 'overrun' | 'lateTotal' | 'afterGrace', string>;
  branch: string;
  allBranches: string;
  state: string;
  allStates: string;
  sort: string;
  sorts: Record<SortKey, string>;
  zoom: Record<'label' | 'day' | 'work' | 'recent' | 'in' | 'out' | 'back' | 'forward', string>;
  chart: string;
  help: string;
  now: string;
  lastReading: string;
  onSiteOfPlanned: string;
  groups: Record<StateGroup, string>;
  states: Record<StateKey, string>;
  legend: Record<
    'planned' | 'present' | 'break' | 'exit' | 'deviation' | 'missing' | 'unknown' | 'curve',
    string
  >;
  empty: string;
  noMatch: string;
  truncated: string;
  close: string;
  openEmployee: string;
  shift: string;
  noShift: string;
  lateBy: string;
  earlyBy: string;
  events: string;
  noEvent: string;
  odd: string;
  types: Record<AttendanceEventType, string>;
  sources: Record<AttendanceSource, string>;
  announce: string;
  more: string;
}

export const presenceCopy: Record<Locale, PresenceCopy> = {
  fr: {
    title: 'Présence',
    live: 'En direct',
    past: 'Journée passée',
    staleSince: 'Données de {time}',
    connecting: 'Connexion',
    staleNetwork: 'Le serveur ne répond pas. L’affichage est arrêté à cette heure.',
    staleSession: 'Votre session a expiré. Reconnectez-vous pour reprendre le direct.',
    figures: {
      onSite: 'Sur place',
      expected: 'Attendus à cette heure',
      late: 'En retard',
      absent: 'Absents',
      peakOnSite: 'Maximum sur place',
      peakPlanned: 'Maximum prévu',
    },
    notes: {
      paused: '{count} en pause ou sortis',
      overrun: '{count} au-delà de l’horaire',
      lateTotal: '{minutes} min au total',
      afterGrace: 'Tolérance dépassée',
    },
    branch: 'Site',
    allBranches: 'Tous les sites',
    state: 'État',
    allStates: 'Tous les états',
    sort: 'Trier par',
    sorts: { state: 'État', arrival: 'Arrivée', name: 'Nom' },
    zoom: {
      label: 'Période affichée',
      day: 'Jour',
      work: 'Heures de travail',
      recent: '3 dernières heures',
      in: 'Zoom avant',
      out: 'Zoom arrière',
      back: 'Plus tôt',
      forward: 'Plus tard',
    },
    chart: 'Heure examinée',
    help: 'Glisser pour se déplacer, Ctrl + molette pour zoomer. Au clavier : flèches pour l’heure et la ligne, Maj + flèches pour se déplacer, + et − pour zoomer, Entrée pour le détail.',
    now: 'Maintenant',
    lastReading: 'Dernière lecture',
    onSiteOfPlanned: '{onSite} sur place / {planned} prévus',
    groups: {
      onSite: 'Sur place',
      paused: 'En pause ou sorti',
      missing: 'Absent',
      unsure: 'Sortie non pointée',
      waiting: 'Attendu',
      left: 'Parti',
      away: 'Congé ou repos',
    },
    states: {
      present: 'Sur place',
      overrun: 'Hors horaire',
      break: 'En pause',
      exit: 'Sorti',
      unknown: 'Sortie non pointée',
      before: 'Attendu',
      due: 'Attendu',
      missing: 'Non arrivé',
      absent: 'Absent',
      left: 'Parti',
      planned: 'Prévu',
      over: 'Fin prévue',
      leave: 'En congé',
      off: 'Repos',
    },
    legend: {
      planned: 'Horaire prévu',
      present: 'Présence pointée',
      break: 'Pause',
      exit: 'Sortie temporaire',
      deviation: 'Retard, départ anticipé',
      missing: 'Absence',
      unknown: 'Incertain',
      curve: 'Effectif prévu',
    },
    empty: 'Aucun employé dans votre périmètre.',
    noMatch: 'Aucun employé ne correspond à ces filtres.',
    truncated: 'La liste est limitée. Choisissez un site pour tout voir.',
    close: 'Fermer le détail',
    openEmployee: 'Ouvrir la fiche',
    shift: 'Horaire prévu',
    noShift: 'Aucun horaire prévu',
    lateBy: 'Retard : {minutes} min',
    earlyBy: 'Départ anticipé : {minutes} min',
    events: 'Pointages',
    noEvent: 'Aucun pointage.',
    odd: 'Hors séquence',
    types: {
      check_in: 'Arrivée',
      check_out: 'Départ',
      break_start: 'Début de pause',
      break_end: 'Fin de pause',
      temporary_exit: 'Sortie temporaire',
      return: 'Retour',
    },
    sources: {
      kiosk: 'Borne',
      mobile: 'Mobile',
      web: 'Web',
      manual: 'Saisie manuelle',
      rfid: 'NFC',
      pin: 'Code PIN',
      qr: 'QR',
    },
    announce: '{time}, {name} : {type} ({source})',
    more: 'et {count} autres pointages',
  },
  ar: {
    title: 'الحضور',
    live: 'مباشر',
    past: 'يوم سابق',
    staleSince: 'بيانات الساعة {time}',
    connecting: 'جارٍ الاتصال',
    staleNetwork: 'الخادم لا يستجيب. توقف العرض عند هذه الساعة.',
    staleSession: 'انتهت جلستك. سجّل الدخول من جديد لمواصلة العرض المباشر.',
    figures: {
      onSite: 'في مكان العمل',
      expected: 'المنتظرون في هذه الساعة',
      late: 'المتأخرون',
      absent: 'الغائبون',
      peakOnSite: 'أقصى حضور',
      peakPlanned: 'أقصى عدد مبرمج',
    },
    notes: {
      paused: '{count} في استراحة أو خروج',
      overrun: '{count} بعد نهاية الدوام',
      lateTotal: '{minutes} دقيقة في المجموع',
      afterGrace: 'بعد انقضاء مهلة السماح',
    },
    branch: 'الفرع',
    allBranches: 'كل الفروع',
    state: 'الحالة',
    allStates: 'كل الحالات',
    sort: 'ترتيب حسب',
    sorts: { state: 'الحالة', arrival: 'الوصول', name: 'الاسم' },
    zoom: {
      label: 'الفترة المعروضة',
      day: 'اليوم',
      work: 'ساعات العمل',
      recent: 'آخر 3 ساعات',
      in: 'تكبير',
      out: 'تصغير',
      back: 'وقت أبكر',
      forward: 'وقت لاحق',
    },
    chart: 'الساعة المعاينة',
    help: 'اسحب للتنقل، وCtrl مع عجلة الفأرة للتكبير. بلوحة المفاتيح: الأسهم لتغيير الساعة والسطر، وShift مع الأسهم للتنقل، و+ و− للتكبير، وEnter لعرض التفاصيل.',
    now: 'الآن',
    lastReading: 'آخر قراءة',
    onSiteOfPlanned: '{onSite} حاضر / {planned} مبرمج',
    groups: {
      onSite: 'في مكان العمل',
      paused: 'في استراحة أو خروج',
      missing: 'غائب',
      unsure: 'خروج غير مسجّل',
      waiting: 'منتظر',
      left: 'غادر',
      away: 'عطلة أو راحة',
    },
    states: {
      present: 'حاضر',
      overrun: 'بعد الدوام',
      break: 'في استراحة',
      exit: 'خرج مؤقتاً',
      unknown: 'خروج غير مسجّل',
      before: 'منتظر',
      due: 'منتظر',
      missing: 'لم يصل',
      absent: 'غائب',
      left: 'غادر',
      planned: 'مبرمج',
      over: 'النهاية المبرمجة',
      leave: 'في عطلة',
      off: 'راحة',
    },
    legend: {
      planned: 'الدوام المبرمج',
      present: 'حضور مسجّل',
      break: 'استراحة',
      exit: 'خروج مؤقت',
      deviation: 'تأخر أو مغادرة مبكرة',
      missing: 'غياب',
      unknown: 'غير مؤكد',
      curve: 'العدد المبرمج',
    },
    empty: 'لا يوجد أي موظف في نطاقك.',
    noMatch: 'لا يوجد موظف يطابق هذه المعايير.',
    truncated: 'القائمة محدودة. اختر فرعاً لعرض الجميع.',
    close: 'إغلاق التفاصيل',
    openEmployee: 'فتح ملف الموظف',
    shift: 'الدوام المبرمج',
    noShift: 'لا يوجد دوام مبرمج',
    lateBy: 'التأخر: {minutes} دقيقة',
    earlyBy: 'مغادرة مبكرة: {minutes} دقيقة',
    events: 'التسجيلات',
    noEvent: 'لا يوجد أي تسجيل.',
    odd: 'خارج التسلسل',
    types: {
      check_in: 'دخول',
      check_out: 'خروج',
      break_start: 'بداية الاستراحة',
      break_end: 'نهاية الاستراحة',
      temporary_exit: 'خروج مؤقت',
      return: 'عودة',
    },
    sources: {
      kiosk: 'جهاز التسجيل',
      mobile: 'الهاتف',
      web: 'الويب',
      manual: 'إدخال يدوي',
      rfid: 'NFC',
      pin: 'رمز PIN',
      qr: 'QR',
    },
    announce: '{time}، {name}: {type} ({source})',
    more: 'و{count} تسجيلات أخرى',
  },
  en: {
    title: 'Presence',
    live: 'Live',
    past: 'Past day',
    staleSince: 'Data from {time}',
    connecting: 'Connecting',
    staleNetwork: 'The server is not responding. The display stopped at this time.',
    staleSession: 'Your session has expired. Sign in again to resume live data.',
    figures: {
      onSite: 'On site',
      expected: 'Expected at this time',
      late: 'Late',
      absent: 'Absent',
      peakOnSite: 'Peak on site',
      peakPlanned: 'Peak planned',
    },
    notes: {
      paused: '{count} on break or out',
      overrun: '{count} past the planned end',
      lateTotal: '{minutes} min in total',
      afterGrace: 'Tolerated delay exceeded',
    },
    branch: 'Site',
    allBranches: 'All sites',
    state: 'State',
    allStates: 'All states',
    sort: 'Sort by',
    sorts: { state: 'State', arrival: 'Arrival', name: 'Name' },
    zoom: {
      label: 'Time range',
      day: 'Day',
      work: 'Working hours',
      recent: 'Last 3 hours',
      in: 'Zoom in',
      out: 'Zoom out',
      back: 'Earlier',
      forward: 'Later',
    },
    chart: 'Inspected time',
    help: 'Drag to move, Ctrl + wheel to zoom. Keyboard: arrows change the time and the row, Shift + arrows move the range, + and − zoom, Enter opens the details.',
    now: 'Now',
    lastReading: 'Last reading',
    onSiteOfPlanned: '{onSite} on site / {planned} planned',
    groups: {
      onSite: 'On site',
      paused: 'On break or out',
      missing: 'Absent',
      unsure: 'No check-out',
      waiting: 'Expected',
      left: 'Left',
      away: 'Leave or rest',
    },
    states: {
      present: 'On site',
      overrun: 'Past end',
      break: 'On break',
      exit: 'Out',
      unknown: 'No check-out',
      before: 'Expected',
      due: 'Expected',
      missing: 'Not arrived',
      absent: 'Absent',
      left: 'Left',
      planned: 'Planned',
      over: 'Planned end',
      leave: 'On leave',
      off: 'Day off',
    },
    legend: {
      planned: 'Planned shift',
      present: 'Recorded presence',
      break: 'Break',
      exit: 'Temporary exit',
      deviation: 'Late, early leave',
      missing: 'Absence',
      unknown: 'Uncertain',
      curve: 'Planned headcount',
    },
    empty: 'No employee within your scope.',
    noMatch: 'No employee matches these filters.',
    truncated: 'The list is limited. Choose a site to see everyone.',
    close: 'Close details',
    openEmployee: 'Open employee file',
    shift: 'Planned shift',
    noShift: 'No planned shift',
    lateBy: 'Late: {minutes} min',
    earlyBy: 'Early leave: {minutes} min',
    events: 'Events',
    noEvent: 'No event recorded.',
    odd: 'Out of sequence',
    types: {
      check_in: 'Check-in',
      check_out: 'Check-out',
      break_start: 'Break start',
      break_end: 'Break end',
      temporary_exit: 'Temporary exit',
      return: 'Return',
    },
    sources: {
      kiosk: 'Kiosk',
      mobile: 'Mobile',
      web: 'Web',
      manual: 'Manual entry',
      rfid: 'NFC',
      pin: 'PIN',
      qr: 'QR',
    },
    announce: '{time}, {name}: {type} ({source})',
    more: 'and {count} more events',
  },
};
