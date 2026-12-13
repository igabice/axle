import type { Role, RoleEntry } from '../types';

/**
 * The tick-box list of every role in the catalogue. Shared by the invite form,
 * the inline editor on the Users page and the user detail page, so the set of
 * choices is always read from the API rather than hardcoded.
 */
export default function RoleChoices({
  roles,
  value,
  onChange,
  disabled,
}: {
  roles: RoleEntry[];
  value: Role[];
  onChange: (next: Role[]) => void;
  disabled?: boolean;
}) {
  return (
    <div className="role-choices">
      {roles.map((entry) => {
        const on = value.includes(entry.key);
        return (
          <label
            key={entry.key}
            className={on ? 'role-choice is-on' : 'role-choice'}
            title={entry.summary}
          >
            <input
              type="checkbox"
              checked={on}
              disabled={disabled}
              onChange={() =>
                onChange(on ? value.filter((role) => role !== entry.key) : [...value, entry.key])
              }
            />
            {entry.label}
          </label>
        );
      })}
    </div>
  );
}
