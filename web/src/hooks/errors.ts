import { ApiError } from '../api';

/** The API's own message when it has one, otherwise the page's fallback. */
export function errorMessage(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}
