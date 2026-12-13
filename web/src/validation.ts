/**
 * Rules that more than one screen needs, with the text that a person reads
 * when a value breaks them. Keep the wording here, not in a page.
 */

/** A floor PIN is 4 to 12 digits. */
export const PIN_PATTERN = /^\d{4,12}$/;
export const PIN_MESSAGE = 'A PIN is 4 to 12 digits.';

/** The rule object for a react-hook-form field. */
export const PIN_RULE = { pattern: PIN_PATTERN, message: PIN_MESSAGE };

export function isValidPin(value: string): boolean {
  return PIN_PATTERN.test(value);
}

/** An invited account chooses a password of at least 10 characters. */
export const PASSWORD_MIN_LENGTH = 10;
export const PASSWORD_LENGTH_MESSAGE = 'Choose a password of at least 10 characters.';
export const PASSWORD_MISMATCH_MESSAGE = 'The two passwords do not match.';

/** The first problem with a new password, or null when it is acceptable. */
export function passwordError(password: string, confirm: string): string | null {
  if (password.length < PASSWORD_MIN_LENGTH) return PASSWORD_LENGTH_MESSAGE;
  if (password !== confirm) return PASSWORD_MISMATCH_MESSAGE;
  return null;
}
