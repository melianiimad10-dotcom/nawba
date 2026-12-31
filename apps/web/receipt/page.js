
'use strict';
const COPY = {
  ar: {
    title: 'التحقق من إثبات الحضور',
    intro:
      'تعمل هذه الصفحة على جهازك دون اتصال بالإنترنت، ولا ترسل أي شيء. احفظها واستعملها متى شئت، دون الحاجة إلى الثقة بالخادم.',
    file: 'ملف الإثبات (JSON)',
    paste: 'أو ألصق محتواه',
    key: 'المفتاح العام الموثوق (اختياري)',
    keyHint:
      'خذه من مصدر مستقل عن الملف، كنسخة ورقية سلّمتها لك المؤسسة عند التوظيف.',
    verify: 'تحقق',
    limits:
      'يثبت هذا الفحص أن الإثبات لم يتغير منذ إصداره. ولمعرفة ما إذا كان سجل المؤسسة لا يزال مطابقاً له، افحصه داخل نوبة في صفحة «إثباتات الحضور».',
    fields: {
      type: 'الحدث',
      occurredAt: 'وقت الحدث (الجزائر)',
      createdAt: 'وقت التسجيل (الجزائر)',
      source: 'المصدر',
      seq: 'الرقم في السجل',
      employeeId: 'معرّف الموظف',
      eventId: 'معرّف الحدث',
      hash: 'البصمة',
      publicKey: 'المفتاح العام المكتوب في الملف',
    },
    types: {
      check_in: 'تسجيل دخول',
      check_out: 'تسجيل خروج',
      break_start: 'بداية استراحة',
      break_end: 'نهاية استراحة',
      temporary_exit: 'خروج مؤقت',
      return: 'عودة',
    },
    sources: {
      kiosk: 'جهاز ثابت',
      mobile: 'الهاتف',
      web: 'الويب',
      manual: 'إدخال يدوي',
      rfid: 'بطاقة',
      pin: 'رمز سري',
      qr: 'رمز QR',
    },
    results: {
      valid: ['إثبات صحيح', 'المحتوى سليم، وموقّع بالمفتاح الذي تثق به.'],
      unconfirmed: [
        'المحتوى سليم، لكن هوية الموقّع غير مؤكدة',
        'التوقيع يطابق المفتاح المكتوب في الملف نفسه، ويمكن لأي شخص إنشاء مفتاح. قارن المفتاح أدناه بالمفتاح الذي تثق به.',
      ],
      other_key: [
        'موقّع بمفتاح آخر',
        'التوقيع لا يعود إلى المفتاح الذي أدخلته. قد يكون الإثبات مزوّراً، أو صدر قبل تغيير مفتاح المؤسسة.',
      ],
      bad_trusted_key: [
        'المفتاح المُدخل غير صالح',
        'يجب أن يكون المفتاح العام 32 بايت بترميز base64. لم يكتمل الفحص.',
      ],
      bad_hash: [
        'إثبات معدّل',
        'المحتوى لا يطابق بصمته: لقد تغيّر بعد إصداره.',
      ],
      bad_signature: ['توقيع خاطئ', 'لم يوقّع صاحب المفتاح هذا المحتوى.'],
      malformed: [
        'ملف غير مقروء',
        'هذا ليس إثبات حضور من نوبة، أو أنه غير كامل.',
      ],
    },
  },
  fr: {
    title: 'Vérifier une preuve de pointage',
    intro:
      'Cette page fonctionne sur votre appareil, sans connexion, et n’envoie rien. Enregistrez-la et utilisez-la quand vous voulez, sans devoir faire confiance au serveur.',
    file: 'Fichier de preuve (JSON)',
    paste: 'Ou collez son contenu',
    key: 'Clé publique de confiance (facultatif)',
    keyHint:
      'Prenez-la d’une source indépendante du fichier, par exemple une copie papier remise à l’embauche.',
    verify: 'Vérifier',
    limits:
      'Ce contrôle prouve que la preuve n’a pas changé depuis son émission. Pour savoir si le registre de l’entreprise y correspond toujours, contrôlez-la dans Nawba, page « Preuves de pointage ».',
    fields: {
      type: 'Événement',
      occurredAt: 'Heure de l’événement (Alger)',
      createdAt: 'Heure d’enregistrement (Alger)',
      source: 'Source',
      seq: 'Numéro dans le registre',
      employeeId: 'Identifiant de l’employé',
      eventId: 'Identifiant de l’événement',
      hash: 'Empreinte',
      publicKey: 'Clé publique inscrite dans le fichier',
    },
    types: {
      check_in: 'Entrée',
      check_out: 'Sortie',
      break_start: 'Début de pause',
      break_end: 'Fin de pause',
      temporary_exit: 'Sortie temporaire',
      return: 'Retour',
    },
    sources: {
      kiosk: 'Borne',
      mobile: 'Téléphone',
      web: 'Web',
      manual: 'Saisie manuelle',
      rfid: 'Badge',
      pin: 'Code PIN',
      qr: 'Code QR',
    },
    results: {
      valid: [
        'Preuve valide',
        'Le contenu est intact et signé avec la clé à laquelle vous faites confiance.',
      ],
      unconfirmed: [
        'Contenu intact, signataire non confirmé',
        'La signature correspond à la clé inscrite dans le fichier, mais n’importe qui peut créer une clé. Comparez la clé ci-dessous avec celle à laquelle vous faites confiance.',
      ],
      other_key: [
        'Signée avec une autre clé',
        'La signature ne vient pas de la clé saisie. La preuve est peut-être fausse, ou antérieure à un changement de clé.',
      ],
      bad_trusted_key: [
        'Clé saisie invalide',
        'La clé publique doit faire 32 octets en base64. Le contrôle est incomplet.',
      ],
      bad_hash: [
        'Preuve modifiée',
        'Le contenu ne correspond pas à son empreinte : il a changé après son émission.',
      ],
      bad_signature: [
        'Signature incorrecte',
        'Le détenteur de la clé n’a pas signé ce contenu.',
      ],
      malformed: [
        'Fichier illisible',
        'Ce n’est pas une preuve de pointage Nawba, ou elle est incomplète.',
      ],
    },
  },
  en: {
    title: 'Verify an attendance proof',
    intro:
      'This page runs on your device, offline, and sends nothing. Save it and use it whenever you like, without having to trust the server.',
    file: 'Proof file (JSON)',
    paste: 'Or paste its content',
    key: 'Trusted public key (optional)',
    keyHint:
      'Get it from a source independent of the file, such as a paper copy given to you when you were hired.',
    verify: 'Verify',
    limits:
      'This check proves that the proof has not changed since it was issued. To learn whether the company’s records still match it, check it in Nawba on the “Attendance proofs” page.',
    fields: {
      type: 'Event',
      occurredAt: 'Event time (Algiers)',
      createdAt: 'Recording time (Algiers)',
      source: 'Source',
      seq: 'Number in the ledger',
      employeeId: 'Employee identifier',
      eventId: 'Event identifier',
      hash: 'Hash',
      publicKey: 'Public key written in the file',
    },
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
      mobile: 'Phone',
      web: 'Web',
      manual: 'Manual entry',
      rfid: 'Badge',
      pin: 'PIN',
      qr: 'QR code',
    },
    results: {
      valid: [
        'Valid proof',
        'The content is intact and signed with the key you trust.',
      ],
      unconfirmed: [
        'Intact content, signer not confirmed',
        'The signature matches the key written in the file, but anyone can create a key. Compare the key below with the one you trust.',
      ],
      other_key: [
        'Signed with another key',
        'The signature does not come from the key you entered. The proof may be forged, or older than a key change.',
      ],
      bad_trusted_key: [
        'The key you entered is not valid',
        'The public key must be 32 bytes in base64. The check is incomplete.',
      ],
      bad_hash: [
        'Altered proof',
        'The content does not match its hash: it changed after it was issued.',
      ],
      bad_signature: [
        'Wrong signature',
        'The holder of the key did not sign this content.',
      ],
      malformed: [
        'Unreadable file',
        'This is not a Nawba attendance proof, or it is incomplete.',
      ],
    },
  },
};
const TONES = {
  valid: 'good',
  unconfirmed: 'warn',
  bad_trusted_key: 'warn',
};
const SYMBOLS = { good: '✓', warn: '!', bad: '✕' };
const MAX_FILE_BYTES = 20000;
const byId = (id) => document.getElementById(id);
let language = 'ar';
let outcome = null;

// Receipts are untrusted: every value is written with textContent.
function element(tag, text, className) {
  const node = document.createElement(tag);
  node.textContent = text;
  if (className) node.className = className;
  return node;
}

function formatTime(value) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return value;
  const locale = language === 'ar' ? 'ar-DZ-u-nu-latn' : language;
  return new Intl.DateTimeFormat(locale, {
    dateStyle: 'full',
    timeStyle: 'medium',
    timeZone: 'Africa/Algiers',
  }).format(date);
}

function detailRows({ fields, publicKey, hash }) {
  const copy = COPY[language];
  const values = { ...fields, publicKey, hash };
  return Object.entries(copy.fields).map(([name, label]) => {
    const row = document.createElement('div');
    let value = values[name];
    if (name === 'type' && Object.hasOwn(copy.types, value))
      value = copy.types[value];
    else if (name.endsWith('At')) value = formatTime(value);
    if (name === 'source' && Object.hasOwn(copy.sources, value))
      value = copy.sources[value];
    // <bdi> isolates left-to-right identifiers inside Arabic text.
    const detail = document.createElement('dd');
    detail.append(element('bdi', value));
    row.append(element('dt', label), detail);
    return row;
  });
}

function render() {
  const copy = COPY[language];
  document.documentElement.lang = language;
  document.documentElement.dir = language === 'ar' ? 'rtl' : 'ltr';
  document.title = `Nawba · ${copy.title}`;
  for (const node of document.querySelectorAll('[data-text]'))
    node.textContent = copy[node.dataset.text];
  byId('language').value = language;
  const result = byId('result');
  result.hidden = !outcome;
  if (!outcome) return;
  const tone = TONES[outcome.status] ?? 'bad';
  const [title, text] = copy.results[outcome.status];
  result.className = `card ${tone}`;
  result.replaceChildren(
    element('h2', `${SYMBOLS[tone]} ${title}`),
    element('p', text),
  );
  if (outcome.fields) {
    const list = document.createElement('dl');
    list.append(...detailRows(outcome));
    result.append(list);
  }
}

function clearOutcome() {
  outcome = null;
  render();
}

byId('language').addEventListener('change', (event) => {
  language = event.target.value;
  render();
});
byId('file').addEventListener('change', async (event) => {
  const [file] = event.target.files;
  if (!file) return;
  // An oversized file cannot be a receipt; do not try to read it.
  byId('receipt').value =
    file.size > MAX_FILE_BYTES ? '' : await file.text();
  outcome = NawbaVerifier.checkReceipt(
    byId('receipt').value,
    byId('key').value,
  );
  render();
});
// An old verdict must never stay beside new content.
byId('receipt').addEventListener('input', clearOutcome);
byId('key').addEventListener('input', clearOutcome);
byId('form').addEventListener('submit', (event) => {
  event.preventDefault();
  outcome = NawbaVerifier.checkReceipt(
    byId('receipt').value,
    byId('key').value,
  );
  render();
});

const preferred = (navigator.language || '').slice(0, 2);
if (Object.hasOwn(COPY, preferred)) language = preferred;
render();
