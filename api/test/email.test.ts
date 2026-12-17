import test from 'node:test';
import assert from 'node:assert/strict';

// The suite never mails anybody: no provider key is read for these tests.
process.env.EMAIL_PROVIDER = 'log';

const { renderInvitationEmail } = await import('../src/email/templates/invitation.ts');
const { emailService } = await import('../src/email/index.ts');
const { createResendProvider } = await import('../src/email/providers/resend.ts');

test('the invitation email carries one link and escapes what people typed', () => {
  const rendered = renderInvitationEmail({
    name: 'Jordan <Reyes>',
    email: 'jordan@ronsco.local',
    invitedBy: 'Dana "D" Whitfield',
    roleLabels: ['Operator', 'Quality'],
    acceptUrl: 'https://qa.ronsco.example/invite/tok_en-1',
    expiresAt: '2026-12-14T12:00:00.000Z',
  });

  assert.equal(rendered.subject, 'Your Axle Manager invitation');
  assert.ok(rendered.html.startsWith('<!doctype html>'));
  assert.ok(rendered.html.includes('https://qa.ronsco.example/invite/tok_en-1'));
  assert.ok(rendered.html.includes('Jordan &lt;Reyes&gt;'));
  assert.ok(!rendered.html.includes('Jordan <Reyes>'));
  assert.ok(rendered.html.includes('Dana &quot;D&quot; Whitfield'));
  assert.ok(rendered.html.includes('Operator, Quality'));
  assert.ok(rendered.html.includes('14 December 2026'));
  assert.ok(rendered.html.includes('jordan@ronsco.local'));

  // The plain-text copy has the same link and keeps the name readable.
  assert.ok(rendered.text.includes('https://qa.ronsco.example/invite/tok_en-1'));
  assert.ok(rendered.text.includes('Hello Jordan <Reyes>,'));
});

test('an invitation with no name still reads as a greeting', () => {
  const rendered = renderInvitationEmail({
    name: '',
    email: 'shop@ronsco.local',
    invitedBy: null,
    roleLabels: [],
    acceptUrl: 'http://127.0.0.1:5173/invite/abc',
    expiresAt: new Date('2026-12-20T00:00:00Z'),
  });
  assert.ok(rendered.text.startsWith('Hello,'));
  assert.ok(rendered.html.includes('You have been invited'));
  assert.ok(rendered.html.includes('20 December 2026'));
});

test('with no provider key the service reports skipped rather than sent', async () => {
  const service = emailService();
  assert.equal(service.provider, 'log');
  assert.equal(service.configured, false);
  const delivery = await service.send({
    to: 'a@b.example',
    subject: 'x',
    html: '<p>x</p>',
    text: 'x',
  });
  assert.equal(delivery.status, 'skipped');
  assert.ok(delivery.error);
});

test('the Resend provider posts the message and returns the provider id', async () => {
  const calls: { url: string; init: RequestInit }[] = [];
  const original = globalThis.fetch;
  globalThis.fetch = (async (url: string | URL | Request, init?: RequestInit) => {
    calls.push({ url: String(url), init: init ?? {} });
    return new Response(JSON.stringify({ id: 'em_123' }), {
      status: 200,
      headers: { 'content-type': 'application/json' },
    });
  }) as typeof fetch;

  try {
    const delivery = await createResendProvider('re_test').send(
      {
        to: 'jordan@ronsco.local',
        subject: 'Your Axle Manager invitation',
        html: '<p>hi</p>',
        text: 'hi',
        replyTo: 'qa@ronsco.local',
      },
      'Ronsco QA <qa@ronsco.local>',
    );

    assert.equal(delivery.status, 'sent');
    assert.equal(delivery.provider, 'resend');
    assert.equal(delivery.id, 'em_123');
    assert.equal(calls.length, 1);
    assert.match(calls[0]!.url, /api\.resend\.com\/emails$/);
    const headers = calls[0]!.init.headers as Record<string, string>;
    assert.equal(headers.authorization, 'Bearer re_test');

    const body = JSON.parse(String(calls[0]!.init.body)) as Record<string, unknown>;
    assert.deepEqual(body.to, ['jordan@ronsco.local']);
    assert.equal(body.from, 'Ronsco QA <qa@ronsco.local>');
    assert.equal(body.reply_to, 'qa@ronsco.local');
    assert.equal(body.subject, 'Your Axle Manager invitation');
    assert.equal(body.html, '<p>hi</p>');
    assert.equal(body.text, 'hi');
  } finally {
    globalThis.fetch = original;
  }
});

test('a provider refusal comes back as failed, not as an exception', async () => {
  const original = globalThis.fetch;
  globalThis.fetch = (async () =>
    new Response(JSON.stringify({ message: 'domain is not verified' }), {
      status: 403,
      headers: { 'content-type': 'application/json' },
    })) as typeof fetch;

  try {
    const delivery = await createResendProvider('re_test').send(
      { to: 'a@b.example', subject: 'x', html: '<p>x</p>', text: 'x' },
      'qa@ronsco.local',
    );
    assert.equal(delivery.status, 'failed');
    assert.equal(delivery.error, 'domain is not verified');
  } finally {
    globalThis.fetch = original;
  }
});
