# Design-token migration program

This document tracks the migration of reusable FidesLayer visual decisions into this repository’s DTCG token source. It is a delivery and ownership record, not a token inventory: token names, aliases, and values remain authoritative only in `tokens/` and generated consumer artifacts in `build/`.

## Goal

FidesLayer Web and Docs consume generated semantic or component `--fl-*` tokens directly. They do not create aliases, copied values, or local token authorities for reusable visual decisions.

Local CSS remains appropriate for intrinsic geometry, content-specific layout, and responsive behavior that is not a shared design decision.

## Completed migrations

- Theme colors: Web and Docs consume generated semantic theme tokens. The currently adopted Web palette is a provisional baseline; palette definitions are maintained only in token source.
- Theme aliases: Web compatibility aliases were removed; consumers reference generated tokens directly.
- Shared layout: reusable spacing and radii moved to generated layout tokens.
- Typography: reusable font sizes, weights, and line heights moved to generated typography tokens in Web. Font-family roles for body and code text are published as generated typography tokens; Web and Figma adoption follow the token merge.
- Border widths: reusable border and outline widths moved to generated stroke tokens in Web.
- Reusable control and icon dimensions: generated component tokens are consumed directly in Web.
- Enforcement: consumer validation verifies generated token references and blocks newly introduced raw shared layout values. Screenshot policy distinguishes exact value-preserving typography-token substitutions from visual changes while retaining evidence requirements for all other visual source changes.

## Current and upcoming work

The next phases are intentionally category-specific so each generated API exists before consumer migration and regression enforcement:

1. Motion durations and easing. The DTCG API must cover every adopted reusable duration and easing before consumer migration begins.
2. Shadows and shared elevation decisions.
3. Responsive and container constraints where they represent reusable system decisions.

After each category is migrated, add or extend a changed-CSS guard that blocks new raw values only where a generated replacement exists. Do not convert content-specific geometry, calculations, or breakpoint conditions into generic tokens merely to remove a literal.

## Delivery requirements

For every migration category:

1. Inventory repeated consumer decisions and define the ownership boundary.
2. Add the typed DTCG source and semantic/component API in this repository.
3. Generate committed artifacts and pass token validation and freshness checks.
4. Merge the design-system change before updating consumer submodule pins.
5. Replace consumer usage with direct generated `--fl-*` references; do not introduce aliases.
6. Add focused regression coverage and retain required visual evidence.
7. Run consumer quality gates, merge, synchronize canonical checkouts, and rebuild affected local services when applicable.

See `DESIGN.md` for design-system governance and `CONTRIBUTING.md` for the contribution workflow.
