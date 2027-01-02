// All token script errors live here. Add a code to the table before throwing it.
// Shared facts live here once; scripts import them instead of copying them.
export const dtcgTypes = ['color', 'dimension', 'number', 'duration', 'cubicBezier', 'shadow', 'fontFamily'];
export const themes = ['light', 'dark'];
export const coreFile = 'core.json';
export const semanticFile = theme => `semantic/${theme}.json`;
export const sourceFiles = [coreFile, ...themes.map(semanticFile)];

const quoted = items => items.map(item => `"${item}"`).join(', ');
// Long lists show five names, then the count of the rest.
const list = items => items.length > 0
  ? `${quoted(items.slice(0, 5))}${items.length > 5 ? ` and ${items.length - 5} more` : ''}`
  : 'none';
const table = {
  INVALID_GROUP: ({ path }) => `Invalid group "${path}": expected an object of groups or tokens. Fix the nesting at this path.`,
  ROOT_VALUE: () => 'Root "$value" is not allowed: put each token inside a group.',
  UNSUPPORTED_TYPE: ({ path, type }) => `Token "${path}" has $type ${JSON.stringify(type) ?? 'missing'}; allowed: ${quoted(dtcgTypes)}.`,
  INVALID_PROPERTY: ({ path, key }) => `Token "${path}" has property "${key}"; allowed: "$value", "$type", "$description".`,
  INVALID_NAME: ({ name }) => `Token name "${name}" must be lowercase kebab-case: a-z, 0-9, single hyphens.`,
  CIRCULAR_ALIAS: ({ chain }) => `Circular alias: "${chain}". Change one alias in the loop to a value.`,
  UNRESOLVED_ALIAS: ({ name }) => `Alias target "${name}" does not exist in core or in this theme. Check the spelling, or add the token to core.json or the theme file.`,
  ALIAS_TYPE_MISMATCH: ({ name }) => `Alias "${name}" has a different $type than its target. Give the alias and its target the same $type.`,
  INVALID_COLOR: ({ name }) => `Token "${name}" must be sRGB: colorSpace "srgb", 3 components in 0..1, alpha in 0..1; extra keys are rejected.`,
  INVALID_NUMBER: ({ name }) => `Token "${name}" must be a finite number.`,
  INVALID_DURATION: ({ name }) => `Token "${name}" must be digits with ms or s, e.g. "160ms".`,
  INVALID_CUBIC_BEZIER: ({ name }) => `Token "${name}" must be an array of four finite numbers.`,
  INVALID_FONT_FAMILY: ({ name }) => `Token "${name}" must be a non-empty list of non-blank font names.`,
  INVALID_SHADOW: ({ name }) => `Token "${name}" must be a shadow with color, offsetX, offsetY, blur, spread; sizes in "px" or "rem".`,
  INVALID_LETTER_SPACING: ({ name }) => `Token "${name}" must be a dimension in "em"; the value may be negative; extra keys are rejected.`,
  INVALID_DIMENSION: ({ name }) => `Token "${name}" must be a dimension: value 0 or more, unit "px" or "rem"; extra keys are rejected.`,
  DUPLICATE_TOKEN: ({ name }) => `Semantic token "${name}" duplicates a core token. Rename it or remove it from the semantic file.`,
  SEMANTIC_NOT_ALIAS: ({ name }) => `Semantic token "${name}" must be an alias to a core token. Set its $value to a core token reference.`,
  CSS_NAME_COLLISION: ({ name }) => `Token "${name}" maps to a CSS name that another token already uses. Rename one of the two tokens.`,
  MISSING_PALETTE_ROLE: ({ role }) => `Missing color palette role: "${role}". Add it to both semantic theme files.`,
  UNEXPECTED_SOURCES: ({ extra, missing }) => `Unexpected token source files. Extra: ${list(extra)}. Missing: ${list(missing)}. Allowed: ${quoted(sourceFiles)}. Keep only the allowed files in tokens/.`,
  THEME_SIGNATURE_MISMATCH: ({ theme, reference, names }) => `Theme "${theme}" token names or types differ from "${reference}": ${list(names)}. Make both theme files list the same tokens with the same types.`,
  INVALID_JSON: ({ file }) => `Token file "${file}" is not valid JSON. Fix the syntax error in that file.`,
  MISSING_ADAPTER_TOKEN: ({ token }) => `Website color map (starlight/*.css) needs missing semantic token "${token}". Add it to the semantic theme files.`,
  GENERATED_INVENTORY: ({ extra, missing }) => `Generated file inventory differs. Extra in build/ (delete): ${list(extra)}. Missing (run pnpm build): ${list(missing)}.`,
  STALE_ARTIFACT: ({ file }) => `Stale artifact: "build/${file}". Run pnpm build.`,
  READ_FAILED: ({ file }) => `Cannot read "${file}". Check that the file exists and is readable, then run again.`,
  WRITE_FAILED: ({ file }) => `Cannot write "${file}". Check that the folder is writable, then run again.`,
  STYLE_DICTIONARY_FAILED: () => 'Cannot build the token themes. Check the token references in tokens/, then run again.',
  UNEXPECTED_ERROR: () => 'Unexpected error. Run again. If it repeats, run with --debug and report the output.',
};

export class TokenError extends Error {
  constructor(code, details = {}, options) {
    super(table[code]?.(details) ?? `Unknown error code "${code}".`, options);
    this.name = 'TokenError';
    this.code = code;
  }
}

export const fail = (code, details, options) => { throw new TokenError(code, details, options); };
// Wraps a Node or library error in a coded TokenError. A TokenError passes through unchanged.
export const failedWith = (code, details) => cause => {
  if (cause instanceof TokenError) throw cause;
  throw new TokenError(code, details, { cause });
};
export const readFailed = file => failedWith('READ_FAILED', { file });

// Shared CLI entry wrapper: one JSON line per error. Pass --debug to add the raw stack.
export async function runCli(callback) {
  try {
    await callback();
  } catch (error_) {
    const error = error_ instanceof TokenError ? error_ : new TokenError('UNEXPECTED_ERROR', {}, { cause: error_ });
    const { code, message, cause } = error;
    // The cause is a short label such as ENOENT or SyntaxError, not raw Node prose.
    const line = { level: 'error', code, message };
    if (cause !== undefined) line.cause = cause?.code ?? cause?.name ?? String(cause);
    if (process.argv.includes('--debug')) line.stack = error_?.stack;
    console.error(JSON.stringify(line));
    process.exitCode = 1;
  }
}
