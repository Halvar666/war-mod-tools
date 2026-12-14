# Privacy and data handling

WMT is a moderator-assistance extension for Warforum.

## Data accessed

While running on Warforum, WMT reads page content needed for the moderator's requested operation, including post text, links, post identifiers, topic identifiers, and relevant MODCP form fields.

## Data transmitted

When a moderator uses WMT to clean, edit, delete, move, or split posts/topics, WMT sends the corresponding requests back to the same Warforum origin (`https://warforum.xyz` or `https://www.warforum.xyz`) using the browser's existing authenticated session.

WMT does not send post content, account details, or browsing history to the WMT developer, an analytics provider, or another external collection service.

## Linkchecker activity monitoring

The background script observes request lifecycle events for the share-host list derived from W.A.R. Links Checker Premium, including active and obsolete hosts. It uses only the tab identifier, an active-request counter, and the time of the last matching event to estimate when Linkchecker activity has become idle.

It reads each matching request URL transiently only to extract its hostname for whitelist matching; it does not retain or transmit the full URL. It does not read or store request bodies, response bodies, passwords, or cookies. The activity counters are held in memory and are discarded when the tab is closed or the browser session ends.

## Firefox data-collection declaration

The manifest declares `websiteContent` as required because WMT reads website content and sends moderator-requested changes back to the Warforum server. WMT does not declare `websiteActivity` because it does not collect or transmit user interaction telemetry, click histories, or keyboard activity for analytics.

## Local settings

WMT stores its moderator templates and preferences in the browser's `localStorage` for the Warforum origin. These settings remain on the user's device and are not sent to the WMT developer. Because this is origin-scoped website storage rather than the extension's isolated storage, scripts running on the same Warforum origin can technically access it.

No technical/interaction analytics are collected.
