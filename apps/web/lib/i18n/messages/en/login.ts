import type { Messages } from '../ar';

/** login messages kept together so translations can be reviewed by domain. */
export const login: Messages['login'] = {
  storyEyebrow: 'Workforce OS',
  storyTitle: 'Manage attendance and branches with clarity.',
  storyLead:
    'One platform for the Solution Maxi team: daily attendance, branches, employees, and scalable reporting.',
  pointLive: 'Live attendance',
  pointBranches: 'Branch isolation',
  pointPermissions: 'Precise permissions',
  title: 'Sign in',
  subtitle: 'Enter your work email and password to access your workspace.',
  email: 'Email address',
  password: 'Password',
  submit: 'Sign in',
  submitting: 'Signing in…',
  invalid: 'Invalid credentials.',
  connection: 'Cannot reach the service. Check that the API is running.',
  genericError: 'Sign-in failed.',
};
