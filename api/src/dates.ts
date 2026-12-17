/** Postgres `date` comes back as UTC midnight; the API speaks `YYYY-MM-DD`. */
export function dateOnly(value: Date): string {
  return value.toISOString().slice(0, 10);
}

/** Turns a `YYYY-MM-DD` string into the date Prisma expects for a `date` column. */
export function parseDateOnly(value: string): Date {
  return new Date(`${value}T00:00:00.000Z`);
}
