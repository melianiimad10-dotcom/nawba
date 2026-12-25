import type { FixedHolidayKey } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/types';

const fr = {
  title: 'Jours fériés',
  subtitle: 'Un jour férié, une personne prévue qui ne pointe pas est en repos, pas absente.',
  year: 'Année',
  list: 'Jours fériés de {year}',
  count: '{n} jour(s)',
  empty: 'Aucun jour férié enregistré pour cette année.',
  load: 'La liste n’a pas pu être chargée.',
  rules: 'Ce que cela change',
  ruleWork:
    'Une personne qui vient ce jour-là garde ses pointages et le calcul normal : heures, retard, départ oublié.',
  ruleNight: 'Une nuit compte pour le jour où elle commence.',
  ruleFair: 'Dans « Équité », un jour férié travaillé compte 1 point, comme un jour de week-end.',
  rulePay: 'Nawba ne calcule aucune majoration de salaire pour un jour férié travaillé.',
  ruleLimit:
    'Si quelqu’un devait venir un jour férié et ne vient pas, Nawba ne le signale pas.',
  propose: 'Jours légaux à date fixe',
  proposeHint:
    'Cinq jours algériens ont une date fixe. Vérifiez la liste avec le texte officiel avant d’enregistrer.',
  show: 'Proposer les jours de {year}',
  confirmAdd: 'Enregistrer les jours cochés',
  complete: 'Les jours à date fixe de {year} sont déjà dans la liste.',
  form: 'Ajouter un jour',
  moon:
    'Les fêtes religieuses suivent la lune : Nawba ne calcule pas leur date. Ajoutez-les ici après l’annonce officielle, un jour à la fois.',
  date: 'Date',
  name: 'Nom',
  add: 'Ajouter',
  added: '{n} jour(s) ajouté(s).',
  issued:
    'Des bulletins sont déjà approuvés pour {months} : leurs montants ne changent pas. Vérifiez les absences retenues.',
  exists: 'Cette date est déjà dans la liste. Rien n’a été enregistré.',
  invalid: 'Vérifiez la date et le nom (2 à 80 caractères).',
  denied: 'Vous n’avez pas le droit de modifier cette liste.',
  failed: 'Le service ne répond pas. Réessayez.',
  remove: 'Retirer',
  removeLabel: 'Retirer {name}',
  confirmRemove: 'Retirer ce jour',
  keep: 'Garder',
  removeFuture: 'Ce jour redeviendra un jour ordinaire.',
  removePast:
    'Ce jour est déjà commencé ou passé : les personnes prévues sans pointage redeviendront absentes dans les rapports.',
  removed: 'Jour retiré : {name}.',
  locked:
    'Impossible : un bulletin de ce mois est déjà approuvé, il a été vérifié avec ce jour férié.',
  gone: 'Ce jour n’est plus dans la liste.',
  note: 'Jour férié : {days}. Une personne prévue sans pointage est en repos.',
  fixed: {
    newYear: 'Jour de l’An',
    yennayer: 'Yennayer, nouvel an amazigh',
    labour: 'Fête du travail',
    independence: 'Fête de l’indépendance',
    revolution: 'Anniversaire de la révolution',
  } satisfies Record<FixedHolidayKey, string> as Record<FixedHolidayKey, string>,
};
export type HolidaysCopy = typeof fr;

const en: HolidaysCopy = {
  title: 'Public holidays',
  subtitle: 'On a public holiday, a planned person who does not clock in is off, not absent.',
  year: 'Year',
  list: 'Public holidays of {year}',
  count: '{n} day(s)',
  empty: 'No public holiday recorded for this year.',
  load: 'The list could not be loaded.',
  rules: 'What it changes',
  ruleWork:
    'Someone who comes that day keeps their punches and the normal calculation: hours, lateness, missing check-out.',
  ruleNight: 'A night counts for the day it starts.',
  ruleFair: 'In “Fairness”, a holiday worked counts 1 point, like a weekend day.',
  rulePay: 'Nawba does not compute any extra pay for work on a public holiday.',
  ruleLimit: 'If someone had to come on a public holiday and does not, Nawba does not report it.',
  propose: 'Legal days with a fixed date',
  proposeHint:
    'Five Algerian days have a fixed date. Check the list against the official text before saving.',
  show: 'Propose the days of {year}',
  confirmAdd: 'Save the ticked days',
  complete: 'The fixed days of {year} are already in the list.',
  form: 'Add a day',
  moon:
    'Religious holidays follow the moon: Nawba does not compute their date. Add them here after the official announcement, one day at a time.',
  date: 'Date',
  name: 'Name',
  add: 'Add',
  added: '{n} day(s) added.',
  issued:
    'Payslips are already approved for {months}: their amounts do not change. Check the absences deducted.',
  exists: 'This date is already in the list. Nothing was saved.',
  invalid: 'Check the date and the name (2 to 80 characters).',
  denied: 'You are not allowed to change this list.',
  failed: 'The service is not answering. Try again.',
  remove: 'Remove',
  removeLabel: 'Remove {name}',
  confirmRemove: 'Remove this day',
  keep: 'Keep',
  removeFuture: 'This day will be an ordinary day again.',
  removePast:
    'This day has started or is past: planned people without a punch will be absent again in the reports.',
  removed: 'Day removed: {name}.',
  locked:
    'Not possible: a payslip of this month is already approved, and was checked with this holiday.',
  gone: 'This day is no longer in the list.',
  note: 'Public holiday: {days}. A planned person without a punch is off.',
  fixed: {
    newYear: 'New Year’s Day',
    yennayer: 'Yennayer, Amazigh New Year',
    labour: 'Labour Day',
    independence: 'Independence Day',
    revolution: 'Revolution Day',
  },
};

const ar: HolidaysCopy = {
  title: 'أيام العطل الرسمية',
  subtitle: 'في يوم العطلة الرسمية، من كان مبرمجًا ولم يسجّل حضوره فهو في راحة وليس غائبًا.',
  year: 'السنة',
  list: 'العطل الرسمية لسنة {year}',
  count: 'عدد الأيام: {n}',
  empty: 'لا توجد عطلة رسمية مسجلة لهذه السنة.',
  load: 'تعذر تحميل القائمة.',
  rules: 'ما الذي يتغير',
  ruleWork:
    'من يعمل في ذلك اليوم يحتفظ بتسجيلاته وبالحساب العادي: الساعات والتأخر ونسيان تسجيل الخروج.',
  ruleNight: 'تُحسب الليلة على اليوم الذي تبدأ فيه.',
  ruleFair: 'في صفحة العدل، يوم العطلة الذي عُمل فيه يساوي نقطة واحدة، مثل يوم نهاية الأسبوع.',
  rulePay: 'لا يحسب نوبة أي زيادة في الأجر عن العمل في يوم عطلة رسمية.',
  ruleLimit: 'إذا كان على شخص أن يعمل في يوم عطلة رسمية ولم يحضر، فلا ينبّه نوبة إلى ذلك.',
  propose: 'الأيام القانونية ذات التاريخ الثابت',
  proposeHint:
    'خمسة أيام جزائرية لها تاريخ ثابت. قارن القائمة بالنص الرسمي قبل الحفظ.',
  show: 'اقتراح أيام سنة {year}',
  confirmAdd: 'حفظ الأيام المحددة',
  complete: 'الأيام ذات التاريخ الثابت لسنة {year} موجودة في القائمة.',
  form: 'إضافة يوم',
  moon:
    'الأعياد الدينية تتبع الهلال، ولا يحسب نوبة تاريخها. أضفها هنا بعد الإعلان الرسمي، يومًا بيوم.',
  date: 'التاريخ',
  name: 'الاسم',
  add: 'إضافة',
  added: 'عدد الأيام المضافة: {n}.',
  issued:
    'توجد كشوف أجور معتمدة لشهر {months}، ولن تتغير مبالغها. راجع الغيابات المخصومة.',
  exists: 'هذا التاريخ موجود في القائمة. لم يُحفظ أي شيء.',
  invalid: 'تحقق من التاريخ والاسم (من 2 إلى 80 حرفًا).',
  denied: 'لا يحق لك تعديل هذه القائمة.',
  failed: 'الخدمة لا تستجيب. حاول مجددًا.',
  remove: 'إزالة',
  removeLabel: 'إزالة {name}',
  confirmRemove: 'إزالة هذا اليوم',
  keep: 'إبقاء',
  removeFuture: 'سيعود هذا اليوم يومًا عاديًا.',
  removePast:
    'بدأ هذا اليوم أو مضى: سيعود المبرمجون الذين لم يسجّلوا حضورهم غائبين في التقارير.',
  removed: 'أُزيل اليوم: {name}.',
  locked: 'غير ممكن: يوجد كشف أجر معتمد لهذا الشهر، وقد رُوجع مع يوم العطلة هذا.',
  gone: 'لم يعد هذا اليوم في القائمة.',
  note: 'عطلة رسمية: {days}. من كان مبرمجًا ولم يسجّل حضوره فهو في راحة.',
  fixed: {
    newYear: 'رأس السنة الميلادية',
    yennayer: 'يناير، رأس السنة الأمازيغية',
    labour: 'عيد العمال',
    independence: 'عيد الاستقلال',
    revolution: 'ذكرى الثورة',
  },
};

export const holidaysCopy: Record<Locale, HolidaysCopy> = { fr, en, ar };
