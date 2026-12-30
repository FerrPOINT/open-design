# Post-update "What's New" card

After the app comes back on a new version (a desktop update + restart, or a web
reload), the Home surface can show a one-time bottom-right card: a title, short
copy, an optional image, and a "See what's new" link. It is best-effort chrome —
if the source is unreachable or empty, no card shows and Home is unaffected.

## Where the content lives

The card content is a single hand-curated JSON document, kept in this
repository at:

```
docs/whats-new.json
```

The upstream publication owner operates `https://whatsnew.open-design.ai/whats-new.json`. A PDLC deployment can select a PDLC-owned source with `OD_WHATS_NEW_URL`.

- The daemon proxies it at `GET /api/whats-new` (also `od whats-new [--json]`),
  so the web UI and CLI read the exact same payload.
- The card is a **release feature**: the daemon only fetches the document on
  real release channels (`beta`, `prerelease`, `preview`, `stable`). Development
  and CI builds resolve to no card and never hit the network, so the card never
  intrudes on tests or unreleased builds.
- `OD_WHATS_NEW_URL` overrides the source for local development and tests (for
  example a `tools-serve` fixture endpoint), and opts any channel in — set it to
  preview the card on a dev build.

## Show-once behavior

The card is driven by **content identity**, not the app version. The document
carries an `id`; the client remembers the last `id` it showed and only opens the
card when the current `id` differs. So:

- Change `id` whenever you want the card to re-appear (e.g. set it to the new
  release version).
- Leaving `id` unchanged means users who already saw it will not see it again.
- A fresh profile that has never seen the current `id` shows the card once — the
  document is deliberately curated, so surfacing the current highlight to a new
  user once is intended.

To retire the card entirely, publish an empty object (`{}`); the daemon then
resolves to "no highlight". Any *other* incomplete document also resolves to
"no highlight", but that is the accident case, not the intended one — the guard
accepts only a complete highlight or the empty document, so taking the card
down is an explicit act rather than something a typo can do for you.

## Document schema

```json
{
  "id": "0.13.0",
  "title": "Design system sync",
  "body": "Import, edit and sync design systems with cleaner release highlights on Home.",
  "imageUrl": "https://whatsnew.open-design.ai/0.13.0.png",
  "linkUrl": "https://github.com/nexu-io/open-design/releases/tag/open-design-v0.13.0",
  "ctaLabel": "View release notes",
  "locales": {
    "zh-CN": {
      "title": "设计系统同步",
      "body": "在首页导入、编辑并同步设计系统，发布亮点更清晰。",
      "linkUrl": "https://open-design.ai/zh/blog/0-13-0/",
      "ctaLabel": "查看更新说明"
    }
  }
}
```

Field rules — anything missing or malformed makes the card silently not show,
which is why `pnpm guard` checks the repository document against the shipping
parser rather than trusting review:

- `id` — **required**, non-empty string. The show-once key.
- `title`, `body` — **required**, non-empty strings.
- `imageUrl` — optional, must be `https:`. Omitted → text-only card.
- `linkUrl` — optional, must be `https:`. Omitted → the CTA falls back to the
  GitHub releases index.
- `ctaLabel` — optional, non-empty plain-text button label. Omitted → the
  client's localized release-notes label. Clients predating this field ignore
  it and keep their built-in label; they need a client update to support it.
- `locales` — optional per-locale overrides keyed by app locale id (`en`,
  `zh-CN`, …); each may override `title`/`body`/`linkUrl`/`ctaLabel`. An exact locale wins,
  then the bare language (`zh` for `zh-TW`), then the base fields.

## Updating the card

1. Edit `docs/whats-new.json` on the corresponding `release/vX.Y.Z` branch
   and have the release maintainer review and land the copy there. A `main`
   pull request remains supported for the main copy.
2. `pnpm guard` validates the document on every PR
   (`scripts/check-whats-new-document.ts`). It runs the document through the
   daemon's own parser and fails if the card would not show, if an optional
   field would be silently dropped, or if a field name is misspelled. This
   matters because the runtime is fail-safe: a malformed document does not
   error, it just makes the card disappear.
3. For an authorized PDLC-owned endpoint, publish the reviewed exact commit through [Forge](https://github.com/FerrPOINT/services-base/blob/main/docs/CI_CONVENTION.md). Keep validation and publication on the same SHA. Scope the credential to the protected release job and approved branches. Compare the served bytes with the reviewed JSON after publication. Review the live and proposed `id` because the configured object is shared by consumers of that endpoint.
