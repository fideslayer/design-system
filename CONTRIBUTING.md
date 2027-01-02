# Contributing

## Scope and ownership

`tokens/` is the sole authority for FidesLayer token names, aliases, and values. `build/` is generated consumer output and must not be edited manually. Keep reusable design decisions in this repository; consumers use generated `--fl-*` tokens directly and must not add aliases or local token authorities.

Read [DESIGN.md](DESIGN.md) and [MIGRATIONS.md](MIGRATIONS.md) before starting a migration. `MIGRATIONS.md` is binding for migration work: follow its recorded phase order, ownership boundaries, and delivery requirements. Do not begin an unrecorded or out-of-sequence category without explicit user approval and an update to `MIGRATIONS.md` in the same delivery. The migration record defines the category order, completed work, and the boundary between shared tokens and local geometry.

## Token changes

1. Inventory repeated consumer usage before proposing a scale or semantic role.
2. Update typed DTCG source under `tokens/`; choose unambiguous names.
3. Generate artifacts with `pnpm build` and include the resulting `build/` changes.
4. Run `pnpm check` and `git diff --check`.
5. Open a focused pull request. Do not modify consumers until the design-system change is merged and their pinned submodule can reference that commit.

## Script errors

All token script errors live in `scripts/errors.mjs`. Add a code and its message builder to that table, and throw it with `fail(code, details)`. Tests assert codes; assert message text only for the details that the message must carry.

## Consumer migrations

1. Update the consumer’s design-system pin after the token PR merges.
2. Replace reusable consumer values with direct generated `--fl-*` references. Do not add compatibility aliases.
3. Preserve local CSS only for intrinsic geometry, content-specific calculations, and responsive behavior outside the shared token boundary.
4. Extend changed-CSS regression protection only for a category with a generated replacement.
5. Run the consumer’s full required test, visual-evidence, accessibility, lint, build, and push gates. Commit generated screenshot artifacts when required.

## Documentation

Keep this README and `CONTRIBUTING.md` procedural. Do not duplicate token values, inventories, compatibility tables, mappings, or resolved visual decisions outside canonical token source and generated output.
