import { useCallback, useEffect, useState } from 'react';
import { request, storeSession } from '../api';
import type { InvitationPreview, User } from '../types';
import { errorMessage } from './errors';

/** The invitation behind a link, and the account it creates. */
export function useInvitation(token: string) {
  const [preview, setPreview] = useState<InvitationPreview | null>(null);
  const [invalid, setInvalid] = useState<string | null>(null);

  useEffect(() => {
    request<InvitationPreview>(`/api/auth/invitation/${encodeURIComponent(token)}`)
      .then(setPreview)
      .catch((err) => setInvalid(errorMessage(err, 'This invitation could not be loaded.')));
  }, [token]);

  const accept = useCallback(
    async (password: string) => {
      const result = await request<{ token: string; user: User }>('/api/auth/accept-invite', {
        method: 'POST',
        body: { token, password },
      });
      storeSession(result.token, result.user);
      return result.user;
    },
    [token],
  );

  return { preview, invalid, accept };
}
