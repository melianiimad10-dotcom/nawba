import type { Messages } from '../ar';

/** errors messages kept together so translations can be reviewed by domain. */
export const errors: Messages['errors'] = {
  generic: 'Impossible de terminer la demande. Réessayez.',
  unauthorized: 'Session expirée. Veuillez vous reconnecter.',
  forbidden: "Vous n'avez pas la permission d'effectuer cette action.",
  notFound: 'La ressource demandée est introuvable.',
  validation: 'Veuillez vérifier les données saisies.',
  network: 'Impossible de joindre le service.',
};
