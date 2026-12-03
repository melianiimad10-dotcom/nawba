import type { Messages } from '../ar';

/** login messages kept together so translations can be reviewed by domain. */
export const login: Messages['login'] = {
  storyEyebrow: 'Workforce OS',
  storyTitle: 'Gérez la présence et les agences avec clarté.',
  storyLead:
    "Une plateforme unifiée pour l'équipe Solution Maxi : présence quotidienne, agences, employés et rapports évolutifs.",
  pointLive: 'Présence en temps réel',
  pointBranches: 'Cloisonnement des agences',
  pointPermissions: 'Permissions précises',
  title: 'Connexion',
  subtitle:
    'Accédez à votre espace avec votre adresse e-mail professionnelle et votre mot de passe.',
  email: 'Adresse e-mail',
  password: 'Mot de passe',
  submit: 'Se connecter',
  submitting: 'Connexion…',
  invalid: 'Identifiants incorrects.',
  connection:
    "Impossible de joindre le service. Vérifiez que l'API est démarrée.",
  genericError: 'Échec de la connexion.',
};
