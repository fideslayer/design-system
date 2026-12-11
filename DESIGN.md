# FidesLayer design contract

Status: **provisional FidesLayer palette adopted from current Web**, not an approved brand identity. Values will change. The Swiss roles (`ink`, `paper`, `muted`, `rule`, `go`, `nogo`, `amber`, `running`) and the Swiss type scale are owner-approved (2026-12-09); the rest stays provisional.

## Authority and change rules

`tokens/**/*.json` is the canonical machine-readable source of design values.
This contract defines intent, usage and governance. If they conflict, fix the
source and contract together in a reviewed PR before consumers adopt the change.
`build/` is generated, committed distribution material; never hand-edit it.
`scripts/build-tokens.mjs` owns formatting and adapter mappings, not design values.

Existing documentation-site CSS and logo colors are historical implementation
inputs, **not authoritative tokens or an approved FidesLayer palette**. Do not
sample them to infer brand decisions. The current Web `src/theme.css` palette
is explicitly accepted as the provisional FidesLayer palette for this migration. That approval permits adoption, not brand
approval. Neutral foundations, action/link colors, status colors, spacing and
radii remain provisional and will change. Typography, motion, shadows and
component specifications remain undecided. Do not invent approval or owners.
The migration read Web at `/Users/ofek/.skill-worktrees/web-consume-design-system/src/theme.css`
read-only; builds and tests use repository-local sources and a regression snapshot,
with no dependency on that checkout. `color.web.hex-*` primitives retain exact
sRGB inputs without implying an invented brand scale; duplicate values share a
primitive, while semantic roles remain independently changeable.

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
Primary actions use `color.action.primary.default` / `hover` with
`color.text.on-primary`; links use `color.link.default` (the Starlight adapter uses `ink`, underlined, for links; Web keeps `color.link.default`). Existing neutral
`accent.*`, `text.on-accent` and focus roles retain their values. Status roles
live under `color.status.{running,initializing,success,warning,danger,neutral}`.
Use status `text` with its `bg`; danger also offers `panel`, `text-soft` and
`border-strong`. Running supplies a background paired with the link role;
neutral text aliases muted text. Borders convey decoration, not text contrast.
Do not encode status by color alone.

## Swiss palette

The owner chose the Swiss editorial direction in Figma on 2026-12-09: white
paper, ink text, thin rules, and one signal color. `color.ink`, `color.paper`,
`color.muted`, `color.rule` and `color.go` carry it; `color.nogo` is the NO-GO
signal, `color.amber` the warning signal and `color.running` the in-progress
signal. Their Figma variables share these names (`color/ink`, ...). `rule` is
decorative and makes no text contrast promise; tests enforce 4.5:1 for ink,
muted, go, nogo, amber and running on paper.

The Swiss text styles (Figma `Swiss/*`) compose from typography tokens: sizes
`title`, `figure`, `verdict` and `display-xl` (Figma `Swiss/display`); numeric
line heights (`0-85` = 0.85); and letter spacing in em (`tightest` to `wide`),
which Figma states as percent. `layout.radius.none` gives Swiss square corners.

## Themes and accessibility

Light is the fallback on `:root`. Set `data-theme="light"` or `data-theme="dark"`
on the document root; the consumer owns preference persistence and any system
preference detection. Import the combined entry point so dark rules follow
light. No automatic media-query switching is included.

Tests enforce 4.5:1 for foundation text, muted/neutral text and links on all
three foundation surfaces, primary default actions, light primary hover, running
link text, initializing/success/warning text on their backgrounds, and both
danger text variants on danger background/panel. Existing neutral action pairs
remain covered, with 3:1 for focus against the default surface.
**Known provisional exception:** dark primary hover `#4773ff` with white
`text.on-primary` measures 4.066:1 and fails the 4.5:1 normal-text target.
Tests pin that exception explicitly instead of weakening other thresholds.
It is preserved for exact Web parity, not claimed as accessibility approval;
resolve it in a subsequent palette decision before claiming normal-text AA.

Consumers must test actual components, focus visibility,
keyboard behavior and all additional pairings. Decorative border tokens do not
promise interactive-boundary contrast. Text links should remain underlined.
Use a visible outline (for example 2px with 2px offset) with the focus token.

## Starlight boundary

The generated adapter maps Starlight surface, text, gray, hairline and accent
properties to the Swiss roles (`ink`, `paper`, `muted`, `rule`). `text-accent`
and the accent ramp map to `ink`: links stay underlined ink. The adapter maps no
Starlight property to `go`; `go` is reserved as the one signal color that sites
apply directly (GO verdicts, current-page marker). It imports the theme foundation
through its combined entry point. Starlight's `white` and `black` properties are
theme-relative foreground/background endpoints, not literal fixed colors.
The adapter does not govern Starlight status/asides, syntax highlighting,
fonts or component geometry. Those upstream defaults are not FidesLayer brand
approvals. Review the mapping and both rendered themes when upgrading Starlight;
this repository tests the CSS contract, not an embedded Starlight application.

Migration: Starlight output changes for every site importing
`starlight/themes.css`. Surfaces, grays, links and accent now use the Swiss roles.

## Contribution contract

Edit source JSON and update this document when intent changes. Add matching
roles to both themes, regenerate with `pnpm build`, then run `pnpm check`.
Commit source and generated changes together. CI checks freshness before build
so regeneration cannot hide stale artifacts. Review semantic changes and
consumer impact in the PR. Renaming/removing a public role is a breaking change;
coordinate consumer migration and versioning. Package publication is not yet
configured; consumers should pin a reviewed commit. Brand approval must be an
explicit, recorded decision in a future reviewed PR.
