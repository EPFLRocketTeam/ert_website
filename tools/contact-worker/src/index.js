import { SESv2Client, SendEmailCommand } from '@aws-sdk/client-sesv2';

const SITE_ORIGIN = 'https://epflrocketteam.ch';
const SETTINGS_URL = `${SITE_ORIGIN}/contact-settings.json`;
const EMAIL_PATTERN = /^[^\s@<>(),;:"\\[\]]+@[^\s@<>(),;:"\\[\]]+\.[^\s@<>(),;:"\\[\]]+$/;
const MAX_REQUEST_BYTES = 100000;
const DEFAULT_TEAM_BODY = 'Name: {name}\nEmail: {email}\n\n{message}';
const TEAM_PLACEHOLDERS = ['{name}', '{email}', '{message}'];
const TURNSTILE_ERRORS = new Set([
    'missing-input-secret', 'invalid-input-secret', 'missing-input-response',
    'invalid-input-response', 'bad-request', 'timeout-or-duplicate', 'internal-error',
]);

function response(data, status = 200) {
    return Response.json(data, {
        status,
        headers: {
            'Access-Control-Allow-Origin': SITE_ORIGIN,
            'Access-Control-Allow-Methods': 'POST, OPTIONS',
            'Access-Control-Allow-Headers': 'Content-Type',
            'Cache-Control': 'no-store',
            'Vary': 'Origin',
        },
    });
}

function validText(value, maxLength, singleLine = false) {
    return typeof value === 'string' && value.trim().length > 0 &&
        value.length <= maxLength && (!singleLine || !/[\r\n]/.test(value));
}

function validEmail(value) {
    return validText(value, 254, true) && EMAIL_PATTERN.test(value);
}

async function readBody(request) {
    if (!request.body) throw new Error('Empty request');
    const reader = request.body.getReader();
    const chunks = [];
    let size = 0;
    while (true) {
        const { done, value } = await reader.read();
        if (done) break;
        size += value.byteLength;
        if (size > MAX_REQUEST_BYTES) {
            await reader.cancel();
            throw new Error('Request too large');
        }
        chunks.push(value);
    }
    const body = new Uint8Array(size);
    let offset = 0;
    for (const chunk of chunks) {
        body.set(chunk, offset);
        offset += chunk.byteLength;
    }
    return JSON.parse(new TextDecoder().decode(body));
}

function emailCommand(from, to, subject, body, replyTo) {
    return new SendEmailCommand({
        FromEmailAddress: from,
        Destination: { ToAddresses: [to] },
        ...(replyTo && { ReplyToAddresses: [replyTo] }),
        Content: {
            Simple: {
                Subject: { Data: subject, Charset: 'UTF-8' },
                Body: { Text: { Data: body, Charset: 'UTF-8' } },
            },
        },
    });
}

export default {
    async fetch(request, env) {
        if (request.headers.get('Origin') !== SITE_ORIGIN) {
            console.error('Contact request rejected: unexpected origin');
            return response({ success: false }, 403);
        }
        if (new URL(request.url).pathname !== '/contact') {
            return response({ success: false }, 404);
        }
        if (request.method === 'OPTIONS') return response({ success: true });
        if (request.method !== 'POST') return response({ success: false }, 405);
        if (!request.headers.get('Content-Type')?.toLowerCase().startsWith('application/json')) {
            return response({ success: false }, 415);
        }

        const ip = request.headers.get('CF-Connecting-IP');
        if (!ip) return response({ success: false }, 400);

        let stage = 'configuration';
        try {
            if (!validText(env.TURNSTILE_SECRET_KEY, 2048, true)) {
                throw new Error('Missing Turnstile secret');
            }
            stage = 'rate limiting';
            if (!(await env.CONTACT_RATE_LIMITER.limit({ key: `ip:${ip}` })).success) {
                return response({ success: false }, 429);
            }

            let submission;
            try {
                submission = await readBody(request);
            } catch {
                return response({ success: false }, 400);
            }
            if (!submission || !validText(submission.name, 120, true) ||
                !validEmail(submission.email) || !validText(submission.message, 10000) ||
                !validText(submission.cf_turnstile_response, 2048, true)) {
                return response({ success: false }, 400);
            }
            if (!(await env.CONTACT_RATE_LIMITER.limit({ key: `email:${submission.email.toLowerCase()}` })).success) {
                return response({ success: false }, 429);
            }

            stage = 'Turnstile verification';
            const verification = await fetch('https://challenges.cloudflare.com/turnstile/v0/siteverify', {
                method: 'POST',
                body: new URLSearchParams({
                    secret: env.TURNSTILE_SECRET_KEY,
                    response: submission.cf_turnstile_response,
                    remoteip: ip,
                }),
            });
            if (!verification.ok) throw new Error('Turnstile verification unavailable');
            const challenge = await verification.json();
            if (!challenge.success) {
                const codes = Array.isArray(challenge['error-codes'])
                    ? challenge['error-codes'].filter((code) => TURNSTILE_ERRORS.has(code))
                    : [];
                console.error('Contact Turnstile rejected:', codes.join(', ') || 'unknown');
                return response({ success: false }, 403);
            }
            if (challenge.hostname !== new URL(SITE_ORIGIN).hostname) {
                console.error('Contact Turnstile rejected: unexpected hostname');
                return response({ success: false }, 403);
            }

            stage = 'contact settings';
            let settingsResponse;
            try {
                settingsResponse = await fetch(SETTINGS_URL, {
                    redirect: 'manual',
                    headers: { 'Cache-Control': 'no-cache' },
                });
            } catch (error) {
                console.error('Contact settings fetch failed:', error instanceof Error ? error.message : 'Unknown error');
                throw error;
            }
            if (!settingsResponse.ok) throw new Error('Contact settings unavailable');
            stage = 'contact settings response';
            const settings = await settingsResponse.json();
            stage = 'contact settings validation';
            const teamBodyTemplate = settings.team_body === undefined ? DEFAULT_TEAM_BODY : settings.team_body;
            if (settings.team_body === undefined) {
                console.warn('Contact settings use the legacy team email format');
            }
            if (!validEmail(settings.recipient) ||
                !validText(settings.team_subject, 200, true) ||
                !validText(teamBodyTemplate, 10000) ||
                !TEAM_PLACEHOLDERS.every((placeholder) => teamBodyTemplate.includes(placeholder)) ||
                !validText(settings.acknowledgement_subject, 200, true) ||
                !validText(settings.acknowledgement_body, 10000) ||
                !validEmail(env.SES_FROM_EMAIL) ||
                !env.AWS_REGION || !env.AWS_ACCESS_KEY_ID || !env.AWS_SECRET_ACCESS_KEY) {
                throw new Error('Invalid contact settings');
            }

            const values = {
                name: submission.name.trim(),
                email: submission.email,
                message: submission.message.trim(),
            };
            const teamBody = teamBodyTemplate.replace(/\{(name|email|message)\}/g, (_, key) => values[key]);
            if (teamBody.length > 100000) throw new Error('Team email is too long');

            const ses = new SESv2Client({
                region: env.AWS_REGION,
                credentials: {
                    accessKeyId: env.AWS_ACCESS_KEY_ID,
                    secretAccessKey: env.AWS_SECRET_ACCESS_KEY,
                    ...(env.AWS_SESSION_TOKEN && { sessionToken: env.AWS_SESSION_TOKEN }),
                },
            });
            stage = 'team email';
            await ses.send(emailCommand(
                env.SES_FROM_EMAIL,
                settings.recipient,
                settings.team_subject,
                teamBody,
                submission.email,
            ));

            try {
                await ses.send(emailCommand(
                    env.SES_FROM_EMAIL,
                    submission.email,
                    settings.acknowledgement_subject,
                    settings.acknowledgement_body,
                    settings.recipient,
                ));
            } catch (error) {
                console.error('Contact acknowledgement could not be sent', error instanceof Error ? error.name : 'UnknownError');
                return response({ success: true, acknowledgementSent: false });
            }
            return response({ success: true, acknowledgementSent: true });
        } catch (error) {
            console.error('Contact submission failed during', stage, error instanceof Error ? error.name : 'UnknownError');
            return response({ success: false }, 502);
        }
    },
};
