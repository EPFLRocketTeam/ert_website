import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

test('uses the configured endpoint, reports a failed acknowledgement and resets Turnstile', async () => {
    const source = await readFile(new URL('../../../hugo/content/contact/page.js', import.meta.url), 'utf8');
    let submit;
    let resets = 0;
    let requestedUrl;
    const form = {
        dataset: { endpoint: 'https://ert-contact.solitary-paper-e9a9.workers.dev/contact' },
        addEventListener: (_, listener) => { submit = listener; },
        reset: () => {},
    };
    const button = { disabled: true, classList: { toggle: () => {}, contains: () => false } };
    const status = {};
    const elements = { contactForm: form, submitButton: button, formStatus: status };
    const context = {
        document: {
            getElementById: (id) => elements[id],
            addEventListener: (_, listener) => listener(),
        },
        FormData: class { forEach() {} },
        turnstile: { reset: () => { resets++; } },
        fetch: async (url) => {
            requestedUrl = url;
            return { ok: true, json: async () => ({ success: true, acknowledgementSent: false }) };
        },
    };
    vm.runInNewContext(source, context);
    context.onSubmitForm('token');
    assert.equal(button.disabled, false);
    await submit.call(form, { preventDefault() {} });
    assert.equal(requestedUrl, form.dataset.endpoint);
    assert.match(status.textContent, /message was sent.*could not send a confirmation/i);
    assert.equal(button.disabled, true);
    assert.equal(form.dataset.turnstileToken, undefined);
    assert.equal(resets, 1);
});
