# FidesLayer design contract

Status: **provisional neutral foundation**, not an approved brand identity.

## Authority and change rules

`tokens/**/*.json` is the canonical machine-readable source of design values.
This contract defines intent, usage and governance. If they conflict, fix the
source and contract together in a reviewed PR before consumers adopt the change.
`build/` is generated, committed distribution material; never hand-edit it.
`scripts/build-tokens.mjs` owns formatting and adapter mappings, not design values.

Existing documentation-site CSS and logo colors are historical implementation
inputs, **not authoritative tokens or an approved FidesLayer palette**. Do not
sample them to infer brand decisions. The neutral scale, spacing and radii here
are explicitly provisional. Brand colors, status colors, typography, motion,
shadows and component specifications remain undecided. Add them when a concrete
use case and reviewed design decision exist; do not invent approval or owners.

## Token model

The project uses the [DTCG 2025.10 format](https://www.designtokens.org/tr/2025.10/format/)
and [color representation](https://www.designtokens.org/tr/2025.10/color/).
The supported subset requires an explicit `$type` on every token: `color`
(sRGB object with three numeric components and alpha) or `dimension` (nonnegative
numeric value and `px`/`rem` unit). Group `$description` is supported. Names use
lowercase letters, digits and hyphens; dots delimit alias paths. Other DTCG
features require extending validation and tests before use.

- `tokens/core.json`: provisional primitives; implementation details.
- `tokens/semantic/light.json` and `dark.json`: identical role names/types,
  alias values only. Each theme resolves independently with core. Recursive
  aliases are allowed; missing references, cycles and type mismatches fail.
- Public CSS uses `--fl-` plus the semantic path joined by hyphens. Core values
  are resolved by Style Dictionary and are not exposed as CSS primitives.

Consumers select roles by purpose: `color.bg.*` for surfaces, `color.text.*` for
content, `color.border.*` for separators, `color.accent.*` for neutral actions,
`color.focus.ring` for focus outlines, and `layout.*` for default gap/radius.
`text.on-accent` is paired with `accent.default` or `accent.hover`; it is not
normal body text. Accent means interaction emphasis, not approved brand color.
Do not encode status by color alone or borrow an unapproved status palette.

## Themes and accessibility

Light is the fallback on `:root`. Set `data-theme="light"` or `data-theme="dark"`
on the document root; the consumer owns preference persistence and any system
preference detection. Import the combined entry point so dark rules follow
light. No automatic media-query switching is included.

Tests enforce 4.5:1 for the documented text/action pairs and 3:1 for focus against
the default surface. Consumers must test actual components, focus visibility,
keyboard behavior and all additional pairings. Decorative border tokens do not
promise interactive-boundary contrast. Text links should remain underlined.
Use a visible outline (for example 2px with 2px offset) with the focus token.

## Starlight boundary

The generated adapter maps Starlight surface, text, gray, hairline and accent
properties to public semantic CSS variables. It imports the theme foundation
through its combined entry point. Starlight's `white` and `black` properties are
theme-relative foreground/background endpoints, not literal fixed colors.
The adapter does not govern Starlight status/asides, syntax highlighting,
fonts or component geometry. Those upstream defaults are not FidesLayer brand
approvals. Review the mapping and both rendered themes when upgrading Starlight;
this repository tests the CSS contract, not an embedded Starlight application.

## Contribution contract

Edit source JSON and update this document when intent changes. Add matching
roles to both themes, regenerate with `pnpm build`, then run `pnpm check`.
Commit source and generated changes together. CI checks freshness before build
so regeneration cannot hide stale artifacts. Review semantic changes and
consumer impact in the PR. Renaming/removing a public role is a breaking change;
coordinate consumer migration and versioning. Package publication is not yet
configured; consumers should pin a reviewed commit. Brand approval must be an
explicit, recorded decision in a future reviewed PR.
