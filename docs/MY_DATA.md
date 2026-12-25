# Mes données

La page « Mes données » permet à chaque employé de télécharger une copie de ce que
Nawba enregistre sur lui. Le fichier est en JSON : un éditeur de texte ou un autre
logiciel peut le lire sans Nawba.

## Fonctionnement

- `POST /my-data/export` avec le mot de passe actuel. Aucun paramètre ne désigne un
  employé : chacun ne peut obtenir que sa propre copie.
- Un mot de passe faux compte comme une connexion ratée. Après 5 erreurs, le compte est
  bloqué 15 minutes.
- Chaque copie ajoute une ligne `my_data.exported` au journal d'audit. Si cette ligne ne
  peut pas être écrite, rien n'est envoyé.
- La réponse porte `Cache-Control: no-store` et le service worker ne la garde pas. Le
  fichier téléchargé n'est pas chiffré : c'est à l'employé de le protéger.
- Les tableaux CSV des pointages et des bulletins sont créés dans le navigateur. Un texte
  qu'un tableur prendrait pour une formule reçoit une apostrophe devant.

## Format

`format` vaut `nawba-my-data` et `version` vaut 1. `parts` contient 20 parties. Chacune a un
titre, une description, `total` (lignes en base), `included` (lignes copiées), `complete`
et `items`.

- Les heures sont en ISO 8601, en temps universel. Les jours s'écrivent AAAA-MM-JJ.
- Les montants de paie sont en centimes.
- Au-delà de 25 000 lignes dans une partie, les plus anciennes sont coupées et `complete`
  vaut `false`. Avec quatre pointages par jour et 250 jours par an, cela représente
  25 ans de travail.
- `withheld` donne le nom des champs qui existent mais ne sont pas montrés.
- Chaque pointage contient son reçu signé. L'objet `receipt`, enregistré seul dans un
  fichier, se vérifie avec `scripts/verify-receipt.mjs`.

## Ce qui est inclus

| Table | Partie | Remarque |
| --- | --- | --- |
| `users`, `user_roles`, `roles` | `account` | Sans mot de passe ni secret |
| `employees`, `branches`, `departments` | `employee` | Avec le contact d'urgence donné par l'employé |
| `attendance_events`, `attendance_ledger` | `attendanceEvents` | Pointage, entrée au registre et reçu signé |
| `attendance_sessions` | `attendanceDays` | |
| `attendance_adjustments` | `corrections` | Avec la réponse |
| `attendance_qr_scans` | `qrScans` | Sans les identifiants techniques |
| `shift_assignments`, `shifts` | `shifts` | |
| `shift_swaps` | `shiftSwaps` | Collègue non nommé, son motif non copié |
| `leave_requests`, `leave_types` | `leaveRequests` | |
| `leave_balances` | `leaveBalances` | |
| `overtime_requests` | `overtime` | |
| `payroll_slips`, `payroll_revisions` | `payslips` | Toutes les versions d'un bulletin validé ou payé |
| `hr_records` | `hrRecords` | Type, étape et dates, sans les textes |
| `notifications` | `notifications` | Sans le nom d'un autre employé |
| `user_sessions` | `devices` | Sans l'identifiant de session |
| `password_reset_tokens` | `passwordResets` | Dates seulement |
| `employee_file_views` | `fileViews`, `filesOpenedByMe` | Fonction de celui qui a ouvert, sans nom |
| `camera_accesses`, `cameras` | `camerasWatchedByMe` | |
| `audit_logs` | `activity` | Actions de la personne ou sur son dossier, avec une liste fermée de détails |

## Ce qui est laissé de côté

| Donnée | Raison |
| --- | --- |
| Empreinte du mot de passe, secret et codes de la double vérification, compteurs internes, jetons | Ils servent à protéger le compte |
| Titre, détail, notes et étapes du dossier RH | Nawba ne les montre pas à l'employé. Voir ci-dessous |
| Montants d'un bulletin en brouillon | Nawba ne les montre pas à l'employé avant validation |
| Motif écrit par un responsable dans le journal d'audit | L'employé n'y a pas accès dans Nawba |
| Noms et e-mails des autres | Remplacés par leurs rôles actuels, ou par ceux du moment dans le journal |
| Nom du collègue d'un échange | L'employé le connaît, mais le fichier peut circuler hors de Nawba |
| `attendance_qr_tokens` | La lecture correspondante est déjà dans `qrScans` |
| `attendance_qr_codes`, `branch_nfc`, `permissions`, `role_permissions`, `public_holidays` | Réglages de l'entreprise, pas des données sur la personne |
| Demandes décidées, pointages saisis et bulletins préparés pour d'autres | Ces lignes concernent d'autres personnes. Celles que le journal contient figurent dans `activity`, sans dire pour qui |
| Candidature (`hr_records` de type `hiring`) | Elle n'est reliée à aucun employé dans la base |

## Limites

- **Dossier RH.** Aujourd'hui, seuls les RH et les administrateurs peuvent lire ces
  éléments. La copie signale chaque texte rempli dans `withheld`, sans le révéler. Les
  montrer est une décision de l'entreprise, qui n'a pas été prise ici.
- Un texte libre visible par l'employé, comme la réponse à une demande, est copié tel
  quel. S'il cite quelqu'un, le nom reste dans le fichier.
- Le reçu d'un pointage contient l'identifiant technique du compte qui l'a saisi, sans
  nom. Le retirer rendrait le reçu invérifiable.
- Si un compte est rattaché à un autre employé, ses notifications, ses appareils et ses
  actions restent ceux du compte.
- La copie ne contient ni les sauvegardes, ni les documents gardés hors de Nawba.

## Alertes et téléphones

Les conclusions d'alertes se lisent sur la page « Alertes », où les autres personnes
ne sont pas nommées. La copie ne les contient pas, ni la marque aléatoire du
navigateur, ni la ligne qui compte le téléphone comme témoin.
