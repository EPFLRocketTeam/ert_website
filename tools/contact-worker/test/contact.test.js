import { afterEach, test, mock } from 'node:test';
import assert from 'node:assert/strict';
import { SESv2Client } from '@aws-sdk/client-sesv2';
import worker from '../src/index.js';

const origin = 'https://epflrocketteam.ch';
const settings = {
    recipient: 'info@epflrocketteam.ch',
    team_subject: 'Contact message',
    team_body: 'Name: {name}\nEmail: {email}\n\n{message}',
    acknowledgement_subject: 'Thank you',
    acknowledgement_body: 'We received your message.',
};
const submission = {
    name: 'Test Visitor',
    email: 'visitor@example.com',
    message: 'Hello',
    cf_turnstile_response: 'valid-token',
    recipient: 'attacker@example.com',
};
const env = {
    CONTACT_RATE_LIMITER: { limit: async () => ({ success: true }) },
    TURNSTILE_SECRET_KEY: 'test-secret',
    SES_FROM_EMAIL: 'sender@epflrocketteam.ch',
    AWS_REGION: 'eu-west-1',
    AWS_ACCESS_KEY_ID: 'test-key',
    AWS_SECRET_ACCESS_KEY: 'test-secret',
};

function request(body = submission, requestOrigin = origin) {
    return new Request('https://ert-contact.solitary-paper-e9a9.workers.dev/contact', {
        method: 'POST',
        headers: {
            Origin: requestOrigin,
            'Content-Type': 'application/json',
            'CF-Connecting-IP': '192.0.2.1',
        },
        body: JSON.stringify(body),
    });
}

function mockServices(hostname = 'epflrocketteam.ch', contactSettings = settings) {
    mock.method(globalThis, 'fetch', async (url) => {
        if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
            return Response.json({ success: true, hostname });
        }
        assert.equal(url, `${origin}/contact-settings.json`);
        return Response.json(contactSettings);
    });
}

afterEach(() => mock.restoreAll());

test('sends the team email and visitor acknowledgement using published settings', async () => {
    mockServices();
    const sent = mock.method(SESv2Client.prototype, 'send', async () => ({}));
    const result = await worker.fetch(request(), env);
    assert.deepEqual(await result.json(), { success: true, acknowledgementSent: true });
    assert.equal(sent.mock.callCount(), 2);
    const [team, acknowledgement] = sent.mock.calls.map((call) => call.arguments[0].input);
    assert.deepEqual(team.Destination.ToAddresses, [settings.recipient]);
    assert.deepEqual(team.ReplyToAddresses, [submission.email]);
    assert.match(team.Content.Simple.Body.Text.Data, /Test Visitor\nEmail: visitor@example.com\n\nHello/);
    assert.deepEqual(acknowledgement.Destination.ToAddresses, [submission.email]);
    assert.deepEqual(acknowledgement.ReplyToAddresses, [settings.recipient]);
    assert.equal(acknowledgement.Content.Simple.Body.Text.Data, settings.acknowledgement_body);
});

test('renders custom team templates without interpreting placeholders in visitor input', async () => {
    mockServices('epflrocketteam.ch', {
        ...settings,
        team_body: 'Message:\n{message}\n\nFrom {name} <{email}>\nAgain: {name}',
    });
    const sent = mock.method(SESv2Client.prototype, 'send', async () => ({}));
    const result = await worker.fetch(request({ ...submission, message: 'Please keep {email} as written.' }), env);
    assert.equal(result.status, 200);
    const body = sent.mock.calls[0].arguments[0].input.Content.Simple.Body.Text.Data;
    assert.equal(body, 'Message:\nPlease keep {email} as written.\n\nFrom Test Visitor <visitor@example.com>\nAgain: Test Visitor');
});

test('keeps the previous team email format while older settings are deployed', async () => {
    const { team_body, ...oldSettings } = settings;
    mockServices('epflrocketteam.ch', oldSettings);
    const warn = mock.method(console, 'warn', () => {});
    const sent = mock.method(SESv2Client.prototype, 'send', async () => ({}));
    const result = await worker.fetch(request(), env);
    assert.equal(result.status, 200);
    assert.equal(sent.mock.calls[0].arguments[0].input.Content.Simple.Body.Text.Data,
        'Name: Test Visitor\nEmail: visitor@example.com\n\nHello');
    assert.equal(warn.mock.callCount(), 1);
});

test('rejects team templates that omit visitor details', async () => {
    mockServices('epflrocketteam.ch', { ...settings, team_body: 'From {name} <{email}>' });
    const sent = mock.method(SESv2Client.prototype, 'send', async () => ({}));
    mock.method(console, 'error', () => {});
    assert.equal((await worker.fetch(request(), env)).status, 502);
    assert.equal(sent.mock.callCount(), 0);
});

test('rejects templates that expand to an excessively large team email', async () => {
    mockServices('epflrocketteam.ch', {
        ...settings,
        team_body: '{name} {email} ' + '{message}'.repeat(11),
    });
    const sent = mock.method(SESv2Client.prototype, 'send', async () => ({}));
    mock.method(console, 'error', () => {});
    assert.equal((await worker.fetch(request({ ...submission, message: 'x'.repeat(10000) }), env)).status, 502);
    assert.equal(sent.mock.callCount(), 0);
});

test('reports partial success when the acknowledgement fails', async () => {
    mockServices();
    let attempts = 0;
    const sent = mock.method(SESv2Client.prototype, 'send', async () => {
        if (++attempts === 2) throw new Error('SES rejected acknowledgement');
    });
    const result = await worker.fetch(request(), env);
    assert.equal(result.status, 200);
    assert.deepEqual(await result.json(), { success: true, acknowledgementSent: false });
    assert.equal(sent.mock.callCount(), 2);
});

test('does not send an acknowledgement when the team email fails', async () => {
    mockServices();
    const sent = mock.method(SESv2Client.prototype, 'send', async () => {
        throw new Error('SES unavailable');
    });
    const result = await worker.fetch(request(), env);
    assert.equal(result.status, 502);
    assert.equal(sent.mock.callCount(), 1);
});

test('rejects invalid input and foreign origins before calling external services', async () => {
    const external = mock.method(globalThis, 'fetch', async () => {
        throw new Error('Unexpected request');
    });
    assert.equal((await worker.fetch(request({ ...submission, email: 'not-an-email' }), env)).status, 400);
    assert.equal((await worker.fetch(request(submission, 'https://example.com'), env)).status, 403);
    assert.equal(external.mock.callCount(), 0);
});

test('rejects a Turnstile token for a different hostname', async () => {
    mockServices('example.com');
    const sent = mock.method(SESv2Client.prototype, 'send', async () => ({}));
    const log = mock.method(console, 'error', () => {});
    assert.equal((await worker.fetch(request(), env)).status, 403);
    assert.equal(sent.mock.callCount(), 0);
    assert.deepEqual(log.mock.calls[0].arguments, ['Contact Turnstile rejected: unexpected hostname']);
});

test('logs a Turnstile failure code without logging the token', async () => {
    mock.method(globalThis, 'fetch', async () => Response.json({
        success: false,
        'error-codes': ['invalid-input-secret', submission.cf_turnstile_response],
    }));
    const log = mock.method(console, 'error', () => {});
    assert.equal((await worker.fetch(request(), env)).status, 403);
    assert.deepEqual(log.mock.calls[0].arguments, ['Contact Turnstile rejected:', 'invalid-input-secret']);
});

test('logs settings fetch errors without sending email', async () => {
    mock.method(globalThis, 'fetch', async (url) => {
        if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
            return Response.json({ success: true, hostname: 'epflrocketteam.ch' });
        }
        throw new TypeError('fetch failed');
    });
    const sent = mock.method(SESv2Client.prototype, 'send', async () => ({}));
    const log = mock.method(console, 'error', () => {});
    assert.equal((await worker.fetch(request(), env)).status, 502);
    assert.deepEqual(log.mock.calls[0].arguments, ['Contact settings fetch failed:', 'fetch failed']);
    assert.equal(sent.mock.callCount(), 0);
});

test('rejects redirects when fetching contact settings', async () => {
    mock.method(globalThis, 'fetch', async (url, options) => {
        if (url === 'https://challenges.cloudflare.com/turnstile/v0/siteverify') {
            return Response.json({ success: true, hostname: 'epflrocketteam.ch' });
        }
        assert.equal(options.redirect, 'manual');
        return new Response(null, { status: 302, headers: { Location: 'https://example.com/' } });
    });
    const sent = mock.method(SESv2Client.prototype, 'send', async () => ({}));
    const log = mock.method(console, 'error', () => {});
    assert.equal((await worker.fetch(request(), env)).status, 502);
    assert.equal(sent.mock.callCount(), 0);
    assert.deepEqual(log.mock.calls[0].arguments, ['Contact submission failed during', 'contact settings', 'Error']);
});

test('rate limits before sending mail', async () => {
    const limited = { ...env, CONTACT_RATE_LIMITER: { limit: async () => ({ success: false }) } };
    const result = await worker.fetch(request(), limited);
    assert.equal(result.status, 429);
});
