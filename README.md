# W.A.R. MOD TOOLS (WMT)

Firefox WebExtension for moderators of **Warforum** (phpBB).

- Development build: **2.0.2 (Public Beta / AMO preparation)**
- Manifest: Firefox WebExtension Manifest V2
- Minimum Firefox version: 140.0
- Add-on ID: `wmt-rebuild-010@warforum.xyz`
- Supported origins: `https://warforum.xyz/` and `https://www.warforum.xyz/`

## Features

- Linkchecker-aware dead-link cleanup.
- Post editing and cleanup.
- Selection of empty or dead-link-only posts in the MODCP topic-split interface.
- Topic moving and splitting.

## Updates

The stable self-distribution update manifest is:

`https://raw.githubusercontent.com/Halvar666/war-mod-tools/main/updates.json`

It is intentionally empty until the first Mozilla-signed self-distributed update is ready. Do not change the add-on ID or update-manifest URL after distributing the signed build.

## Build

Requirements: Python 3 and `zip`.

```sh
bash scripts/build.sh
```

The build script writes `dist/WMT_2.0.2_AMO_Prep.xpi`.

## Privacy

See [PRIVACY.md](PRIVACY.md) for the data-handling summary and [AMO_SUBMISSION.md](AMO_SUBMISSION.md) for signing and update instructions.

## Project lineage

WMT is a WebExtension port of the War Mod Tools userscript lineage. The original userscript lineage is credited to **dicky kitty**.

## License

No license is declared yet. The original userscript licensing terms and the rights to this derivative must be confirmed before assigning a license or granting third-party reuse rights.
