import type { Messages } from '../ar';

/** attendance messages kept together so translations can be reviewed by domain. */
export const attendance: Messages['attendance'] = {
  eyebrow: 'Présence',
  title: 'Enregistrer la présence',
  subtitle:
    '{date} — enregistrez les entrées, sorties et événements quotidiens.',
  today: "Aujourd'hui",
  newEvent: 'Nouvel événement',
  newEventHint:
    "Choisissez l'employé et le type d'événement ; la journée sera recalculée.",
  employee: 'Employé',
  eventType: "Type d'événement",
  checkIn: 'Entrée',
  checkOut: 'Sortie',
  breakStart: 'Début de pause',
  breakEnd: 'Fin de pause',
  submit: 'Enregistrer',
  submitting: 'Enregistrement…',
  success: 'Événement enregistré et journée mise à jour.',
  error: "Impossible d'enregistrer l'événement.",
  connection: 'Impossible de joindre le service.',
  todayLog: 'Journal du jour',
  todayLogHint: 'Actualisé après chaque enregistrement.',
  errorLoad: 'Impossible de charger la présence.',
  noEmployees: 'Aucun employé.',
  noEmployeesHint: "Ajoutez d'abord un employé depuis la page Employés.",
};
