---
name: handover
description: Hand a finished client site over to the client (passation), covering account ownership, repo transfer and a plain-language README for the client. Use at the end of a project or when a client leaves maintenance.
---

# Handover (passation)

1. **Accounts**: confirm with Pierre that the domain, Cloudflare and Brevo belong to the client, and that the client has their logins and 2FA. List every account in `docs/passation.md`, without any password.
2. **Repo**: transfer the GitHub repo to the client's account, or archive it on Pierre's account if the client doesn't want GitHub. Pierre does the transfer himself: you prepare it.
3. **README for the client** (`docs/client.md`, in French, no jargon): what the site runs on, how to ask for a change, what costs money and what is free, and who to call if the site is down.
4. **README for a developer** taking over: install, `npm run dev`, `npm run tokens`, `npm run check`, deploy, secrets to set, and the `site-kit` plugin to install (`claude plugin marketplace add pierre-bourdeau/site-kit`, then `claude plugin install site-kit@pierre-bourdeau`).
5. **Secrets**: confirm the Cloudflare secrets are set on the client's account and that nothing secret is in the repo (gitleaks).
6. Remove Pierre's personal monitors or alerts if maintenance ends, or keep them if it continues.

Done when `docs/passation.md` and `docs/client.md` exist, gitleaks is clean, and Pierre has the list of actions only he can take (transfer, account invitations).
