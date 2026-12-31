import type { LedgerCopy } from './copy';

/** French strings of the attendance proof page. */
export const fr: LedgerCopy = {
  title: 'Preuves de pointage',
  description:
    'Chaque pointage est scellé par une empreinte qui dépend du pointage précédent. Si quelqu’un change une heure ou supprime un pointage dans la base de données, cela se voit ici.',
  chain: 'Registre de l’entreprise',
  chainHint:
    'Nawba recalcule chaque empreinte et la compare aux pointages actuels.',
  verify: 'Vérifier toute la chaîne',
  intact: 'Le registre est intact',
  intactHint:
    'Chaque pointage correspond à ce qui a été enregistré et la chaîne est continue.',
  altered: 'Le registre ne correspond pas aux données',
  issueCount: 'Anomalies : {count}',
  listLimited: 'Seules les {count} premières sont affichées.',
  notChecked:
    'La vérification n’a pas abouti : on ne peut rien conclure. Réessayez.',
  entries: 'Entrées',
  backfilled: 'Antérieures au registre',
  backfilledHint:
    'Pointages présents avant l’installation du registre : l’entrée atteste seulement leur état ce jour-là.',
  head: 'Empreinte de la dernière entrée',
  headNone: 'Aucune entrée',
  checkedAt: 'Vérifié le',
  checkpoint: 'Télécharger un point de contrôle',
  checkpointHint:
    'Conservez ce fichier signé hors de Nawba : il révélera une réécriture complète du registre.',
  checkpointError: 'Le point de contrôle n’a pas pu être téléchargé.',
  copy: 'Copier',
  copied: 'Copié',
  copyFailed: 'Copie impossible. Sélectionnez le texte et copiez-le.',
  issueEntry: 'Entrée {seq}',
  intactEntry: 'Conforme au registre',
  plates: { good: 'Conforme', bad: 'Falsifié', after: 'Non prouvé' },
  issues: {
    event_modified: 'Pointage modifié après son enregistrement',
    event_deleted: 'Pointage supprimé après son enregistrement',
    event_unrecorded: 'Pointage ajouté sans passer par le registre',
    entry_modified: 'Entrée du registre modifiée',
    chain_broken: 'Chaîne rompue avant cette entrée',
    entry_missing: 'Entrée absente du registre',
  },
  change: 'enregistré {recorded}, maintenant {current}',
  textChanged: 'texte modifié (seule son empreinte est conservée)',
  none: 'aucun',
  fields: {
    organizationId: 'Entreprise',
    seq: 'Numéro d’entrée',
    eventId: 'Pointage',
    employeeId: 'Employé',
    branchId: 'Agence',
    type: 'Type',
    source: 'Source',
    occurredAt: 'Heure du pointage',
    createdAt: 'Heure de saisie',
    createdByUserId: 'Saisi par',
    deviceId: 'Appareil',
    reason: 'Motif',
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
  mine: 'Mes preuves',
  mineHint:
    'Téléchargez la preuve de chaque pointage et gardez-la : personne ne peut modifier votre copie.',
  mineEmpty: 'Une preuve apparaîtra ici pour chacun de vos pointages.',
  mineError: 'Vos preuves n’ont pas pu être chargées. Rechargez la page.',
  existedBefore: 'Antérieur au registre',
  receipt: 'Télécharger la preuve',
  noReceipt: 'Pas de preuve : entrée modifiée',
  previous: 'Plus récentes',
  next: 'Plus anciennes',
  page: 'Page {page} sur {pages}',
  check: 'Contrôler une preuve',
  checkHint:
    'Choisissez un fichier de preuve ou collez son contenu pour le comparer aux données actuelles de Nawba.',
  file: 'Fichier de preuve (JSON)',
  paste: 'Ou collez le contenu',
  checkAction: 'Contrôler la preuve',
  malformed:
    'Ce n’est pas une preuve de pointage Nawba, ou elle est incomplète.',
  checks: {
    valid: {
      title: 'Conforme',
      text: 'La preuve est authentique et le pointage n’a pas changé.',
    },
    bad_hash: {
      title: 'Preuve modifiée',
      text: 'Le contenu du fichier ne correspond pas à son empreinte : il a changé après son émission.',
    },
    bad_signature: {
      title: 'Signature incorrecte',
      text: 'Nawba n’a pas signé ce contenu.',
    },
    unknown_key: {
      title: 'Clé inconnue',
      text: 'Ce fichier est signé avec une clé que Nawba n’utilise pas actuellement : il est faux, ou antérieur à un changement de clé.',
    },
    entry_missing: {
      title: 'Aucune entrée accessible',
      text: 'La signature est correcte, mais l’entrée est absente du registre ou vous n’avez pas le droit de la consulter.',
    },
    entry_changed: {
      title: 'Registre modifié',
      text: 'Le registre actuel ne correspond pas à ce qui a été scellé lors du pointage.',
    },
    event_changed: {
      title: 'Pointage modifié',
      text: 'Le pointage a été modifié après son enregistrement.',
    },
    event_deleted: {
      title: 'Pointage supprimé',
      text: 'Le pointage enregistré n’existe plus.',
    },
  },
  independent: 'Vérifier sans faire confiance à Nawba',
  independentHint:
    'La page de vérification autonome fonctionne hors connexion. Enregistrez-la et gardez une copie de la clé publique ailleurs, par exemple sur papier.',
  publicKey: 'Clé publique',
  keyError: 'La clé publique n’a pas pu être chargée.',
  openVerifier: 'Ouvrir le vérificateur autonome',
};
