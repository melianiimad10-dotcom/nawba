import { z } from 'zod';
import type { AttendanceEventType, AttendanceSource } from './attendance';
import type { LedgerReceipt } from './ledger';
import type { PayslipRecord, PayslipSnapshot } from './payroll';

/** Identifies the file. Raise the version when a part changes shape. */
export const MY_DATA_FORMAT = 'nawba-my-data';
export const MY_DATA_VERSION = 1;

export const MY_DATA_LOCALES = ['fr', 'en', 'ar'] as const;
export type MyDataLocale = (typeof MY_DATA_LOCALES)[number];

export const exportMyDataSchema = z
  .object({
    password: z.string().min(1).max(128),
    locale: z.enum(MY_DATA_LOCALES).default('fr'),
  })
  .strict();
export type ExportMyDataInput = z.infer<typeof exportMyDataSchema>;

/** Parts of the copy, in the order of the file. */
export const MY_DATA_PARTS = [
  'account',
  'employee',
  'attendanceEvents',
  'attendanceDays',
  'corrections',
  'qrScans',
  'shifts',
  'shiftSwaps',
  'absences',
  'leaveRequests',
  'leaveBalances',
  'overtime',
  'payslips',
  'hrRecords',
  'notifications',
  'devices',
  'passwordResets',
  'fileViews',
  'filesOpenedByMe',
  'camerasWatchedByMe',
  'activity',
] as const;
export type MyDataPartName = (typeof MY_DATA_PARTS)[number];

/** Another person is never named: `self`, or the roles they hold. */
export type MyDataPerson = string | null;

export interface MyDataEvent {
  id: string;
  type: AttendanceEventType;
  source: AttendanceSource;
  occurredAt: string;
  recordedAt: string;
  recordedBy: MyDataPerson;
  branch: string;
  deviceId: string | null;
  reason: string | null;
  /** Signed receipt; null when the register no longer matches itself. */
  proof: { entry: number; recordedAt: string; receipt: LedgerReceipt | null } | null;
}

export interface MyDataPayslipVersion {
  version: number;
  status: PayslipRecord['status'];
  recordedAt: string;
  recordedBy: MyDataPerson;
  /** Amounts in centimes of a dinar. */
  content: PayslipSnapshot;
}

export interface MyDataPayslip {
  month: string;
  status: PayslipRecord['status'];
  version: number;
  reference: string | null;
  preparedBy: MyDataPerson;
  approvedBy: MyDataPerson;
  approvedAt: string | null;
  paidBy: MyDataPerson;
  paidAt: string | null;
  versions: MyDataPayslipVersion[];
  /** Names of the fields that exist but are not shown. */
  withheld: string[];
}

export interface MyDataPart<Item = Record<string, unknown>> {
  title: string;
  description: string;
  /** Rows stored. Larger than `included` when the oldest were cut. */
  total: number;
  included: number;
  complete: boolean;
  items: Item[];
}

export interface MyDataDocument {
  format: typeof MY_DATA_FORMAT;
  version: typeof MY_DATA_VERSION;
  generatedAt: string;
  organization: { name: string; timezone: string };
  /** False when at least one part was cut. */
  complete: boolean;
  notes: readonly string[];
  parts: Record<Exclude<MyDataPartName, 'attendanceEvents' | 'payslips'>, MyDataPart> & {
    attendanceEvents: MyDataPart<MyDataEvent>;
    payslips: MyDataPart<MyDataPayslip>;
  };
}

type PartText = Record<MyDataPartName, readonly [title: string, description: string]>;

const fr: PartText = {
  account: ['Compte', 'Votre compte de connexion et vos rôles.'],
  employee: ['Fiche employé', 'Vos coordonnées et votre poste.'],
  attendanceEvents: [
    'Pointages',
    'Chaque pointage avec son entrée au registre et son reçu signé, vérifiable sans Nawba.',
  ],
  attendanceDays: ['Journées', 'Présence, retard et pause calculés pour chaque jour, en minutes.'],
  corrections: ['Corrections', 'Vos demandes de correction de pointage et leur réponse.'],
  qrScans: ['Lectures de QR code', 'Chaque lecture, acceptée ou refusée.'],
  shifts: ['Horaires', 'Les horaires qui vous ont été attribués.'],
  shiftSwaps: [
    'Échanges d’horaires',
    'Vos échanges. Le collègue n’est pas nommé et le motif qu’il a écrit n’est pas copié.',
  ],
  absences: ['Absences', 'Les motifs d’absence notés lors d’un appel, avec le texte écrit.'],
  leaveRequests: ['Demandes de congé', 'Vos demandes et leur réponse.'],
  leaveBalances: ['Soldes de congé', 'Jours accordés et utilisés par année.'],
  overtime: ['Heures supplémentaires', 'Vos demandes et leur réponse, en minutes.'],
  payslips: [
    'Bulletins de paie',
    'Bulletins validés ou payés, avec toutes leurs versions. Montants en centimes. Un brouillon est signalé sans ses montants.',
  ],
  hrRecords: [
    'Dossier RH',
    'Type, étape et dates de chaque élément. Les textes écrits par les RH ne sont pas montrés : « withheld » en donne la liste.',
  ],
  notifications: ['Notifications', 'Les messages reçus dans Nawba.'],
  devices: ['Appareils', 'Les connexions à votre compte, terminées ou non.'],
  passwordResets: ['Réinitialisations', 'Dates des liens de réinitialisation du mot de passe, sans les liens.'],
  fileViews: ['Accès à mon dossier', 'Qui a ouvert votre dossier : la fonction, pas le nom.'],
  filesOpenedByMe: ['Dossiers que j’ai ouverts', 'La partie et la date, sans la personne concernée.'],
  camerasWatchedByMe: ['Caméras que j’ai regardées', 'La caméra, le motif et les heures.'],
  activity: [
    'Journal d’audit',
    'Vos actions et celles qui concernent votre dossier. Les détails sur d’autres personnes et les motifs écrits par un responsable ne sont pas copiés.',
  ],
};

const en: PartText = {
  account: ['Account', 'Your sign-in account and your roles.'],
  employee: ['Employee record', 'Your contact details and your job.'],
  attendanceEvents: [
    'Punches',
    'Each punch with its register entry and its signed receipt, which can be checked without Nawba.',
  ],
  attendanceDays: ['Days', 'Presence, lateness and breaks computed for each day, in minutes.'],
  corrections: ['Corrections', 'Your requests to correct a punch and the answers.'],
  qrScans: ['QR code scans', 'Each scan, accepted or refused.'],
  shifts: ['Shifts', 'The shifts assigned to you.'],
  shiftSwaps: [
    'Shift swaps',
    'Your swaps. The colleague is not named and the reason they wrote is not copied.',
  ],
  absences: ['Absences', 'The reasons recorded for your absences at roll call, with the text written.'],
  leaveRequests: ['Leave requests', 'Your requests and the answers.'],
  leaveBalances: ['Leave balances', 'Days granted and used per year.'],
  overtime: ['Overtime', 'Your requests and the answers, in minutes.'],
  payslips: [
    'Payslips',
    'Approved or paid payslips with all their versions. Amounts in centimes. A draft is mentioned without its amounts.',
  ],
  hrRecords: [
    'HR file',
    'Type, stage and dates of each item. Texts written by HR are not shown: “withheld” lists them.',
  ],
  notifications: ['Notifications', 'The messages you received in Nawba.'],
  devices: ['Devices', 'Sign-ins to your account, ended or not.'],
  passwordResets: ['Password resets', 'Dates of the password reset links, without the links.'],
  fileViews: ['Access to my file', 'Who opened your file: the role, not the name.'],
  filesOpenedByMe: ['Files I opened', 'The part and the date, without the person concerned.'],
  camerasWatchedByMe: ['Cameras I watched', 'The camera, the purpose and the times.'],
  activity: [
    'Audit log',
    'Your actions and those about your file. Details about other people and reasons written by a manager are not copied.',
  ],
};

const ar: PartText = {
  account: ['الحساب', 'حساب الدخول الخاص بك وأدوارك.'],
  employee: ['بطاقة الموظف', 'بيانات الاتصال بك ووظيفتك.'],
  attendanceEvents: [
    'تسجيلات الحضور',
    'كل تسجيل مع قيده في السجل وإيصاله الموقّع الذي يمكن التحقق منه دون Nawba.',
  ],
  attendanceDays: ['الأيام', 'الحضور والتأخر والاستراحة المحسوبة لكل يوم، بالدقائق.'],
  corrections: ['التصحيحات', 'طلباتك لتصحيح تسجيل الحضور والرد عليها.'],
  qrScans: ['مسح رمز QR', 'كل عملية مسح، مقبولة أو مرفوضة.'],
  shifts: ['الورديات', 'الورديات المسندة إليك.'],
  shiftSwaps: ['تبادل الورديات', 'عمليات التبادل الخاصة بك. لا يُذكر اسم الزميل ولا يُنسخ السبب الذي كتبه.'],
  absences: ['الغيابات', 'أسباب غيابك المسجلة عند المناداة مع النص المكتوب.'],
  leaveRequests: ['طلبات الإجازة', 'طلباتك والرد عليها.'],
  leaveBalances: ['أرصدة الإجازات', 'الأيام الممنوحة والمستعملة لكل سنة.'],
  overtime: ['الساعات الإضافية', 'طلباتك والرد عليها، بالدقائق.'],
  payslips: [
    'كشوف الراتب',
    'الكشوف المعتمدة أو المدفوعة مع كل نسخها. المبالغ بالسنتيم. تُذكر المسودة دون مبالغها.',
  ],
  hrRecords: [
    'ملف الموارد البشرية',
    'نوع كل عنصر ومرحلته وتواريخه. النصوص التي كتبتها الموارد البشرية لا تظهر، ويذكرها الحقل «withheld».',
  ],
  notifications: ['الإشعارات', 'الرسائل التي وصلتك في Nawba.'],
  devices: ['الأجهزة', 'عمليات الدخول إلى حسابك، المنتهية وغير المنتهية.'],
  passwordResets: ['إعادة تعيين كلمة السر', 'تواريخ روابط إعادة التعيين، دون الروابط نفسها.'],
  fileViews: ['الاطلاع على ملفي', 'من فتح ملفك: الوظيفة لا الاسم.'],
  filesOpenedByMe: ['الملفات التي فتحتها', 'الجزء والتاريخ، دون ذكر الشخص المعني.'],
  camerasWatchedByMe: ['الكاميرات التي شاهدتها', 'الكاميرا والغرض والأوقات.'],
  activity: [
    'سجل التدقيق',
    'أفعالك وما يخص ملفك. لا تُنسخ التفاصيل المتعلقة بأشخاص آخرين ولا الأسباب التي كتبها مسؤول.',
  ],
};

/** Title and description of each part, the same on the page and in the file. */
export const MY_DATA_TEXT: Record<MyDataLocale, PartText> = { fr, en, ar };

/** Written at the top of the file. */
export const MY_DATA_NOTES: Record<MyDataLocale, readonly string[]> = {
  fr: [
    'Ce fichier contient des données privées. Gardez-le en lieu sûr.',
    'Les heures sont en temps universel (ISO 8601, « Z »). Les jours s’écrivent AAAA-MM-JJ.',
    'Une autre personne est désignée par ses rôles, jamais par son nom. « self » signifie vous-même.',
    '« withheld » liste les champs qui existent dans Nawba mais ne sont pas montrés ici.',
    'Un texte libre, par exemple la réponse à une demande, est copié tel qu’il a été écrit.',
  ],
  en: [
    'This file contains private data. Keep it in a safe place.',
    'Times are in universal time (ISO 8601, “Z”). Days are written YYYY-MM-DD.',
    'Another person is shown by their roles, never by name. “self” means you.',
    '“withheld” lists the fields that exist in Nawba but are not shown here.',
    'Free text, such as the answer to a request, is copied as it was written.',
  ],
  ar: [
    'يحتوي هذا الملف على بيانات خاصة. احفظه في مكان آمن.',
    'الأوقات بالتوقيت العالمي (ISO 8601، «Z»). تُكتب الأيام بصيغة سنة-شهر-يوم.',
    'يُشار إلى أي شخص آخر بأدواره لا باسمه. وتعني «self» أنت.',
    'يذكر الحقل «withheld» الحقول الموجودة في Nawba التي لا تظهر هنا.',
    'النص الحر، مثل الرد على طلب، منسوخ كما كُتب.',
  ],
};
