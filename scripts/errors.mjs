// All token script errors live here. Add a code to the table before throwing it.
// Value errors name the token, the field, the value received and the expected form.
const invalid = expected => ({ name, value }) =>
  `Token "${name}" field $value received ${JSON.stringify(value)}; expected ${expected}.`;
const table = {
  INVALID_GROUP: ({ path }) => `Invalid group "${path}": expected an object of groups or tokens.`,
  ROOT_TOKEN: () => 'The token file root is a token. Put each token under a name inside a group.',
  UNSUPPORTED_TYPE: ({ path, type, allowed }) => `Token "${path}" has $type ${JSON.stringify(type) ?? 'missing'}; allowed: ${allowed.join(', ')}.`,
  INVALID_PROPERTY: ({ path, key, allowed }) => `Token "${path}" has property "${key}"; allowed: ${allowed.join(', ')}.`,
  INVALID_NAME: ({ name }) => `Token name "${name}" must be lowercase kebab-case: a-z, 0-9, single hyphens.`,
  CIRCULAR_ALIAS: ({ chain }) => `Circular alias: ${chain}.`,
  UNRESOLVED_ALIAS: ({ name, from }) =>
    `${from ? `Alias target "${name}" of token "${from}"` : `Token "${name}"`} does not exist in core or in this theme.`,
  ALIAS_TYPE_MISMATCH: ({ name, type, target, targetType }) =>
    `Alias "${name}" has $type "${type}", but its target "${target}" has $type "${targetType}".`,
  INVALID_COLOR: invalid('sRGB: colorSpace "srgb", 3 components in 0..1, alpha in 0..1'),
  INVALID_NUMBER: invalid('a finite number'),
  INVALID_DURATION: invalid('digits with ms or s, e.g. "160ms"'),
  INVALID_CUBIC_BEZIER: invalid('an array of four finite numbers'),
  INVALID_FONT_FAMILY: invalid('a non-empty list of non-blank font names'),
  INVALID_SHADOW: invalid('a shadow with color, offsetX, offsetY, blur, spread; offsetX, offsetY, blur and spread 0 or more, in px or rem'),
  INVALID_LETTER_SPACING: invalid('a dimension in em; the value may be negative'),
  INVALID_DIMENSION: invalid('a dimension: value 0 or more, unit px or rem'),
  DUPLICATE_TOKEN: ({ name }) => `Semantic token "${name}" duplicates a core token.`,
  SEMANTIC_NOT_ALIAS: ({ name }) => `Semantic token "${name}" must be an alias to a core token.`,
  CSS_NAME_COLLISION: ({ name }) => `Token "${name}" maps to a CSS name that another token already uses.`,
  MISSING_PALETTE_ROLE: ({ role, type }) => type
    ? `Color palette role "${role}" has $type "${type}"; expected "color".`
    : `Missing color palette role: ${role}.`,
  INVALID_JSON: ({ message }) => `The file is not valid JSON: ${message}.`,
  UNEXPECTED_SOURCES: ({ found, allowed }) =>
    `Unexpected token source files: found ${found.join(', ') || 'none'}. Allowed: ${allowed.join(', ')}.`,
  THEME_SIGNATURE_MISMATCH: ({ theme, missing, extra }) => `Theme "${theme}" token names or types differ from "light". ` +
    `In "light" only: ${missing.join(', ') || 'none'}. In "${theme}" only: ${extra.join(', ') || 'none'}.`,
  MISSING_ADAPTER_TOKEN: ({ token }) => `Starlight adapter maps to missing semantic token: ${token}.`,
  GENERATED_INVENTORY: ({ actual, expected }) => `Generated file inventory differs: build/ has ${actual.join(', ') || 'none'}; ` +
    `expected ${expected.join(', ')}. Run pnpm build and remove obsolete artifacts.`,
  UNKNOWN_CODE: ({ code }) => `Unknown token error code "${code}".`,
  STALE_ARTIFACT: ({ file }) => `Stale artifact: build/${file}. Run pnpm build.`,
};

export class TokenError extends Error {
  constructor(code, details = {}, options) {
    if (!Object.hasOwn(table, code)) throw new TokenError('UNKNOWN_CODE', { code });
    // sourceFile, not file: STALE_ARTIFACT already names its own file.
    super(table[code](details) + (details.sourceFile ? ` File: ${details.sourceFile}.` : ''), options);
    this.details = details;
    this.name = 'TokenError';
    this.code = code;
  }
}

export const fail = (code, details) => { throw new TokenError(code, details); };

export function parseJson(sourceFile, text) {
  try { return JSON.parse(text); }
  catch (error) { fail('INVALID_JSON', { message: error.message, sourceFile }); }
}

export function inFile(sourceFile, run) {
  try { return run(); }
  catch (error) {
    if (!(error instanceof TokenError)) throw error;
    throw new TokenError(error.code, { ...error.details, sourceFile }, { cause: error });
  }
}
