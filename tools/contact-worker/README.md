# Contact form Worker

This Worker verifies Cloudflare Turnstile and sends a team notification and a visitor acknowledgement through Amazon SES. It is separate from the existing newsletter and contact service.

## Setup

1. In Amazon SES, verify the sender address or domain and enable production access in the SES region. In the SES sandbox, both the team recipient and every visitor email must be verified, so acknowledgements to ordinary visitors will fail. Configure SPF, DKIM and DMARC for deliverability.
2. Create an AWS IAM identity with only `ses:SendEmail` permission for the verified sending identity. Use dedicated credentials and rotate them. Do not put credentials in the repository or CMS.
3. Create a Cloudflare Worker connected to this repository with root directory `/tools/contact-worker`, build command `npm ci`, and deploy command `npx wrangler deploy`. The Worker uses `https://ert-contact.solitary-paper-e9a9.workers.dev/contact`, without changing the website's DNS. Enable the account's workers.dev subdomain if Cloudflare prompts you. The rate-limit namespace `20101` must not be shared with another unrelated Worker in the same account; change it if already in use.
4. Under Worker Settings → Variables and Secrets configure:
   - `AWS_REGION`: the SES region, for example `eu-west-1`.
   - `SES_FROM_EMAIL`: the SES-verified sender address.
   - `AWS_ACCESS_KEY_ID`: dedicated IAM access key ID.
   - `AWS_SECRET_ACCESS_KEY`: corresponding secret access key, stored as a secret.
   - `TURNSTILE_SECRET_KEY`: the secret for the contact-specific Turnstile widget whose public sitekey is configured as `contactTurnstileSitekey` in `hugo/hugo.toml`, stored as a secret. The widget must allow `epflrocketteam.ch`. The legacy contact service uses the original sitekey instead.
   - `AWS_SESSION_TOKEN`: only if using temporary AWS credentials; store as a secret and arrange rotation before expiry.
5. Deploy the website so `/contact-settings.json` exists. In Sveltia CMS, edit Site Data → Contact Form Email, then publish and deploy. Settings are public and must never contain secrets. SES sender and credentials are Worker settings, not CMS fields.
6. Enable **Use New Contact Worker** in the CMS only after the Worker is deployed, then publish and deploy the site. Submit a real test message and verify receipt of both emails, that the team can reply to the visitor, and that the visitor can reply to the team. If the test fails, turn the switch off and redeploy to restore the previous contact endpoint.

For local configuration, fill in `tools/contact-worker/.env` (ignored by Git). Wrangler reads it for local development; it is not automatically uploaded by Git-based builds. To upload its values as Worker secrets instead of entering them in the dashboard, authenticate Wrangler and run `npx wrangler secret bulk .env` from `tools/contact-worker`. Fill in every uncommented value first; this updates matching bindings on the deployed Worker. Do not share or commit the file.

In Site Data → Contact Form Email, the team message template must contain `{name}`, `{email}`, and `{message}`. The Worker replaces them with the visitor's details; both emails are sent as plain text. Deploy the Worker before publishing a custom team template. Until the updated site settings are deployed, the Worker uses the previous team email format.

The Worker accepts requests only from `https://epflrocketteam.ch` and verifies the Turnstile hostname. Change the constant in `src/index.js`, the widget configuration, and the published settings URL together if the canonical domain changes. There is no local or staging origin configured by default.

If the Worker moves to a different URL, update the contact form shortcode and the Netlify Content Security Policy as well.

Cloudflare's rate limits are approximate and local to each Cloudflare location, not a strict global quota. Configure additional Cloudflare WAF/bot and rate-limit rules and SES sending limits or alarms as appropriate, particularly because acknowledgement emails go to visitor-supplied addresses. Emails are not queued or retried by this Worker: if the team email succeeds but the acknowledgement fails, the visitor is told the submission was received without confirmation, and a failure is logged. Review Cloudflare logs and SES delivery/bounce notifications when operating the service.
