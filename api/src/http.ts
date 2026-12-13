import { createHash } from 'node:crypto';
import type { NextFunction, Request, Response } from 'express';

export class HttpError extends Error {
  status: number;
  details?: unknown;

  constructor(status: number, message: string, details?: unknown) {
    super(message);
    this.status = status;
    this.details = details;
  }
}

export function badRequest(message: string, details?: unknown): never {
  throw new HttpError(400, message, details);
}

export function notFound(message: string): never {
  throw new HttpError(404, message);
}

export function conflict(message: string, details?: unknown): never {
  throw new HttpError(409, message, details);
}

/** Express 5 types route params as string | string[]; this narrows one safely. */
export function param(req: Request, name: string): string {
  const value = req.params[name];
  if (Array.isArray(value)) return value[0] ?? '';
  return value ?? '';
}

/** Stable JSON: sorted keys, so the hash of a record is reproducible. */
export function canonicalJson(value: unknown): string {
  if (value === null || typeof value !== 'object') return JSON.stringify(value);
  if (Array.isArray(value)) return `[${value.map(canonicalJson).join(',')}]`;
  const entries = Object.entries(value as Record<string, unknown>)
    .filter(([, v]) => v !== undefined)
    .sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0));
  return `{${entries.map(([k, v]) => `${JSON.stringify(k)}:${canonicalJson(v)}`).join(',')}}`;
}

export function sha256(value: unknown): string {
  return createHash('sha256').update(canonicalJson(value)).digest('hex');
}

export function asString(value: unknown, field: string, max = 500): string {
  if (typeof value !== 'string' || !value.trim()) badRequest(`${field} is required`);
  const trimmed = value.trim();
  if (trimmed.length > max) badRequest(`${field} is too long`);
  return trimmed;
}

export function asNumber(value: unknown, field: string): number {
  const n = typeof value === 'string' ? Number(value) : value;
  if (typeof n !== 'number' || !Number.isFinite(n)) badRequest(`${field} must be a number`);
  return n;
}

export function oneOf<T extends string>(value: unknown, allowed: readonly T[], field: string): T {
  if (typeof value !== 'string' || !allowed.includes(value as T)) {
    badRequest(`${field} must be one of: ${allowed.join(', ')}`);
  }
  return value as T;
}

export function errorHandler(
  error: unknown,
  _req: Request,
  res: Response,
  _next: NextFunction,
) {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message, details: error.details });
    return;
  }
  const message = error instanceof Error ? error.message : 'unexpected error';
  // A constraint violation is usually a bug in this API, not in the request.
  console.error('[api]', error);
  res.status(500).json({ error: 'internal error', detail: message });
}
