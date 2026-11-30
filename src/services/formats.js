// Product texture/format — what a product IS, not what's in it.
// Pure module (no imports): used by the browser AND by /api/recommend.
//
// Why this exists: ingredient scores alone can't tell a gel cleanser from a
// cleansing balm, so oily skin was being offered balms. Format rules fix that.

// Ordered: the first match wins, so specific patterns come before generic ones.
export const FORMAT_PATTERNS = [
  ['scrub', /\b(scrub|polish|exfoliating grains)\b/i],
  ['peel', /\bpeel(ing)?\b/i],
  ['micellar', /\bmicellar\b/i],
  ['balm', /\bcleansing balm|\bmelting balm|\bbalm cleanser|\bcleansing butter/i],
  ['oil', /\bcleansing oil|\boil cleanser|\bcleansing oil/i],
  ['gel-cream', /\b(gel[ -]?cream|water[ -]?cream|cream[ -]?gel|water[ -]?gel|aqua gel|hydrogel cream)\b/i],
  ['foam', /\b(foam|foaming|mousse|bubble)\b/i],
  ['gel', /\b(gel|jelly)\b/i],
  ['milk', /\b(milk|milky)\b/i],
  ['fluid', /\b(fluid|liquid|drops?|aqua|water[ -]?light|watery|essence)\b/i],
  ['lotion', /\blotion\b/i],
  ['stick', /\bstick\b/i],
  ['spray', /\b(spray|mist)\b/i],
  ['powder', /\bpowder\b/i],
  ['sheet', /\bsheet mask\b/i],
  ['butter', /\bbody butter\b|\bbutter\s*$/i],
  ['balm', /\bbalm\b/i],
  ['oil', /\b(face|facial|body|beauty|dry) oil\b|\boil\s*$/i],
  ['cream', /\b(cream|crème|creme)\b/i],
  ['serum', /\b(serum|ampoule|booster|concentrate)\b/i],
  ['mask', /\bmask\b/i],
]

// "Oil-free", "oil control" etc. describe a benefit, not the texture.
const NOT_FORMAT = /\boil[ -]?(free|control|controlling|balancing|balance|clear|absorbing|shine)\b|\b(tea tree|neem|jojoba|argan|rosehip|squalane|vitamin e) oil\b(?!\s*$)/gi

export function detectFormat(name) {
  const n = String(name ?? '').replace(NOT_FORMAT, ' ')
  for (const [format, re] of FORMAT_PATTERNS) if (re.test(n)) return format
  return null
}

export const formatOf = (product) => product?.format || detectFormat(product?.name)

// Per routine step and skin type: which formats fit.
//   ok      → good choice
//   meh     → acceptable, ranked lower
//   no      → never the main product for this step
// Anything not listed counts as "meh"; unknown (null) format also counts as "meh".
const RULES = {
  Cleanser: {
    // A balm/oil can be a FIRST cleanse to remove sunscreen, but never the only/main cleanser for oily skin.
    oily: { ok: ['gel', 'foam'], no: ['balm', 'oil', 'cream', 'milk', 'butter', 'micellar', 'scrub', 'peel'] },
    combination: { ok: ['gel', 'foam', 'gel-cream'], no: ['balm', 'butter', 'micellar', 'scrub', 'peel'] },
    dry: { ok: ['cream', 'milk', 'lotion', 'gel-cream', 'balm', 'oil'], no: ['foam', 'scrub', 'peel', 'micellar'] },
    sensitive: { ok: ['cream', 'milk', 'gel', 'lotion', 'gel-cream'], no: ['foam', 'scrub', 'peel', 'micellar'] },
    normal: { ok: ['gel', 'foam', 'cream', 'milk', 'gel-cream'], no: ['scrub', 'peel', 'micellar'] },
  },
  Moisturizer: {
    oily: { ok: ['gel', 'gel-cream', 'fluid', 'lotion'], no: ['balm', 'butter', 'oil'] },
    combination: { ok: ['gel-cream', 'gel', 'lotion', 'fluid'], no: ['butter', 'oil'] },
    dry: { ok: ['cream', 'balm', 'butter', 'lotion', 'gel-cream'], no: [] },
    sensitive: { ok: ['cream', 'lotion', 'gel-cream'], no: [] },
    normal: { ok: ['gel-cream', 'lotion', 'cream', 'gel', 'fluid'], no: [] },
  },
  Sunscreen: {
    oily: { ok: ['gel', 'fluid', 'gel-cream', 'lotion'], no: ['balm', 'butter', 'oil', 'stick'] },
    combination: { ok: ['gel', 'fluid', 'gel-cream', 'lotion'], no: ['balm', 'butter', 'oil'] },
    dry: { ok: ['cream', 'lotion', 'fluid', 'gel-cream', 'milk'], no: [] },
    sensitive: { ok: ['cream', 'lotion', 'fluid', 'milk'], no: [] },
    normal: { ok: ['fluid', 'gel', 'lotion', 'gel-cream', 'cream'], no: [] },
  },
  'Active Serum': {
    oily: { ok: ['serum', 'gel', 'fluid'], no: ['oil', 'balm', 'butter'] },
    combination: { ok: ['serum', 'gel', 'fluid'], no: ['balm', 'butter'] },
    _default: { ok: ['serum', 'fluid', 'gel', 'lotion'], no: [] },
  },
  'Toner/Mist': {
    _default: { ok: ['fluid', 'spray', 'serum', 'lotion'], no: ['scrub', 'peel'] },
  },
}

// Steps where a "main product" must NOT be a non-daily product.
const NEVER_DAILY = ['scrub', 'peel', 'sheet', 'mask']

const TEXTURE_PREF = {
  'lightweight gels': ['gel', 'gel-cream', 'fluid'],
  'light lotions': ['lotion', 'fluid', 'gel-cream'],
  'rich creams': ['cream', 'balm', 'butter'],
}

// Returns { fit: 'ok'|'meh'|'no', format, points } — points is a ranking bonus/penalty.
export function formatFit({ category, product, skinType, texturePref }) {
  const format = formatOf(product)
  const byCat = RULES[category]
  const rule = byCat ? byCat[String(skinType ?? '').toLowerCase()] ?? byCat._default ?? byCat.normal : null
  let fit = 'meh'
  if (format && NEVER_DAILY.includes(format) && category !== 'Mask/Treatment') fit = 'no'
  else if (rule && format) fit = rule.no.includes(format) ? 'no' : rule.ok.includes(format) ? 'ok' : 'meh'
  let points = fit === 'ok' ? 8 : fit === 'meh' ? (format ? 0 : -2) : -100
  const liked = TEXTURE_PREF[texturePref]
  if (liked && format && fit !== 'no') points += liked.includes(format) ? 4 : -2
  return { fit, format, points }
}

// Plain-English description of the format rule, for Claude and for the UI.
export function formatRuleText(category, skinType) {
  const byCat = RULES[category]
  const rule = byCat ? byCat[String(skinType ?? '').toLowerCase()] ?? byCat._default ?? byCat.normal : null
  if (!rule) return null
  return `For ${skinType ?? 'this'} skin, a ${category.toLowerCase()} should be ${rule.ok.join('/')}${rule.no.length ? `; never ${rule.no.join('/')}` : ''}.`
}
