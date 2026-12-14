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

## Before submitting

1. Create the public GitHub repository `Halvar666/war-mod-tools`.
2. Push this repository's contents to its `main` branch.
3. Confirm that `updates.json` is publicly reachable over HTTPS.
4. Upload `dist/WMT_2.0.2_AMO_Prep.xpi` to AMO and choose **On your own**.
5. Review the AMO validator output and address any warnings before distributing the signed XPI.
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
