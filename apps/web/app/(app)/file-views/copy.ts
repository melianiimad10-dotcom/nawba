import type { FileSection } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/types';

export interface FileViewsCopy {
  title: string;
  intro: string;
  inquiryTitle: string;
  inquiryIntro: string;
  back: string;
  total: string;
  opened: string;
  section: string;
  role: string;
  viewer: string;
  sections: Record<FileSection, string>;
  empty: string;
  emptyHint: string;
  load: string;
  recorded: string;
  recordedItems: string[];
  missing: string;
  missingItems: string[];
  previous: string;
  next: string;
  page: string;
}

const fr: FileViewsCopy = {
  title: 'Accès à mon dossier',
  intro:
    'Chaque ligne indique qu’une autre personne a ouvert une partie de votre dossier. Vous voyez sa fonction, pas son nom. Nawba ne permet à personne de modifier ou d’effacer une ligne.',
  inquiryTitle: 'Accès au dossier de {name}',
  inquiryIntro:
    'Registre avec les noms, réservé aux administrateurs pour une vérification. L’employé voit les mêmes lignes, avec les fonctions seulement.',
  back: 'Employés',
  total: 'Ouvertures enregistrées : {total}',
  opened: 'Date et heure',
  section: 'Partie ouverte',
  role: 'Fonction',
  viewer: 'Nom',
  sections: { profile: 'Profil', hr: 'Dossier RH', payroll: 'Paie' },
  empty: 'Aucune ouverture enregistrée',
  emptyHint: 'Une ligne apparaîtra ici dès qu’une autre personne ouvrira une partie enregistrée du dossier.',
  load: 'Le registre n’a pas pu être chargé. Réessayez.',
  recorded: 'Ce qui est enregistré',
  recordedItems: [
    'Profil : la fiche individuelle, ouverte ou modifiée.',
    'Dossier RH : un élément ouvert seul, par exemple un contrat ou un document.',
    'Paie : les bulletins d’une personne, ou l’historique d’un bulletin.',
    'Si la même personne rouvre la même partie dans les {minutes} minutes, aucune ligne n’est ajoutée.',
  ],
  missing: 'Ce qui n’est pas enregistré',
  missingItems: [
    'Les listes de plusieurs personnes : annuaire, page RH et son export, tableau de paie du mois. Elles peuvent contenir vos coordonnées, vos éléments RH ou votre salaire.',
    'Les pointages, la présence, les rapports, les demandes, les postes et les comptes.',
    'L’employé qui ouvre son propre dossier.',
  ],
  previous: 'Précédent',
  next: 'Suivant',
  page: 'Page {page} sur {pages}',
};

const en: FileViewsCopy = {
  title: 'Access to my file',
  intro:
    'Each line shows that another person opened a part of your file. You see their role, not their name. Nawba lets nobody change or erase a line.',
  inquiryTitle: 'Access to the file of {name}',
  inquiryIntro:
    'Register with names, for administrators who need to check. The employee sees the same lines, with roles only.',
  back: 'Employees',
  total: 'Recorded openings: {total}',
  opened: 'Date and time',
  section: 'Part opened',
  role: 'Role',
  viewer: 'Name',
  sections: { profile: 'Profile', hr: 'HR file', payroll: 'Payroll' },
  empty: 'No opening recorded',
  emptyHint: 'A line will appear here once another person opens a recorded part of the file.',
  load: 'The register could not be loaded. Try again.',
  recorded: 'What is recorded',
  recordedItems: [
    'Profile: the individual record, opened or changed.',
    'HR file: one item opened on its own, such as a contract or a document.',
    'Payroll: one person’s payslips, or the history of a payslip.',
    'If the same person opens the same part again within {minutes} minutes, no line is added.',
  ],
  missing: 'What is not recorded',
  missingItems: [
    'Lists of several people: the directory, the HR page and its export, the monthly payroll table. They may contain your contact details, your HR items or your pay.',
    'Punches, presence, reports, requests, shifts and accounts.',
    'Employees opening their own file.',
  ],
  previous: 'Previous',
  next: 'Next',
  page: 'Page {page} of {pages}',
};

const ar: FileViewsCopy = {
  title: 'الاطلاع على ملفي',
  intro:
    'يعني كل سطر أن شخصًا آخر فتح جزءًا من ملفك. ترى وظيفته لا اسمه. لا يتيح Nawba لأي شخص تعديل سطر أو حذفه.',
  inquiryTitle: 'الاطلاع على ملف {name}',
  inquiryIntro:
    'سجل بالأسماء، مخصص للمديرين عند الحاجة إلى التحقق. يرى الموظف الأسطر نفسها مع الوظائف فقط.',
  back: 'الموظفون',
  total: 'عدد مرات الفتح المسجلة: {total}',
  opened: 'التاريخ والوقت',
  section: 'الجزء المفتوح',
  role: 'الوظيفة',
  viewer: 'الاسم',
  sections: { profile: 'البيانات الشخصية', hr: 'ملف الموارد البشرية', payroll: 'الأجور' },
  empty: 'لا يوجد أي اطلاع مسجل',
  emptyHint: 'سيظهر سطر هنا عندما يفتح شخص آخر جزءًا مسجلًا من الملف.',
  load: 'تعذر تحميل السجل. أعد المحاولة.',
  recorded: 'ما يُسجَّل',
  recordedItems: [
    'البيانات الشخصية: البطاقة الفردية عند فتحها أو تعديلها.',
    'ملف الموارد البشرية: عنصر واحد يُفتح بمفرده، مثل عقد أو وثيقة.',
    'الأجور: كشوف راتب شخص واحد، أو سجل تعديلات كشف واحد.',
    'إذا فتح الشخص نفسه الجزء نفسه مجددًا خلال {minutes} دقيقة، فلا يُضاف سطر جديد.',
  ],
  missing: 'ما لا يُسجَّل',
  missingItems: [
    'القوائم التي تعرض عدة أشخاص: دليل الموظفين، وصفحة الموارد البشرية وتصديرها، وجدول الأجور الشهري. قد تتضمن بيانات الاتصال بك أو عناصر ملفك أو راتبك.',
    'تسجيلات الحضور، والتواجد، والتقارير، والطلبات، والورديات، والحسابات.',
    'فتح الموظف ملفه الخاص.',
  ],
  previous: 'السابق',
  next: 'التالي',
  page: 'الصفحة {page} من {pages}',
};

export const fileViewsCopy: Record<Locale, FileViewsCopy> = { ar, fr, en };
