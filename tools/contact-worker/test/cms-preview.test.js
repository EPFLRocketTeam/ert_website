import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';

function textContent(node) {
    if (node == null || typeof node === 'boolean') return '';
    if (Array.isArray(node)) return node.map(textContent).join('');
    if (typeof node !== 'object') return String(node);
    return textContent(node.children);
}

test('contact email preview renders edited subjects, template and acknowledgement', async () => {
    const source = await readFile(new URL('../../../hugo/static/admin/preview.js', import.meta.url), 'utf8');
    const templates = {};
    const CMS = {
        registerPreviewStyle() {},
        registerPreviewTemplate(name, template) { templates[name] = template; },
    };
    const h = (tag, props, ...children) => ({ tag, props, children });
    vm.runInNewContext(source, { window: { CMS, h, createClass: (spec) => spec } });

    const data = {
        worker_enabled: true,
        recipient: 'team@example.com',
        team_subject: 'New enquiry',
        team_body: 'From {name} ({email}):\n{message}',
        acknowledgement_subject: 'We got it',
        acknowledgement_body: 'Thank you for writing.',
    };
    const render = () => textContent(templates.contact_email.render.call({
        props: { entry: { get: () => ({ toJS: () => data }) } },
    }));
    let preview = render();
    assert.match(preview, /New enquiry/);
    assert.match(preview, /From Alex Morgan \(alex@example.com\):/);
    assert.match(preview, /We got it/);
    assert.match(preview, /Thank you for writing/);

    data.team_body = 'Only {name}';
    preview = render();
    assert.match(preview, /Team message must include: \{email\}, \{message\}/);
});
