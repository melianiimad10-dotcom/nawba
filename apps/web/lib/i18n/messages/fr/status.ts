import type { Messages } from '../ar';

/** status messages kept together so translations can be reviewed by domain. */
export const status: Messages['status'] = {
  present: 'Présent',
  late: 'En retard',
  absent: 'Absent',
  missing_checkout: 'Sortie non enregistrée',
  incomplete: 'Dossier incomplet',
  off: 'Repos',
};
