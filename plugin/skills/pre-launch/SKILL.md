---
name: pre-launch
description: Pre-launch checklist for a Lumos for Astro client site going live on Cloudflare (DNS, Search Console, monitoring, legal, accessibility, iPhone, video). Use when Pierre says the site is ready, asks for a mise en ligne, or before switching the domain.
---

# Pre-launch

Run every automated check first: `npm run check` and the full CI on `main` must be green. Then go through this list with Pierre. Tick only what you verified yourself, and mark the rest as "à faire par Pierre".

1. **Accounts in the client's name**: domain, Cloudflare and Brevo. Pierre is invited as a member.
2. **DNS moved to Cloudflare**: before switching nameservers, recreate every existing record identically, especially email (MX, SPF, DKIM, DMARC) and any subdomain. Compare the old and new zones record by record.
3. **Domain**: Worker custom domain, HTTPS, `www` redirected to the apex (or the reverse, as Pierre chose), HSTS sent.
4. **Headers and CSP** verified on the live domain (`npx site-tooling check-external` and the headers test against the production URL).
5. **Legal**: `npx site-tooling check-legal` passes (mentions légales, privacy policy, accessibility statement all filled from the config file).
6. **RGAA manual checklist** completed by Pierre.
7. **iPhone**: Pierre checks the site on his own iPhone (Safari): navigation, forms, video, landscape.
8. **Video**: files on R2 under the client's `media.` subdomain. More than a few videos means the Workers paid plan (5 $/month).
9. **Migration**: `npx site-tooling migrate verify` against production right after the switch.
10. **Search Console**: domain property validated by DNS, sitemap submitted.
11. **Monitoring**: UptimeRobot monitor created on Pierre's account (skill `monitoring`).

Done when every item is either verified by you or explicitly listed for Pierre, and you have given him that list.
