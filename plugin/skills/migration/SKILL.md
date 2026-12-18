---
name: migration
description: URL migration for a site redesign, inventory every old URL and give each one a page or a tested 301 redirect. Use at the start of a redesign (refonte), when Pierre gives the old site's address, and before launch.
---

# Migration

No old URL may be lost.

1. Inventory early, as soon as Pierre gives the old domain: `npx site-tooling migrate inventory <old-url>`. It combines the old sitemap, a full crawl and the Wayback Machine's archived URLs into `migration/old-urls.csv`. Remind Pierre to add the domain to Search Console himself (DNS validation) as early as possible, then add its export to the inventory.
2. For each old URL, fill the target in `migration/old-urls.csv`: the new path, or `410` if the content is gone for good. Propose targets, but ask Pierre for every page whose content has no obvious match.
3. Generate the redirects into `public/_redirects` (301s), within Cloudflare's 2,000 static rule limit; use wildcards for whole sections.
4. Verify against the built site or the preview: `npx site-tooling migrate verify`. Every old URL must answer 200 on its new page or 301 to a page that answers 200, with no chains.
5. After launch, watch the 404 report (skill `monitoring`) for what slipped through.

Done when `migrate verify` reports zero orphan URLs and zero redirect chains, and Pierre approved the targets you were unsure of.
