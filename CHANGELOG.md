# Changelog

## 2.0.2 (Public Beta) — AMO preparation

- Replaced dynamic UI text assignments through `innerHTML` with `textContent` or form-control `value` where appropriate.
- Added automated build and Mozilla web-ext lint validation in GitHub Actions.
- Normalized archive timestamps to make XPI builds reproducible.
- Clarified that Linkchecker request URLs are inspected transiently for hostnames but not retained or transmitted.

- Prepared the Firefox manifest for Mozilla AMO unlisted/self-distribution.
- Preserved the existing Gecko add-on ID.
- Added Firefox built-in data-collection disclosure for `websiteContent`.
- Set Firefox 140.0 as the minimum version to use the built-in consent experience.
- Added a stable self-hosted update-manifest URL.
- Replaced broad `<all_urls>` network observation with host patterns derived from the complete Linkchecker host database (active and obsolete).
- Removed unused `storage` and `tabs` API permissions.
- Restricted content-script matches to the HTTPS Warforum origins.
- No intended changes to moderator-facing behavior or UI.

## 2.0.1 (Public Beta)

- Fixed topic subject handling in MODCP split: preserve `/` instead of leaving `%2F` in the created topic title.
- Trimmed unwanted leading/trailing whitespace in split subject handling.
