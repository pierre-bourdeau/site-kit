---
name: contact-form
description: Contact form for a Lumos for Astro client site, using a Cloudflare Worker, Turnstile anti-spam and Brevo email, all on free plans. Use when a page needs a form or Pierre asks for one.
---

# Contact form

1. Markup: the site's Form components (Form, Input, Textarea, Choice), visible labels, required fields marked in text, error messages tied to their field (`aria-describedby`), a success message announced to screen readers. The form must work without JS (plain POST), and JS only enhances it.
2. Anti-spam: Cloudflare Turnstile, in standard mode (no cookie, so no consent needed), plus a honeypot field. Turnstile's script comes from challenges.cloudflare.com: add only that origin to the CSP for the form page, and mention Turnstile in the privacy policy.
3. Endpoint: a Worker route `/api/contact` that validates every field server-side (types, lengths, email format), verifies the Turnstile token, then sends through the Brevo transactional API to the client's address.
4. Secrets: `BREVO_API_KEY` and `TURNSTILE_SECRET_KEY` are Cloudflare secrets (`wrangler secret put`), never in the repo. List them without values in `.env.example`.
5. Privacy: collect only the fields Pierre's design shows. Name the retention period and Brevo (EU hosting) in the privacy policy.
6. Test: an end-to-end test with Turnstile's test keys and Brevo mocked, plus one real send on the preview, confirmed by Pierre.

Done when the e2e test passes, the form works without JS, axe is clean on the page, no secret is in git (gitleaks), and Pierre got the real test email.
