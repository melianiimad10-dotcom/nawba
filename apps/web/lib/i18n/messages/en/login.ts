import type { Messages } from '../ar';

/** login messages kept together so translations can be reviewed by domain. */
export const login: Messages['login'] = {
  storyTitle: 'Every shift starts here.',
  storyLead: 'Attendance, schedules and payroll in one place.',
  title: 'Welcome back',
  subtitle: 'Sign in to your workspace.',
  workspace: 'Workspace',
  showPassword: 'Show password',
  hidePassword: 'Hide password',
  submit: 'Sign in',
  email: 'Email address',
  password: 'Password',
  submitting: 'Signing in…',
  invalid: 'Invalid credentials.',
  connection:
    'Cannot reach the service. Check that the API is running.',
  genericError: 'Sign-in failed.',
};
