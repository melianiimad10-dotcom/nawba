import type { ReactNode } from 'react';

export interface FormFeedbackProps {
  /** Error message; rendered as an assertive alert so screen readers announce it. */
  error?: ReactNode;
  /** Success message; rendered as a polite status update. */
  success?: ReactNode;
}

/**
 * Standard error / success messages shown under a form after submission.
 * Renders nothing when both messages are empty.
 */
export function FormFeedback({ error, success }: FormFeedbackProps) {
  return (
    <>
      {error ? (
        <p className="alert alert-danger" role="alert">
          {error}
        </p>
      ) : null}
      {success ? (
        <p className="alert alert-success" role="status">
          {success}
        </p>
      ) : null}
    </>
  );
}
