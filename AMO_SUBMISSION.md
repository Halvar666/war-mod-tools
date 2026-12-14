# Mozilla AMO submission notes

- Submission channel: **On your own** (unlisted / self-distribution).
- Add-on ID: `wmt-rebuild-010@warforum.xyz`
- Version: `2.0.2`
- Manifest version: `2` (Firefox MV2).
- Minimum Firefox version: `140.0`.
- Required data category: `websiteContent`.
- Self-hosted update manifest:
  `https://raw.githubusercontent.com/Halvar666/war-mod-tools/main/updates.json`
- Privacy policy URL:
  `https://github.com/Halvar666/war-mod-tools/blob/main/PRIVACY.md`

## License decision

No license has been assigned. Do not select an open-source license in AMO until the licensing terms of the original WMT 1.1.7 userscript and the rights to this derivative have been confirmed. If those terms cannot be confirmed, discuss the appropriate rights and attribution with the original author before public release.

## Before submitting

1. Upload the complete source tree to this repository.
2. Confirm that `updates.json` is publicly reachable over HTTPS.
3. Upload `WMT_2.0.2_AMO_Prep.xpi` to AMO and choose **On your own**.
4. Review the AMO validator output and address any warnings before distributing the signed XPI.
5. After a later version is signed, add its version, public signed-XPI URL, and SHA-256 hash to `updates.json`.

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
