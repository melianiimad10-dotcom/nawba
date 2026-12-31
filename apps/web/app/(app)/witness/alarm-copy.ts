import type { WitnessConflict } from '@nawba/shared';
import type { Locale } from '@/lib/i18n/types';

interface AlarmCopy {
  open: string;
  download: string;
  kinds: Record<WitnessConflict, { title: string; text: string }>;
}

/** Kept apart from the page: every page of the application may show it. */
export const alarmCopy: Record<Locale, AlarmCopy> = {
  fr: {
    open: 'Voir les détails',
    download: 'Télécharger la preuve',
    kinds: {
      rewritten: {
        title: 'L’historique des pointages a changé',
        text: 'Le registre actuel ne correspond plus à celui que ce téléphone avait gardé. Une entrée ancienne a été modifiée, ou une sauvegarde a été remise en place puis le travail a repris. L’entreprise doit l’expliquer.',
      },
      shrunk: {
        title: 'Le registre des pointages est plus court qu’avant',
        text: 'Des entrées ont disparu. Remettre une sauvegarde en place a aussi cet effet : ce n’est pas forcément une fraude, mais l’entreprise doit l’expliquer.',
      },
      key_changed: {
        title: 'Le registre est signé avec une autre clé',
        text: 'L’administrateur a peut-être renouvelé la clé. Demandez-lui de le confirmer avant de continuer.',
      },
      bad_signature: {
        title: 'La signature du registre est fausse',
        text: 'La réponse reçue n’est pas signée par l’entreprise. Elle a pu être modifiée en chemin.',
      },
      split_view: {
        title: 'Deux téléphones n’ont pas reçu le même historique',
        text: 'Le registre signé reçu par votre collègue ne correspond pas à celui que l’on vous montre. L’entreprise doit l’expliquer.',
      },
    },
  },
  en: {
    open: 'See the details',
    download: 'Download the evidence',
    kinds: {
      rewritten: {
        title: 'The history of the punches has changed',
        text: 'The current register no longer matches the one this phone had kept. An old entry was changed, or a backup was restored and work went on. The company must explain it.',
      },
      shrunk: {
        title: 'The register of punches is shorter than before',
        text: 'Entries have disappeared. Restoring a backup also does this: it is not necessarily fraud, but the company must explain it.',
      },
      key_changed: {
        title: 'The register is signed with another key',
        text: 'The administrator may have renewed the key. Ask them to confirm it before you go on.',
      },
      bad_signature: {
        title: 'The signature of the register is wrong',
        text: 'The answer received is not signed by the company. It may have been changed on the way.',
      },
      split_view: {
        title: 'Two phones did not receive the same history',
        text: 'The signed register your colleague received does not match the one shown to you. The company must explain it.',
      },
    },
  },
  ar: {
    open: 'عرض التفاصيل',
    download: 'تنزيل الدليل',
    kinds: {
      rewritten: {
        title: 'تغيّر سجلّ الحضور القديم',
        text: 'لم يعد السجلّ الحالي يطابق النسخة التي احتفظ بها هذا الهاتف. إمّا أنّ تسجيلًا قديمًا عُدِّل، أو أنّ نسخة احتياطية استُرجعت ثم استمرّ العمل. على الشركة أن توضّح ذلك.',
      },
      shrunk: {
        title: 'سجلّ الحضور أقصر من قبل',
        text: 'اختفت تسجيلات من السجلّ. استرجاع نسخة احتياطية يؤدّي إلى النتيجة نفسها، فليس هذا تزويرًا بالضرورة، لكن على الشركة أن توضّحه.',
      },
      key_changed: {
        title: 'السجلّ موقَّع بمفتاح آخر',
        text: 'ربّما جدّد المسؤول المفتاح. اطلب منه تأكيد ذلك قبل المتابعة.',
      },
      bad_signature: {
        title: 'توقيع السجلّ غير صحيح',
        text: 'الإجابة المستلمة غير موقَّعة من الشركة، وربّما عُدِّلت في الطريق.',
      },
      split_view: {
        title: 'لم يستلم هاتفان السجلّ نفسه',
        text: 'السجلّ الموقَّع الذي استلمه زميلك لا يطابق السجلّ المعروض عليك. على الشركة أن توضّح ذلك.',
      },
    },
  },
};
