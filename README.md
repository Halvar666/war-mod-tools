# W.A.R. MOD TOOLS (WMT)

Firefox WebExtension for moderators of **Warforum** (phpBB).

**Current development build:** 2.0.2 (Public Beta)  
**Distribution:** Mozilla AMO, self-distributed / unlisted  
**Minimum Firefox version:** 140.0  
**Add-on ID:** `wmt-rebuild-010@warforum.xyz`

## What it does

WMT assists Warforum moderators with:

- collecting and replacing dead links marked by Linkchecker;
- editing and cleaning posts;
- selecting empty or dead-link-only posts in the MODCP topic-split interface;
- moving and splitting topics.

The add-on runs on `https://warforum.xyz/` and `https://www.warforum.xyz/`.

## Privacy and network behavior

See [PRIVACY.md](PRIVACY.md).

In short: WMT reads the relevant Warforum page content to perform moderator-requested operations and sends changes back to the same Warforum origin using the browser's existing authenticated session. It does not send post content to the WMT developer or to a separate analytics service.

The background script observes request lifecycle events only for the share-host list embedded from W.A.R. Links Checker Premium (active and obsolete hosts). It keeps only per-tab counters and timestamps in memory; it does not store request URLs or bodies. Moderator templates and preferences are stored locally in the Warforum origin's `localStorage`; see [PRIVACY.md](PRIVACY.md).

## Build

Requirements: Bash, `zip`, and standard GNU utilities (`cp`, `find`, `touch`, `sha256sum`).

From the repository root:

```sh
bash scripts/build.sh
```

The XPI is written to `dist/WMT_2.0.2_AMO_Prep.xpi`.

## Self-distribution and updates

The add-on is intended for **unlisted/self-distributed signing through Mozilla AMO**. It is not intended to appear in the public AMO catalogue.

The stable update manifest URL is:

`https://raw.githubusercontent.com/Halvar666/war-mod-tools/main/updates.json`

`updates.json` is initially empty. When a later version is signed, add its version, public signed-XPI URL, and SHA-256 hash to that file. Do not change the add-on ID or update-manifest URL after distributing the signed build.

The repository must remain public for Firefox clients to retrieve the update manifest and public XPI files without authentication.

## Project lineage

WMT is a WebExtension port of the War Mod Tools userscript lineage, retaining the established Warforum moderation workflow. The original userscript lineage is credited to **dicky kitty**.

## License

No new license is declared in this repository yet. The original userscript's licensing terms and attribution requirements must be confirmed before assigning a license or granting third-party reuse rights.
