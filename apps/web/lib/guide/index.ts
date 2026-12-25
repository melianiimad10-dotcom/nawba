import type { Locale } from '@/lib/i18n/types';
import type { FeatureGroup, GuideTexts } from './features';
import { guideAr } from './texts.ar';
import { guideEn } from './texts.en';
import { guideFr } from './texts.fr';

export * from './features';

export const guideTexts: Record<Locale, GuideTexts> = {
  fr: guideFr,
  en: guideEn,
  ar: guideAr,
};

export const guideCopy: Record<
  Locale,
  {
    title: string;
    intro: string;
    search: string;
    mine: string;
    all: string;
    open: string;
    reserved: string;
    limit: string;
    none: string;
    count: string;
    groups: Record<FeatureGroup, string>;
  }
> = {
  fr: {
    title: 'Guide de Nawba',
    intro: 'Chaque fonction : à quoi elle sert, comment s’en servir, et ce qu’elle ne fait pas.',
    search: 'Chercher une fonction',
    mine: 'Pour moi',
    all: 'Tout',
    open: 'Ouvrir',
    reserved: 'Pour',
    limit: 'À savoir',
    none: 'Aucune fonction ne correspond.',
    count: '{n} fonctions',
    groups: {
      attendance: 'Pointer et suivre',
      planning: 'Planifier',
      requests: 'Demander',
      pay: 'Payer',
      people: 'Gérer les personnes',
      trust: 'Vérifier et se protéger',
      cameras: 'Caméras',
      servers: 'Serveurs',
    },
  },
  en: {
    title: 'Nawba guide',
    intro: 'Every feature: what it is for, how to use it, and what it does not do.',
    search: 'Search a feature',
    mine: 'For me',
    all: 'All',
    open: 'Open',
    reserved: 'For',
    limit: 'Good to know',
    none: 'No feature matches.',
    count: '{n} features',
    groups: {
      attendance: 'Clock in and follow',
      planning: 'Plan',
      requests: 'Ask',
      pay: 'Pay',
      people: 'Manage people',
      trust: 'Check and stay safe',
      cameras: 'Cameras',
      servers: 'Servers',
    },
  },
  ar: {
    title: 'دليل نوبة',
    intro: 'كل وظيفة: فائدتها وكيفية استعمالها وما لا تفعله.',
    search: 'ابحث عن وظيفة',
    mine: 'لي',
    all: 'الكل',
    open: 'افتح',
    reserved: 'مخصصة لـ',
    limit: 'للعلم',
    none: 'لا توجد وظيفة مطابقة.',
    count: '{n} وظيفة',
    groups: {
      attendance: 'التسجيل والمتابعة',
      planning: 'التخطيط',
      requests: 'الطلبات',
      pay: 'الأجور',
      people: 'إدارة الأشخاص',
      trust: 'التحقق والحماية',
      cameras: 'الكاميرات',
      servers: 'الخوادم',
    },
  },
};

/** Lowercase without accents, so that "conge" finds "Congés". */
export function plain(text: string): string {
  return text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .toLowerCase();
}
