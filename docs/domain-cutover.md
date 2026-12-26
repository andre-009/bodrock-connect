# bodrockwebdesign.com cutover and rollback

## Read-only observations

The apex redirected to `https://www.bodrockwebdesign.com/`, where the existing WordPress Coming Soon page answered with HTTP 503. Preserve that WordPress installation and its content. The apex A record was `203.161.33.181`, there was no apex AAAA answer, and `www` was a CNAME to the apex. The web records had a 14,400-second TTL. These are observations from a recursive DNS lookup and must be checked against the authoritative zone immediately before any change.

The apex MX is priority 0 targeting `bodrockwebdesign.com.` itself. The SPF policy uses both `+a` and `+mx`. Repointing the apex A record would therefore redirect incoming mail and change the effective SPF authorization even if the MX and SPF records were left in place. **Do not repoint the apex while that dependency remains.**

## Before any cutover

1. Keep Vercel on its assigned HTTPS hostname while checking anonymous profile, administrator access, lead persistence and vCard functionality. Confirm the new deployment is ready to accept requests with the chosen production domain.
2. In the current hosting control panel, export the authoritative DNS zone and record A, AAAA, CNAME and applicable proxy settings. Include full MX, SPF, DKIM and DMARC baselines. DKIM selectors must be collected from the mail provider or zone export. An ordinary public lookup cannot inventory every selector.
3. Make a restorable WordPress backup of the database, uploaded media, plugins, themes and configuration. Retain access to the existing origin and establish a recovery URL or host override. Keep all backups and environment files out of GitHub.
4. Have the web and mail host confirm the safe path. To preserve the existing mail DNS exactly, keep the apex address and use a host-side HTTPS reverse proxy for the website if the hosting service supports it. Otherwise seek explicit approval for a mail-safe migration that gives the mail exchange its own verified host before any apex record change. Establish a working inbound/outbound mail baseline and verify SPF, DKIM and DMARC with the mail host. Do not change nameservers or mail records as an incidental part of the Vercel setup.
5. Record who can restore DNS or the origin config, the exact rollback values and the approval for the selected cutover. Complete the verified staging checks and then switch only the approved web configuration.

## Rollback

If web, TLS or mail checks fail, restore the previous origin web configuration for a proxy-based migration. For an approved DNS migration, restore the exact prior web records from the authoritative export. At the observed baseline that meant apex A `203.161.33.181`, no apex AAAA and `www` CNAME `bodrockwebdesign.com.`. Leave mail records intact and involve the mail host before rolling back any separately approved mail changes. Allow for resolver caches, then verify both apex and `www` on HTTPS and recheck inbound and outbound mail. Restore the WordPress backup to the retained origin only if needed. Keep the last healthy Vercel deployment available while investigating.
