import type { EmailDelivery, EmailMessage, EmailProvider } from '../types.ts';

/**
 * Development provider: writes what would have been sent and says plainly that
 * nothing left the machine. Never reports "sent" — a log line is not delivery.
 */
export function createLogProvider(reason = 'no email provider is configured'): EmailProvider {
  return {
    name: 'log',
    async send(message: EmailMessage): Promise<EmailDelivery> {
      console.log(`[email] skipped (${reason}) to=${message.to} subject=${JSON.stringify(message.subject)}`);
      return { status: 'skipped', provider: 'log', error: reason };
    },
  };
}
