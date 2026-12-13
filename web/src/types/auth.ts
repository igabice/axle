/** A role key. Roles are rows now, so the set is not fixed in the client. */
export type Role = string;

export interface User {
  id: string;
  name: string;
  roles: Role[];
  /** Permission keys the API will accept for this account. */
  permissions: string[];
}
