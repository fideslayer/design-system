// All token script errors live here. Add a code to the table before throwing it.
const allowedTypes = 'color, dimension, number, duration, cubicBezier, shadow, fontFamily';
const table = {
  INVALID_GROUP: ({ path }) => `Invalid group "${path}": expected an object of groups or tokens.`,
  UNSUPPORTED_TYPE: ({ path, type }) => `Token "${path}" has $type ${JSON.stringify(type) ?? 'missing'}; allowed: ${allowedTypes}.`,
  INVALID_PROPERTY: ({ path, key }) => `Token "${path}" has property "${key}"; allowed: $value, $type, $description.`,
  INVALID_NAME: ({ name }) => `Token name "${name}" must be lowercase kebab-case: a-z, 0-9, single hyphens.`,
  CIRCULAR_ALIAS: ({ chain }) => `Circular alias: ${chain}.`,
  UNRESOLVED_ALIAS: ({ name }) => `Alias target "${name}" does not exist in core or in this theme.`,
  ALIAS_TYPE_MISMATCH: ({ name }) => `Alias "${name}" has a different $type than its target.`,
  INVALID_COLOR: ({ name }) => `Token "${name}" must be sRGB: colorSpace "srgb", 3 components in 0..1, alpha in 0..1.`,
  INVALID_NUMBER: ({ name }) => `Token "${name}" must be a finite number.`,
  INVALID_DURATION: ({ name }) => `Token "${name}" must be digits with ms or s, e.g. "160ms".`,
  INVALID_CUBIC_BEZIER: ({ name }) => `Token "${name}" must be an array of four finite numbers.`,
  INVALID_FONT_FAMILY: ({ name }) => `Token "${name}" must be a non-empty list of non-blank font names.`,
  INVALID_SHADOW: ({ name }) => `Token "${name}" must be a shadow with color, offsetX, offsetY, blur, spread; sizes in px or rem.`,
  INVALID_LETTER_SPACING: ({ name }) => `Token "${name}" must be a dimension in em; the value may be negative.`,
  INVALID_DIMENSION: ({ name }) => `Token "${name}" must be a dimension: value 0 or more, unit px or rem.`,
  DUPLICATE_TOKEN: ({ name }) => `Semantic token "${name}" duplicates a core token.`,
  SEMANTIC_NOT_ALIAS: ({ name }) => `Semantic token "${name}" must be an alias to a core token.`,
  CSS_NAME_COLLISION: ({ name }) => `Token "${name}" maps to a CSS name that another token already uses.`,
  MISSING_PALETTE_ROLE: ({ role }) => `Missing color palette role: ${role}.`,
  UNEXPECTED_SOURCES: ({ extra, missing }) => `Unexpected token source files. Extra: ${extra}. Missing: ${missing}. Allowed: core.json, semantic/light.json, semantic/dark.json.`,
  THEME_SIGNATURE_MISMATCH: ({ theme, names }) => `Theme "${theme}" token names or types differ from light: ${names}.`,
  INVALID_JSON: ({ file }) => `Token file "${file}" is not valid JSON.`,
  MISSING_ADAPTER_TOKEN: ({ token }) => `Starlight adapter maps to missing semantic token: ${token}.`,
  GENERATED_INVENTORY: ({ extra, missing }) => `Generated file inventory differs. Extra in build/: ${extra}. Missing: ${missing}. Run pnpm build.`,
  STALE_ARTIFACT: ({ file }) => `Stale artifact: build/${file}. Run pnpm build.`,
  READ_FAILED: ({ file }) => `Cannot read "${file}".`,
};

export class TokenError extends Error {
  constructor(code, details = {}, options) {
    super(table[code](details), options);
    this.name = 'TokenError';
    this.code = code;
  }
}

export const fail = (code, details) => { throw new TokenError(code, details); };
export const readFailed = file => cause => { throw new TokenError('READ_FAILED', { file }, { cause }); };

// Shared CLI entry wrapper: prints `<code>: <message>` and the cause, never a stack trace.
export async function runCli(callback) {
  try {
    await callback();
  } catch (error) {
    const label = error instanceof TokenError ? `${error.code}: ` : '';
    const cause = error.cause ? `\n  cause: ${error.cause.message ?? error.cause}` : '';
    console.error(`${label}${error.message}${cause}`);
    process.exitCode = 1;
  }
}
