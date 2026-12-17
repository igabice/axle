import { button, details, emailLayout, fallbackLink, paragraph } from '../layout.ts';
import type { RenderedEmail } from '../types.ts';

export interface InvitationEmailInput {
  /** The invitee, as typed by the administrator. May be empty. */
  name: string;
  email: string;
  invitedBy?: string | null;
  roleLabels: string[];
  acceptUrl: string;
  expiresAt: string | Date;
}

function formatExpiry(value: string | Date): string {
  const date = value instanceof Date ? value : new Date(value);
  if (Number.isNaN(date.getTime())) return 'in 7 days';
  return new Intl.DateTimeFormat('en-GB', {
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    timeZone: 'UTC',
  }).format(date);
}

/**
 * The invitation email. It carries a one-time link and nothing else: no
 * password, no PIN, and no role detail the recipient could act on without
 * accepting.
 */
export function renderInvitationEmail(input: InvitationEmailInput): RenderedEmail {
  const expiry = formatExpiry(input.expiresAt);
  const roles = input.roleLabels.length ? input.roleLabels.join(', ') : 'the access your manager set up';
  const invitedBy = input.invitedBy?.trim();
  const greeting = input.name.trim() ? `Hello ${input.name.trim()},` : 'Hello,';

  const subject = 'Your Axle Manager invitation';
  const preheader = `Set a password and sign in. The link expires ${expiry}.`;

  const body = [
    paragraph(greeting),
    paragraph(
      invitedBy
        ? `${invitedBy} invited you to Axle Manager, Ronsco Inc.'s record system for the QAF 7.1-A31 axle inspection sheet.`
        : `You have been invited to Axle Manager, Ronsco Inc.'s record system for the QAF 7.1-A31 axle inspection sheet.`,
    ),
    paragraph(`Your access is: ${roles}.`),
    button('Set your password', input.acceptUrl),
    fallbackLink(input.acceptUrl),
    details([
      { label: 'Email', value: input.email },
      { label: 'Expires', value: expiry },
      { label: 'Works once', value: 'The link stops working as soon as you use it.' },
    ]),
  ].join('\n');

  const html = emailLayout({
    preheader,
    heading: 'You are invited to Axle Manager',
    body,
    footer: `This invitation was created for ${input.email} by a Ronsco administrator. If it is not for you, ignore it — the link expires ${expiry} and nothing is created.`,
  });

  const text = [
    greeting,
    '',
    invitedBy
      ? `${invitedBy} invited you to Axle Manager, Ronsco Inc.'s record system for the QAF 7.1-A31 axle inspection sheet.`
      : `You have been invited to Axle Manager, Ronsco Inc.'s record system for the QAF 7.1-A31 axle inspection sheet.`,
    '',
    `Your access is: ${roles}.`,
    '',
    'Set your password:',
    input.acceptUrl,
    '',
    `This link is for ${input.email}, works once, and expires ${expiry}.`,
    'If it is not for you, ignore this email and nothing is created.',
  ].join('\n');

  return { subject, html, text };
}
