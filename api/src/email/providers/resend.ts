import type { EmailDelivery, EmailMessage, EmailProvider } from '../types.ts';

const RESEND_ENDPOINT = 'https://api.resend.com/emails';
const TIMEOUT_MS = 10_000;

interface ResendError {
  message?: string;
  name?: string;
  statusCode?: number;
}

/**
 * Resend over plain HTTP: no SDK, no dependency to keep current.
 *
 * A failure is returned, never thrown. An invitation that was created but not
 * emailed is still a usable invitation — the admin gets the link back and can
 * pass it on — so delivery must not roll the invitation back.
 */
export function createResendProvider(apiKey: string): EmailProvider {
  return {
    name: 'resend',
    async send(message: EmailMessage, from: string): Promise<EmailDelivery> {
      try {
        const response = await fetch(RESEND_ENDPOINT, {
          method: 'POST',
          headers: {
            authorization: `Bearer ${apiKey}`,
            'content-type': 'application/json',
          },
          body: JSON.stringify({
            from,
            to: [message.to],
            subject: message.subject,
            html: message.html,
            text: message.text,
            ...(message.replyTo ? { reply_to: message.replyTo } : {}),
          }),
          signal: AbortSignal.timeout(TIMEOUT_MS),
        });

        const payload = (await response.json().catch(() => null)) as
          | ({ id?: string } & ResendError)
          | null;

        if (!response.ok) {
          return {
            status: 'failed',
            provider: 'resend',
            error: payload?.message ?? `Resend responded ${response.status}`,
          };
        }
        return { status: 'sent', provider: 'resend', id: payload?.id };
      } catch (error) {
        return {
          status: 'failed',
          provider: 'resend',
          error: error instanceof Error ? error.message : 'Resend could not be reached',
        };
      }
    },
  };
}
