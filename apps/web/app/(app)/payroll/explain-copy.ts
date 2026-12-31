import type {
  PayLineKey,
  PayOperandKey,
  PayrollRevisionView,
} from '@nawba/shared';

type Operand = Exclude<PayOperandKey, PayLineKey>;

interface ExplainCopy {
  how: string;
  entered: string;
  source: string;
  toConfirm: string;
  hours: string;
  minutes: string;
  operands: Record<Operand, string>;
  irg: {
    income: string;
    exempt: string;
    before: string;
    abatement: string;
    after: string;
    smoothing: string;
    result: string;
    above: string;
  };
  verify: {
    run: string;
    match: string;
    mismatch: string;
    unverifiable: string;
    limit: string;
    stored: string;
    computed: string;
    paidDays: string;
    daysInMonth: string;
  };
  history: {
    title: string;
    loading: string;
    error: string;
    unknownActor: string;
    first: string;
    yes: string;
    no: string;
    none: string;
    fields: Record<string, string>;
    status: Record<PayrollRevisionView['status'], string>;
  };
}

export const explainCopy: Record<'en' | 'fr' | 'ar', ExplainCopy> = {
  en: {
    how: 'How was this computed?',
    entered: 'Amount entered by the employer, not calculated.',
    source: 'Source',
    toConfirm: 'To confirm',
    hours: 'h',
    minutes: 'min',
    operands: {
      workRate: 'Work rate',
      days: 'Paid days / month',
      minutes: 'Approved overtime',
      premium: 'Hourly wage with premium',
      monthlyHours: 'Legal monthly hours',
      cnasRate: 'Employee rate',
      employerRate: 'Employer rate',
      socialWorksRate: 'Social works rate',
    },
    irg: {
      income: 'Taxable income, rounded down to 10 DA',
      exempt: 'No tax up to',
      before: 'Tax from the brackets',
      abatement: 'Abatement',
      after: 'Tax after the abatement',
      smoothing: 'Second abatement, for incomes below',
      result: 'IRG withheld',
      above: 'and above',
    },
    verify: {
      run: 'Recalculate on this device',
      match: 'Every calculated line matches.',
      mismatch: 'Some lines do not match the calculation.',
      unverifiable:
        'This payslip cannot be recalculated with the rules in this version.',
      limit:
        'Your browser redid the calculation without asking the server. Check the entered amounts yourself: base, bonus, absence, advance and overtime.',
      stored: 'On the payslip',
      computed: 'Recalculated',
      paidDays: 'Paid days',
      daysInMonth: 'Days in the month',
    },
    history: {
      title: 'Payslip history',
      loading: 'Loading…',
      error: 'Could not load the history.',
      unknownActor: 'Unknown user',
      first: 'First recorded version',
      yes: 'Yes',
      no: 'No',
      none: 'Full month',
      fields: {
        status: 'Status',
        days: 'Paid days',
        name: 'Name',
        number: 'Employee number',
        employer: 'Employer',
        employmentType: 'Employment type',
        rulesConfirmed: 'Rules confirmed for the period',
      },
      status: { draft: 'Draft', approved: 'Approved', paid: 'Paid' },
    },
  },
  fr: {
    how: 'Comment est-ce calculé ?',
    entered: 'Montant saisi par l’employeur, non calculé.',
    source: 'Source',
    toConfirm: 'À confirmer',
    hours: 'h',
    minutes: 'min',
    operands: {
      workRate: 'Taux d’activité',
      days: 'Jours payés / mois',
      minutes: 'Heures supplémentaires approuvées',
      premium: 'Salaire horaire majoré',
      monthlyHours: 'Heures légales par mois',
      cnasRate: 'Taux salarial',
      employerRate: 'Taux patronal',
      socialWorksRate: 'Taux œuvres sociales',
    },
    irg: {
      income: 'Revenu imposable, arrondi aux 10 DA inférieurs',
      exempt: 'Aucun impôt jusqu’à',
      before: 'Impôt selon le barème',
      abatement: 'Abattement',
      after: 'Impôt après abattement',
      smoothing: 'Deuxième abattement, revenus inférieurs à',
      result: 'IRG retenu',
      above: 'et plus',
    },
    verify: {
      run: 'Recalculer sur cet appareil',
      match: 'Toutes les lignes calculées concordent.',
      mismatch: 'Des lignes ne concordent pas avec le calcul.',
      unverifiable:
        'Cette fiche ne peut pas être recalculée avec les règles de cette version.',
      limit:
        'Votre navigateur a refait le calcul sans interroger le serveur. Vérifiez vous-même les montants saisis : base, prime, absence, avance et heures supplémentaires.',
      stored: 'Sur la fiche',
      computed: 'Recalculé',
      paidDays: 'Jours payés',
      daysInMonth: 'Jours du mois',
    },
    history: {
      title: 'Historique de la fiche',
      loading: 'Chargement…',
      error: 'Impossible de charger l’historique.',
      unknownActor: 'Utilisateur inconnu',
      first: 'Première version enregistrée',
      yes: 'Oui',
      no: 'Non',
      none: 'Mois complet',
      fields: {
        status: 'Statut',
        days: 'Jours payés',
        name: 'Nom',
        number: 'Matricule',
        employer: 'Employeur',
        employmentType: 'Type d’emploi',
        rulesConfirmed: 'Règles confirmées pour la période',
      },
      status: { draft: 'Brouillon', approved: 'Approuvée', paid: 'Payée' },
    },
  },
  ar: {
    how: 'كيف حُسب هذا المبلغ؟',
    entered: 'مبلغ أدخله المستخدِم ولم يُحسب.',
    source: 'المصدر',
    toConfirm: 'يحتاج إلى تأكيد',
    hours: 'سا',
    minutes: 'د',
    operands: {
      workRate: 'نسبة العمل',
      days: 'الأيام المدفوعة / الشهر',
      minutes: 'الوقت الإضافي المعتمد',
      premium: 'أجر الساعة مع الزيادة',
      monthlyHours: 'الساعات القانونية في الشهر',
      cnasRate: 'نسبة العامل',
      employerRate: 'نسبة المستخدِم',
      socialWorksRate: 'نسبة الخدمات الاجتماعية',
    },
    irg: {
      income: 'الدخل الخاضع للضريبة مقرباً إلى 10 دج الأدنى',
      exempt: 'لا ضريبة إلى غاية',
      before: 'الضريبة حسب الشرائح',
      abatement: 'التخفيض',
      after: 'الضريبة بعد التخفيض',
      smoothing: 'تخفيض ثانٍ للمداخيل الأقل من',
      result: 'الضريبة المقتطعة',
      above: 'فما فوق',
    },
    verify: {
      run: 'إعادة الحساب على هذا الجهاز',
      match: 'كل المبالغ المحسوبة متطابقة.',
      mismatch: 'بعض المبالغ لا تطابق الحساب.',
      unverifiable: 'لا يمكن إعادة حساب هذا الكشف بقواعد هذا الإصدار.',
      limit:
        'أعاد متصفحك الحساب دون الرجوع إلى الخادم. تحقق بنفسك من المبالغ المُدخلة: الأساس والمنحة والغياب والتسبيق والوقت الإضافي.',
      stored: 'في الكشف',
      computed: 'بعد إعادة الحساب',
      paidDays: 'الأيام المدفوعة',
      daysInMonth: 'أيام الشهر',
    },
    history: {
      title: 'سجل تعديلات الكشف',
      loading: 'جارٍ التحميل…',
      error: 'تعذر تحميل السجل.',
      unknownActor: 'مستخدم غير معروف',
      first: 'أول نسخة مسجلة',
      yes: 'نعم',
      no: 'لا',
      none: 'شهر كامل',
      fields: {
        status: 'الحالة',
        days: 'الأيام المدفوعة',
        name: 'الاسم',
        number: 'الرقم الوظيفي',
        employer: 'المستخدِم',
        employmentType: 'نوع العمل',
        rulesConfirmed: 'القواعد مؤكدة لهذه الفترة',
      },
      status: { draft: 'مسودة', approved: 'معتمد', paid: 'مدفوع' },
    },
  },
};
