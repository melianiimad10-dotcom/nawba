import type { Messages } from '../ar';

/** login messages kept together so translations can be reviewed by domain. */
export const login: Messages['login'] = {
  storyTitle: 'Le rythme de vos équipes.',
  storyLead: 'Présences, plannings et paie au même endroit.',
  title: 'Bienvenue',
  subtitle: 'Connectez-vous à votre espace de travail.',
  workspace: 'Espace',
  showPassword: 'Afficher le mot de passe',
  hidePassword: 'Masquer le mot de passe',
  submit: 'Se connecter',
  email: 'Adresse e-mail',
  password: 'Mot de passe',
  submitting: 'Connexion…',
  invalid: 'Identifiants incorrects.',
  connection:
    "Impossible de joindre le service. Vérifiez que l'API est démarrée.",
  genericError: 'Échec de la connexion.',
};
