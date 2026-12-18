---
name: monitoring
description: Post-launch monitoring and maintenance of a client site (uptime, monthly report, dependency updates, Lumos upgrades). Use after launch, for the monthly maintenance pass, or when Pierre asks how a site is doing.
---

# Monitoring and maintenance

1. **Uptime**: one UptimeRobot monitor (free plan, Pierre's account) per site, HTTPS, 5-minute interval, alerts to Pierre. A public status page is optional.
2. **Monthly report**, generated automatically:
   - Lighthouse scores and the performance budgets;
   - broken links;
   - 404s seen by the Worker;
   - certificate and domain expiry dates.

   Summarise it for Pierre in French in five lines, problems first.
3. **Dependencies**: Dependabot opens a monthly PR. Merge only when the full CI is green, and tell Pierre what changed.
4. **Lumos upgrades**: every quarter, run the `lumos-upgrade-version` skill, then `npm run tokens`, `npm run check` and the fidelity check.
5. Never change design values during maintenance: a visual change needs Pierre.

Done when the monitor exists and alerts reach Pierre, and the monthly pass ends with the report summary and every update either merged with green CI or explained.
