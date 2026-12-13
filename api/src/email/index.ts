import { config } from '../config.ts';
import { createLogProvider } from './providers/log.ts';
import { createResendProvider } from './providers/resend.ts';
import type { EmailDelivery, EmailMessage, EmailProvider } from './types.ts';

export type { EmailDelivery, EmailMessage, EmailStatus, RenderedEmail } from './types.ts';

export interface EmailService {
  /** The configured sender: `resend` or `log`. */
  provider: string;
  /** True only when this process can actually deliver mail. */
  configured: boolean;
  from: string;
  replyTo?: string;
  send(message: EmailMessage): Promise<EmailDelivery>;
}

/**
 * The one place a provider is chosen.
 *
 * Routes ask for the service, not for Resend. Adding a second provider means
 * adding a file in providers/ and a branch here; no caller changes.
 */
export function emailService(): EmailService {
  const { provider, from, replyTo, resendApiKey } = config.email;
  const name = provider === 'resend' ? 'resend' : 'log';

  let inner: EmailProvider | null;
  if (name === 'resend') {
    inner = resendApiKey ? createResendProvider(resendApiKey) : null;
  } else {
    inner = createLogProvider(provider === 'log' ? 'EMAIL_PROVIDER=log' : `unknown provider "${provider}"`);
  }

  return {
    provider: name,
    // Only a real sender counts as configured; the log provider never delivers.
    configured: name !== 'log' && inner !== null,
    from,
    replyTo,
    async send(message) {
      if (!inner) {
        return {
          status: 'skipped',
          provider: name,
          error: 'RESEND_API_KEY is not set, so the invitation was not emailed',
        };
      }
      return inner.send({ ...message, replyTo: message.replyTo ?? replyTo }, from);
    },
  };
}
