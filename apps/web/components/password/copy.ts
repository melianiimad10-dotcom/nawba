import type { Locale } from '@/lib/i18n/types';

const fr = {
  title: 'Mot de passe',
  hint: 'Au moins 12 caractères. Tous vos appareils seront déconnectés.',
  current: 'Mot de passe actuel',
  next: 'Nouveau mot de passe',
  again: 'Nouveau mot de passe, encore une fois',
  save: 'Changer le mot de passe',
  different: 'Les deux nouveaux mots de passe sont différents.',
  refused: 'Refusé. Vérifiez le mot de passe actuel, ou réessayez dans 15 minutes.',
  network: 'Le service ne répond pas. Réessayez.',
  resetTitle: 'Choisir un nouveau mot de passe',
  expired: 'Ce lien n’est plus valable. Demandez-en un autre à votre administrateur.',
  done: 'Mot de passe changé. Vous pouvez vous connecter.',
  signIn: 'Se connecter',
};
export type PasswordCopy = typeof fr;

const en: PasswordCopy = {
  title: 'Password',
  hint: 'At least 12 characters. All your devices will be signed out.',
  current: 'Current password',
  next: 'New password',
  again: 'New password, once more',
  save: 'Change password',
  different: 'The two new passwords are different.',
  refused: 'Refused. Check the current password, or try again in 15 minutes.',
  network: 'The service is not answering. Try again.',
  resetTitle: 'Choose a new password',
  expired: 'This link is no longer valid. Ask your administrator for another one.',
  done: 'Password changed. You can sign in.',
  signIn: 'Sign in',
};

const ar: PasswordCopy = {
  title: 'كلمة المرور',
  hint: '12 حرفًا على الأقل. سيُسجَّل خروج كل أجهزتك.',
  current: 'كلمة المرور الحالية',
  next: 'كلمة المرور الجديدة',
  again: 'كلمة المرور الجديدة مرة أخرى',
  save: 'تغيير كلمة المرور',
  different: 'كلمتا المرور الجديدتان مختلفتان.',
  refused: 'مرفوض. تحقق من كلمة المرور الحالية أو حاول بعد 15 دقيقة.',
  network: 'الخدمة لا تستجيب. حاول مجددًا.',
  resetTitle: 'اختر كلمة مرور جديدة',
  expired: 'لم يعد هذا الرابط صالحًا. اطلب رابطًا آخر من المسؤول.',
  done: 'تغيرت كلمة المرور. يمكنك تسجيل الدخول.',
  signIn: 'تسجيل الدخول',
};

export const passwordCopy: Record<Locale, PasswordCopy> = { fr, en, ar };
