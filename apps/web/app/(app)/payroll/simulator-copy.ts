import type { Locale } from '@/lib/i18n/locales';
import type { FlowMode, PartKey } from './simulator-flow';

interface SimulatorCopy {
  title: string;
  hint: string;
  unit: string;
  salary: string;
  range: string;
  view: string;
  modes: Record<FlowMode, string>;
  diagram: string;
  parts: Record<PartKey, string>;
  short: Record<PartKey, string>;
  slice: string;
  sliceTax: string;
  sliceRange: string;
  sliceAbove: string;
  ofTotal: Record<FlowMode, string>;
  entered: string;
  formula: string;
  source: string;
  exempt: string;
  curve: Record<FlowMode, string>;
  point: string;
}

export const simulatorCopy: Record<Locale, SimulatorCopy> = {
  fr: {
    title: 'Du salaire brut au salaire net',
    hint: 'Calcul du moteur de paie pour un mois complet, sans prime ni heure supplémentaire. Rien n’est enregistré.',
    unit: 'DA',
    salary: 'Salaire brut mensuel',
    range: 'De {low} à {high} DA',
    view: 'Point de vue',
    modes: { employee: 'Salarié', employer: 'Coût employeur' },
    diagram: 'Répartition du salaire',
    parts: {
      cost: 'Coût total pour l’employeur',
      gross: 'Salaire brut',
      taxable: 'Revenu imposable',
      net: 'Salaire net',
      irg: 'Impôt sur le revenu (IRG)',
      cnas: 'CNAS, part salariale',
      employerContribution: 'CNAS, part patronale',
      socialWorks: 'Œuvres sociales',
    },
    short: {
      cost: 'Coût total',
      gross: 'Brut',
      taxable: 'Imposable',
      net: 'Net',
      irg: 'IRG',
      cnas: 'CNAS salarié',
      employerContribution: 'CNAS employeur',
      socialWorks: 'Œuvres sociales',
    },
    slice: 'Tranche à {rate} %',
    sliceTax: 'Part de l’IRG retenu, après abattement : {tax}',
    sliceRange: 'Revenu de {from} à {to} DA',
    sliceAbove: 'Revenu au-delà de {from} DA',
    ofTotal: { employee: '{percent} % du brut', employer: '{percent} % du coût total' },
    entered: 'Montant choisi avec le curseur.',
    formula: 'Calcul',
    source: 'Source',
    exempt: 'Aucun impôt à ce niveau de revenu.',
    curve: {
      employee: 'Taux de retenue selon le salaire brut',
      employer: 'Part du coût employeur qui n’arrive pas au salarié',
    },
    point: '{percent} % à {amount} DA',
  },
  ar: {
    title: 'من الأجر الخام إلى الأجر الصافي',
    hint: 'حساب بمحرك الأجور لشهر كامل دون منح ولا ساعات إضافية. لا يُحفظ أي شيء.',
    unit: 'دج',
    salary: 'الأجر الخام الشهري',
    range: 'من {low} إلى {high} دج',
    view: 'وجهة النظر',
    modes: { employee: 'العامل', employer: 'تكلفة المستخدِم' },
    diagram: 'توزيع الأجر',
    parts: {
      cost: 'التكلفة الإجمالية على المستخدِم',
      gross: 'الأجر الخام',
      taxable: 'الدخل الخاضع للضريبة',
      net: 'الأجر الصافي',
      irg: 'الضريبة على الدخل (IRG)',
      cnas: 'الضمان الاجتماعي، حصة العامل',
      employerContribution: 'الضمان الاجتماعي، حصة المستخدِم',
      socialWorks: 'الخدمات الاجتماعية',
    },
    short: {
      cost: 'التكلفة الإجمالية',
      gross: 'الخام',
      taxable: 'الخاضع للضريبة',
      net: 'الصافي',
      irg: 'الضريبة IRG',
      cnas: 'ضمان العامل',
      employerContribution: 'ضمان المستخدِم',
      socialWorks: 'الخدمات الاجتماعية',
    },
    slice: 'شريحة {rate} %',
    sliceTax: 'حصتها من الضريبة المقتطعة بعد التخفيض: {tax}',
    sliceRange: 'الدخل من {from} إلى {to} دج',
    sliceAbove: 'الدخل فوق {from} دج',
    ofTotal: { employee: '{percent} % من الأجر الخام', employer: '{percent} % من التكلفة الإجمالية' },
    entered: 'مبلغ محدد بالمؤشر.',
    formula: 'الحساب',
    source: 'المصدر',
    exempt: 'لا ضريبة عند هذا المستوى من الدخل.',
    curve: {
      employee: 'نسبة الاقتطاع حسب الأجر الخام',
      employer: 'الحصة من تكلفة المستخدِم التي لا تصل إلى العامل',
    },
    point: '{percent} % عند {amount} دج',
  },
  en: {
    title: 'From gross pay to net pay',
    hint: 'Calculated by the payroll engine for a full month without bonus or overtime. Nothing is saved.',
    unit: 'DZD',
    salary: 'Monthly gross salary',
    range: 'From {low} to {high} DZD',
    view: 'Point of view',
    modes: { employee: 'Employee', employer: 'Employer cost' },
    diagram: 'Salary breakdown',
    parts: {
      cost: 'Total cost for the employer',
      gross: 'Gross salary',
      taxable: 'Taxable income',
      net: 'Net salary',
      irg: 'Income tax (IRG)',
      cnas: 'CNAS, employee share',
      employerContribution: 'CNAS, employer share',
      socialWorks: 'Social works',
    },
    short: {
      cost: 'Total cost',
      gross: 'Gross',
      taxable: 'Taxable',
      net: 'Net',
      irg: 'IRG',
      cnas: 'Employee CNAS',
      employerContribution: 'Employer CNAS',
      socialWorks: 'Social works',
    },
    slice: '{rate}% bracket',
    sliceTax: 'Share of the IRG withheld, after the abatement: {tax}',
    sliceRange: 'Income from {from} to {to} DZD',
    sliceAbove: 'Income above {from} DZD',
    ofTotal: { employee: '{percent}% of gross', employer: '{percent}% of total cost' },
    entered: 'Amount set with the slider.',
    formula: 'Calculation',
    source: 'Source',
    exempt: 'No tax at this level of income.',
    curve: {
      employee: 'Deduction rate by gross salary',
      employer: 'Share of the employer cost that does not reach the employee',
    },
    point: '{percent}% at {amount} DZD',
  },
};
