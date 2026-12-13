/**
 * The shape every email takes, no matter who delivers it.
 *
 * Callers never touch a provider: they build a message from a template and
 * hand it to the service, so moving from Resend to another sender is one file
 * in providers/, not a search through the routes.
 */
export interface EmailMessage {
  to: string;
  subject: string;
  /** Rendered HTML. Always built by a template in templates/. */
  html: string;
  /** Plain-text alternative for clients that refuse HTML. */
  text: string;
  replyTo?: string;
}

export type EmailStatus = 'sent' | 'skipped' | 'failed';

export interface EmailDelivery {
  status: EmailStatus;
  provider: string;
  /** Provider message id, when the provider returns one. */
  id?: string;
  /** Why nothing was sent, or what the provider said. */
  error?: string;
}

export interface EmailProvider {
  name: string;
  send(message: EmailMessage, from: string): Promise<EmailDelivery>;
}

/** A rendered email, before an address is attached to it. */
export interface RenderedEmail {
  subject: string;
  html: string;
  text: string;
}
