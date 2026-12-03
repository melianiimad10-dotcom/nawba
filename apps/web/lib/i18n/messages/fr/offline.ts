import type { Messages } from '../ar';

/** offline messages kept together so translations can be reviewed by domain. */
export const offline: Messages['offline'] = {
  pending: '{count} action(s) de présence en attente de synchronisation',
  queued:
    'Enregistré hors ligne. La synchronisation se fera au retour de la connexion.',
  synced: 'Présence hors ligne synchronisée.',
  error: "La synchronisation hors ligne n'a pas encore abouti.",
  pageTitle: 'Vous êtes hors ligne',
  pageHint:
    'Reconnectez-vous pour continuer. Les actions enregistrées seront synchronisées automatiquement.',
  retry: 'Réessayer',
};
