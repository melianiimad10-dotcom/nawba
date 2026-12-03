import type { Messages } from '../ar';

/** requests messages kept together so translations can be reviewed by domain. */
export const requests: Messages['requests'] = {
  eyebrow: 'Approbations',
  title: 'Demandes',
  subtitle: 'Corrections de présence, congés et heures supplémentaires.',
  corrections: 'Corrections de présence',
  leave: 'Congés',
  overtime: 'Heures supplémentaires',
  empty: 'Aucune demande en attente.',
  approve: 'Approuver',
  reject: 'Refuser',
  note: 'Note (facultatif)',
  approved: 'Demande approuvée.',
  rejected: 'Demande refusée.',
  error: 'Impossible de terminer la décision.',
  employee: 'Employé',
  date: 'Date',
  reason: 'Motif',
  status: 'Statut',
  type: 'Type',
  minutes: 'Minutes',
  days: 'Jours',
  from: 'Du',
  to: 'Au',
};
