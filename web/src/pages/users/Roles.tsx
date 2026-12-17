import { useMemo, useState } from 'react';
import { Controller, useForm } from 'react-hook-form';
import { Link } from 'react-router-dom';
import { ApiError } from '../../api';
import { useRoles } from '../../hooks/useRoles';
import type { PermissionEntry, RoleEntry } from '../../types';

function message(error: unknown): string {
  return error instanceof ApiError ? error.message : 'Something went wrong. Try again.';
}

function withPermission(list: string[], key: string, on: boolean): string[] {
  return on ? [...list, key] : list.filter((entry) => entry !== key);
}

interface RoleForm {
  label: string;
  key: string;
  summary: string;
  permissions: string[];
}

export default function Roles() {
  const {
    roles,
    permissions,
    ready,
    error,
    setError,
    createRole: createRoleRow,
    updateRole: updateRoleRow,
    deleteRole: deleteRoleRow,
  } = useRoles();
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const [creatingRole, setCreatingRole] = useState(false);
  const roleForm = useForm<RoleForm>({
    defaultValues: { label: '', key: '', summary: '', permissions: [] },
    mode: 'onChange',
  });
  const roleValues = roleForm.watch();

  const [accessFor, setAccessFor] = useState<string | null>(null);
  const [accessDraft, setAccessDraft] = useState<string[]>([]);
  const [detailsDraft, setDetailsDraft] = useState({ label: '', summary: '' });

  const labels = useMemo(
    () => new Map(permissions.map((permission) => [permission.key, permission.label])),
    [permissions],
  );

  const roleLabels = useMemo(
    () => new Map(roles.map((role) => [role.key, role.label])),
    [roles],
  );

  const groups = useMemo(() => {
    const grouped = new Map<string, PermissionEntry[]>();
    for (const permission of permissions) {
      const list = grouped.get(permission.group) ?? [];
      list.push(permission);
      grouped.set(permission.group, list);
    }
    return [...grouped.entries()];
  }, [permissions]);

  async function run(action: () => Promise<string>): Promise<void> {
    setBusy(true);
    setError(null);
    setNotice(null);
    try {
      setNotice(await action());
    } catch (err) {
      setError(message(err));
    } finally {
      setBusy(false);
    }
  }

  const createRole = roleForm.handleSubmit((values) => {
    void run(async () => {
      const created = await createRoleRow({
        label: values.label,
        summary: values.summary,
        ...(values.key.trim() ? { key: values.key.trim() } : {}),
        permissions: values.permissions,
      });
      setCreatingRole(false);
      roleForm.reset();
      return `${created.label} created. Assign it under Users.`;
    });
  });

  function saveRole(role: RoleEntry) {
    void run(async () => {
      const saved = await updateRoleRow(role.key, {
        label: detailsDraft.label,
        summary: detailsDraft.summary,
        permissions: accessDraft,
      });
      setAccessFor(null);
      return `${saved.label} saved. The change applies on the next request.`;
    });
  }

  function removeRole(role: RoleEntry) {
    if (!window.confirm(`Delete the role ${role.label}? This cannot be undone.`)) return;
    void run(async () => {
      await deleteRoleRow(role.key);
      return `${role.label} deleted.`;
    });
  }

  const permissionChoices = (value: string[], onChange: (next: string[]) => void) => (
    <div className="perm-grid">
      {groups.map(([group, entries]) => (
        <div key={group} className="perm-group">
          <p className="perm-group-title">{group}</p>
          {entries.map((permission) => (
            <label
              key={permission.key}
              className={value.includes(permission.key) ? 'perm-check is-on' : 'perm-check'}
              title={
                permission.description
                  ? `${permission.key} — ${permission.description}`
                  : permission.key
              }
            >
              <input
                type="checkbox"
                checked={value.includes(permission.key)}
                onChange={(event) =>
                  onChange(withPermission(value, permission.key, event.target.checked))
                }
              />
              <span>{permission.label}</span>
            </label>
          ))}
        </div>
      ))}
    </div>
  );

  return (
    <div className="page">
      <header className="page-head">
        <div>
          <h1>Roles and permissions</h1>
          <p className="subtitle">
            A role is a set of permission fields. The catalogue below is fixed in the API, so a role
            can only grant something a route actually checks — and a change here applies on the next
            request, because hiding a button is never the control. Assign roles under{' '}
            <Link to="/users">Users</Link>.
          </p>
        </div>
        <div className="page-actions">
          <button
            type="button"
            className="button"
            onClick={() => {
              setCreatingRole((open) => !open);
              roleForm.setValue('permissions', []);
            }}
          >
            {creatingRole ? 'Cancel' : 'New role'}
          </button>
        </div>
      </header>

      {error && (
        <p className="error" role="alert">
          {error}
        </p>
      )}
      {notice && (
        <p className="notice" role="status">
          {notice}
        </p>
      )}

      {creatingRole && (
        <section className="panel">
          <h2>New role</h2>
          <form className="role-form" onSubmit={(event) => void createRole(event)}>
            <label className="field">
              <span>Name</span>
              <input
                {...roleForm.register('label')}
                placeholder="Night shift lead"
                autoFocus
              />
            </label>
            <label className="field">
              <span>Key (optional)</span>
              <input
                className="mono"
                {...roleForm.register('key')}
                placeholder="night_shift_lead"
              />
            </label>
            <label className="field">
              <span>Summary (optional)</span>
              <input
                {...roleForm.register('summary')}
                placeholder="Covers the floor after 22:00"
              />
            </label>
            <div className="field role-permissions">
              <span>What it grants</span>
              <Controller
                control={roleForm.control}
                name="permissions"
                render={({ field }) => permissionChoices(field.value, field.onChange)}
              />
            </div>
            <div className="invite-actions">
              <button
                type="submit"
                className="button primary"
                disabled={busy || !roleValues.label.trim()}
              >
                {busy ? 'Saving…' : 'Create role'}
              </button>
              <p className="hint">
                Leave the key blank and it is built from the name. A role with no permissions can
                still be assigned, but its holder can only sign in.
              </p>
            </div>
          </form>
        </section>
      )}

      {!ready && <p className="hint">Loading roles…</p>}

      {ready && (
        <div className="role-grid">
          {roles.map((role) => (
            <article key={role.key} className="role-card">
              <header className="role-head">
                <div>
                  <h2>{role.label}</h2>
                  <p className="role-key mono">{role.key}</p>
                </div>
                <span className="role-count">
                  {role.members.length} {role.members.length === 1 ? 'person' : 'people'}
                </span>
              </header>

              {role.summary && <p className="hint">{role.summary}</p>}

              <div className="perm-chips">
                {role.permissions.length === 0 ? (
                  <span className="hint">Grants nothing.</span>
                ) : (
                  role.permissions.map((key) => (
                    <span key={key} className="chip" title={key}>
                      {labels.get(key) ?? key}
                    </span>
                  ))
                )}
              </div>

              <p className="role-members">
                {role.members.length === 0
                  ? 'Nobody holds this role.'
                  : role.members
                      .map((member) => (member.active ? member.name : `${member.name} (disabled)`))
                      .join(' · ')}
              </p>

              <div className="role-actions">
                <button
                  type="button"
                  className="button small"
                  onClick={() => {
                    setAccessFor(accessFor === role.key ? null : role.key);
                    setAccessDraft(role.permissions);
                    setDetailsDraft({ label: role.label, summary: role.summary });
                  }}
                >
                  {accessFor === role.key ? 'Close' : 'Edit role'}
                </button>
                {role.isSystem ? (
                  <span className="system-tag">System role</span>
                ) : (
                  <button type="button" className="button small" onClick={() => removeRole(role)}>
                    Delete
                  </button>
                )}
              </div>

              {accessFor === role.key && (
                <div className="access-editor">
                  <label className="field">
                    <span>Name</span>
                    <input
                      value={detailsDraft.label}
                      onChange={(event) =>
                        setDetailsDraft({ ...detailsDraft, label: event.target.value })
                      }
                    />
                  </label>
                  <label className="field">
                    <span>Summary</span>
                    <input
                      value={detailsDraft.summary}
                      onChange={(event) =>
                        setDetailsDraft({ ...detailsDraft, summary: event.target.value })
                      }
                    />
                  </label>
                  <div className="field">
                    <span>What it grants</span>
                    {permissionChoices(accessDraft, setAccessDraft)}
                  </div>
                  <div className="inline-edit-row">
                    <button
                      type="button"
                      className="button primary small"
                      disabled={busy || !detailsDraft.label.trim()}
                      onClick={() => saveRole(role)}
                    >
                      Save role
                    </button>
                    <button type="button" className="button small" onClick={() => setAccessFor(null)}>
                      Cancel
                    </button>
                  </div>
                </div>
              )}
            </article>
          ))}
        </div>
      )}
      <section>
        <h2 className="section-title">
          Permission catalogue <span className="hint">{permissions.length}</span>
        </h2>
        <p className="hint" style={{ marginTop: 8 }}>
          These are the permission fields a role can grant. The catalogue lives in the API beside the
          route guards, so it cannot be extended from here: a permission no route checks would be a
          label pretending to be a control.
        </p>

        <div className="table-wrap">
          <table className="table">
            <thead>
              <tr>
                <th>Permission</th>
                <th>Group</th>
                <th>Granted by</th>
              </tr>
            </thead>
            <tbody>
              {permissions.map((permission) => (
                <tr key={permission.key}>
                  <td>
                    <div>{permission.label}</div>
                    <div className="mono muted small">{permission.key}</div>
                    {permission.description && <div className="hint">{permission.description}</div>}
                  </td>
                  <td className="muted">{permission.group}</td>
                  <td className="muted">
                    {permission.roles.length
                      ? permission.roles.map((key) => roleLabels.get(key) ?? key).join(', ')
                      : '—'}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </section>
    </div>
  );
}
