// Value checks per DTCG $type for the project subset. resolve() in validate-tokens.mjs calls checkValue().
const fail = (message) => { throw new Error(message); };

export function checkValue(name, token) {
  const v = token.$value;
  if (token.$type === 'color') {
    if (!v || v.colorSpace !== 'srgb' || !Array.isArray(v.components) || v.components.length !== 3 ||
      !v.components.every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
      !Number.isFinite(v.alpha) || v.alpha < 0 || v.alpha > 1 ||
      Object.keys(v).some(k => !['colorSpace', 'components', 'alpha'].includes(k))) fail(`Invalid sRGB color: ${name}`);
  } else if (token.$type === "number") {
    if (!Number.isFinite(v)) fail(`Invalid number: ${name}`);
  } else if (token.$type === "duration") {
    if (
      typeof v !== "string" ||
      !/^\d+(?:\.\d+)?(?:ms|s)$/.test(v)
    )
      fail(`Invalid duration: ${name}`);
  } else if (token.$type === "cubicBezier") {
    if (!Array.isArray(v) || v.length !== 4 || !v.every(Number.isFinite))
      fail(`Invalid cubic bezier: ${name}`);
  } else if (token.$type === "fontFamily") {
    const names = Array.isArray(v) ? v : [v];
    if (!names.length || !names.every(n => typeof n === "string" && n.trim()))
      fail(`Invalid font family: ${name}`);
  } else if (token.$type === "shadow") {
    const shadows = Array.isArray(v) ? v : [v];
    for (const shadow of shadows) {
      if (!shadow || typeof shadow !== "object" || Array.isArray(shadow))
        fail(`Invalid shadow: ${name}`);
      const { color, offsetX, offsetY, blur, spread } = shadow;
      if (
        !color || color.colorSpace !== "srgb" || !Array.isArray(color.components) ||
        color.components.length !== 3 || !color.components.every(n => Number.isFinite(n) && n >= 0 && n <= 1) ||
        !Number.isFinite(color.alpha) || color.alpha < 0 || color.alpha > 1 ||
        ![offsetX, offsetY, blur, spread].every(dimension =>
          dimension && Number.isFinite(dimension.value) && dimension.value >= 0 && ["px", "rem"].includes(dimension.unit),
        ) || Object.keys(shadow).some(k => !["color", "offsetX", "offsetY", "blur", "spread"].includes(k))
      ) fail(`Invalid shadow: ${name}`);
    }
  } else if (name.startsWith('letter-spacing.')) {
    // Project extension: tracking scales with font size, so letter spacing uses em and may be negative.
    if (!v || !Number.isFinite(v.value) || v.unit !== 'em' ||
      Object.keys(v).some(k => !['value', 'unit'].includes(k))) fail(`Invalid letter spacing: ${name}`);
  } else if (!v || !Number.isFinite(v.value) || v.value < 0 || !['px', 'rem'].includes(v.unit) ||
    Object.keys(v).some(k => !['value', 'unit'].includes(k))) fail(`Invalid dimension: ${name}`);
}
