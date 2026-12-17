/** A role key. Roles are rows now, so the set is not fixed in the client. */
export type Role = string;

export interface User {
  id: string;
  name: string;
  /** Office sign-in address; null for a badge-and-PIN floor account. */
  email?: string | null;
  roles: Role[];
  /** Permission keys the API will accept for this account. */
  permissions: string[];
}
