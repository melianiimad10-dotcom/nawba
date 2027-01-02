import type { Locale } from '@/lib/i18n/types';

type Pair = [title: string, text: string];

export interface AboutCopy {
  title: string;
  lead: string;
  dayTitle: string;
  /** When, what happens, and what Nawba does. */
  day: [when: string, title: string, text: string][];
  whyTitle: string;
  question: string;
  notebook: string;
  /** Question, answer of a paper notebook, answer of Nawba. */
  why: [question: string, notebook: string, nawba: string][];
  forTitle: string;
  kinds: Pair[];
  wordsTitle: string;
  words: Pair[];
  limitTitle: string;
  limit: string;
  tryIt: string;
  signIn: string;
}

const fr: AboutCopy = {
  title: 'C’est quoi Nawba ?',
  lead: 'Un cahier de présence où toute modification se voit.',
  dayTitle: 'Une journée avec Nawba',
  day: [
    ["08:00","L’employé arrive","Il appuie sur un bouton, scanne un code ou demande à son responsable de noter son arrivée."],
    ['08:15', 'Le responsable regarde', 'Un écran lui dit qui est là et qui manque, avec les noms.'],
    ["17:00","L’employé repart","Nawba calcule ses heures et ses retards. En cas d’oubli, il peut demander une correction."],
    ['Fin du mois', 'Tout est déjà compté', 'Heures, absences et congés sont réunis. Personne ne les recopie à la main.'],
  ],
  whyTitle: 'Pourquoi pas un simple cahier ?',
  question: 'Question',
  notebook: 'Cahier en papier',
  why: [
    ['Qui manque ce matin ?', 'Il faut compter', 'Les noms s’affichent'],
    ['Quelqu’un a-t-il changé une heure ?', 'Difficile à savoir', 'Le changement se voit'],
    ['Combien d’heures ce mois-ci ?', 'Une longue addition', 'C’est déjà calculé'],
  ],
  forTitle: 'Pour qui ?',
  kinds: [
    ['École', 'Faire l’appel par classe et savoir tout de suite qui manque.'],
    ['Restaurant', 'Savoir qui est en cuisine et qui est en salle ce soir.'],
    ['Usine', 'Suivre les équipes de jour et de nuit, atelier par atelier.'],
    ['Entreprise', 'Suivre plusieurs agences au même endroit.'],
  ],
  wordsTitle: 'Cinq mots à connaître',
  words: [
    ['Pointage', 'L’heure d’une arrivée ou d’un départ.'],
    ['Appel', 'Le responsable coche les personnes présentes.'],
    ['Horaire', 'Les heures prévues. Sans horaire, personne n’est compté absent.'],
    ['Preuve', 'Un code fabriqué avec le pointage. Si l’heure change, le code ne va plus.'],
    ['Logiciel libre', 'Un programme que chacun peut lire, utiliser et améliorer.'],
  ],
  limitTitle: 'Ce que Nawba ne fait pas',
  limit: 'Il ne peut pas empêcher quelqu’un de pointer pour un collègue. Il signale les pointages douteux, puis une personne vérifie et décide.',
  tryIt: 'Voir comment une triche se remarque',
  signIn: 'Se connecter',
};

const en: AboutCopy = {
  title: 'What is Nawba?',
  lead: 'An attendance notebook where every change shows.',
  dayTitle: 'A day with Nawba',
  day: [
    ["08:00","The employee arrives","Employees can tap a button, scan a code or ask a manager to record their arrival."],
    ['08:15', 'The manager looks', 'One screen tells who is here and who is missing, by name.'],
    ["17:00","The employee leaves","Nawba calculates hours and delays. Employees can request a correction if they forget to clock out."],
    ['End of month', 'It is already counted', 'Hours, absences and leave are together. Nobody copies them by hand.'],
  ],
  whyTitle: 'Why not a simple notebook?',
  question: 'Question',
  notebook: 'Paper notebook',
  why: [
    ['Who is missing this morning?', 'You have to count', 'The names appear'],
    ['Did somebody change a time?', 'Hard to tell', 'The change shows'],
    ['How many hours this month?', 'A long addition', 'Already worked out'],
  ],
  forTitle: 'Who is it for?',
  kinds: [
    ['School', 'Call the roll by class and know at once who is missing.'],
    ['Restaurant', 'Know who is in the kitchen and who is in the dining room tonight.'],
    ['Factory', 'Follow day and night teams, workshop by workshop.'],
    ['Company', 'Follow several branches in one place.'],
  ],
  wordsTitle: 'Five words to know',
  words: [
    ['Punch', 'The time of an arrival or a departure.'],
    ['Roll call', 'The manager ticks the people who are present.'],
    ['Schedule', 'The planned hours. Without a schedule, nobody is counted absent.'],
    ['Proof', 'A code made from the punch. If the time changes, the code no longer fits.'],
    ['Free software', 'A program that anyone can read, use and improve.'],
  ],
  limitTitle: 'What Nawba does not do',
  limit: 'It cannot stop somebody from punching for a colleague. It points out doubtful punches, then a person checks and decides.',
  tryIt: 'See how cheating gets noticed',
  signIn: 'Sign in',
};

const ar: AboutCopy = {
  title: 'ما هي نوبة؟',
  lead: 'دفتر حضور يظهر فيه كل تغيير.',
  dayTitle: 'يوم مع نوبة',
  day: [
    ["08:00","يصل الموظف","يضغط زرًا أو يمسح رمزًا أو يسجّل المسؤول وصوله."],
    ['08:15', 'ينظر المسؤول', 'شاشة واحدة تخبره من الحاضر ومن الغائب، بالأسماء.'],
    ["17:00","يغادر الموظف","تحسب نوبة ساعات العمل والتأخّر. يمكن للموظف طلب تصحيح إذا نسي التسجيل."],
    ['آخر الشهر', 'كل شيء محسوب', 'الساعات والغيابات والعطل مجموعة. لا أحد ينقلها باليد.'],
  ],
  whyTitle: 'لماذا لا نكتفي بدفتر عادي؟',
  question: 'السؤال',
  notebook: 'دفتر ورقي',
  why: [
    ['من الغائب هذا الصباح؟', 'يجب أن نعدّ', 'تظهر الأسماء'],
    ['هل غيّر أحد ساعةً ما؟', 'تصعب معرفة ذلك', 'التغيير يظهر'],
    ['كم ساعة هذا الشهر؟', 'عملية جمع طويلة', 'محسوبة من قبل'],
  ],
  forTitle: 'لمن؟',
  kinds: [
    ['مدرسة', 'مناداة كل قسم ومعرفة الغائبين فورًا.'],
    ['مطعم', 'معرفة من في المطبخ ومن في القاعة هذا المساء.'],
    ['مصنع', 'متابعة فرق النهار والليل، ورشة بورشة.'],
    ['شركة', 'متابعة عدة فروع في مكان واحد.'],
  ],
  wordsTitle: 'خمس كلمات للفهم',
  words: [
    ['التسجيل', 'ساعة الوصول أو المغادرة.'],
    ['المناداة', 'يؤشر المسؤول على الحاضرين.'],
    ['المواعيد', 'الساعات المقررة. دون مواعيد لا يُحسب أحد غائبًا.'],
    ['الإثبات', 'رمز يُصنع من التسجيل. إذا تغيّرت الساعة لم يعد الرمز يوافقها.'],
    ['برنامج حر', 'برنامج يستطيع كل واحد قراءته واستعماله وتحسينه.'],
  ],
  limitTitle: 'ما لا تفعله نوبة',
  limit: 'لا تستطيع منع شخص من التسجيل مكان زميله. تنبّه إلى التسجيلات المشكوك فيها، ثم يتحقق إنسان ويقرر.',
  tryIt: 'شاهد كيف يُكتشف الغش',
  signIn: 'تسجيل الدخول',
};

export const aboutCopy: Record<Locale, AboutCopy> = { fr, en, ar };
