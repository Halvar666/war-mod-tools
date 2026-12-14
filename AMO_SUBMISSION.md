# Mozilla AMO submission notes

- Submission channel: **On your own** (unlisted / self-distribution).
- Add-on ID: `wmt-rebuild-010@warforum.xyz`
- Version: `2.0.2`
- Manifest version: `2` (Firefox MV2).
- Minimum Firefox version: `140.0`.
- Required data category: `websiteContent`.
- Self-hosted update manifest:
  `https://raw.githubusercontent.com/Halvar666/war-mod-tools/main/updates.json`
- Privacy policy URL for the AMO submission form:
  `https://github.com/Halvar666/war-mod-tools/blob/main/PRIVACY.md`

## Permission rationale

- `webRequest`: observes Linkchecker share-server request lifecycle to estimate network-idle state.
- Host match patterns: restricted to the active + obsolete share-host list extracted from W.A.R. Links Checker Premium.
- Warforum content-script matches: the two HTTPS Warforum origins only.
- `storage` and `tabs` API permissions were removed because the source does not use those APIs in a way that requires those permissions.

## License decision

No license has been assigned in this repository. Do not select an open-source license in AMO until the licensing terms of the original WMT 1.1.7 userscript and the rights to this derivative have been confirmed. If those terms cannot be confirmed, discuss the appropriate rights/attribution with the original author before public release.

## Validation status

The GitHub Actions validation workflow builds the XPI, checks that two consecutive builds have the same SHA-256, and runs Mozilla `web-ext lint` 10.10.0 against the packaged XPI using the self-distribution mode.

Latest result: **0 errors, 0 notices, 1 warning**. The remaining warning concerns Firefox for Android: the manifest's general minimum version is 140.0, while Android support for `data_collection_permissions` starts at Firefox 142. Desktop Firefox 140.0+ is unaffected. Android compatibility has not been separately tested.

## Before submitting

1. Sign in to the AMO Developer Hub and accept the updated Firefox Add-on Distribution Agreement if prompted (effective December 1, 2026).
2. Confirm that `updates.json` is publicly reachable over HTTPS.
3. Upload `dist/WMT_2.0.2_AMO_Prep.xpi` and choose **On your own** (unlisted / self-distribution), not the public listing or enterprise channel.
4. Review the AMO server-side validation result and resolve any new errors or policy flags.
5. Distribute only the Mozilla-signed XPI. Do not distribute the unsigned preparation build.
6. After a later version is signed, add its signed-XPI URL and SHA-256 hash to `updates.json`.

## Update-manifest format for future versions

Add entries inside `addons["wmt-rebuild-010@warforum.xyz"].updates`, newest versions first:

```json
{
  "version": "2.0.3",
  "update_link": "https://github.com/Halvar666/war-mod-tools/releases/download/v2.0.3/WMT_2.0.3.xpi",
  "update_hash": "sha256:REPLACE_WITH_SIGNED_XPI_SHA256",
  "applications": {
    "gecko": {
      "strict_min_version": "140.0"
    }
  }
}
```

Do not publish a placeholder hash or an unsigned XPI in the update manifest.
