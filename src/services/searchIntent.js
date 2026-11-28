// Pure helpers: turn "face wash for oily skin" into filters. No imports, fully testable.
export const SKIN_TYPES = ['oily', 'dry', 'combination', 'normal', 'sensitive']
export const CONCERNS = ['acne', 'pigmentation', 'anti-aging', 'dullness', 'hydration', 'pores', 'dark circles', 'redness']
export const CATEGORY_WORDS = [
  { category: 'Cleanser', words: ['face wash', 'facewash', 'cleanser', 'cleansing', 'face cleanser'] },
  { category: 'Sunscreen', words: ['sunscreen', 'sun screen', 'spf', 'sunblock'] },
  { category: 'Moisturizer', words: ['moisturizer', 'moisturiser', 'cream', 'gel cream', 'lotion'] },
  { category: 'Active Serum', words: ['serum'] },
  { category: 'Toner/Mist', words: ['toner', 'mist'] },
  { category: 'Mask/Treatment', words: ['mask', 'treatment', 'spot'] },
  { category: 'Eye Care', words: ['eye cream', 'eye'] },
  { category: 'Face Oil', words: ['face oil'] },
  { category: 'Lip Care', words: ['lip'] },
]
export const KEY_INGREDIENTS = ['Niacinamide', 'Salicylic Acid', 'Hyaluronic', 'Ascorbic', 'Retinol', 'Ceramide', 'Zinc', 'Centella', 'Glycolic', 'Azelaic', 'Squalane', 'Panthenol']

const norm = (s) => String(s ?? '').toLowerCase().replace(/[^a-z0-9\s-]/g, ' ').replace(/\s+/g, ' ').trim()

// "Face wash for oily skin" → { category:'Cleanser', skinType:'oily', concern:null, words:[] }
export function parseIntent(text) {
  let t = ` ${norm(text)} `
  const out = { category: null, skinType: null, concern: null, words: [] }
  for (const c of CATEGORY_WORDS) {
    const hit = c.words.find((w) => t.includes(` ${w} `))
    if (hit) { out.category = c.category; t = t.replace(` ${hit} `, ' '); break }
  }
  for (const s of SKIN_TYPES) if (t.includes(` ${s} `)) { out.skinType = s; t = t.replace(` ${s} `, ' ') }
  for (const c of CONCERNS) if (t.includes(` ${c} `) || t.includes(` ${c.replace('anti-aging', 'aging')} `)) { out.concern = c }
  out.words = t.split(' ').filter((w) => w.length >= 3 && !['for', 'skin', 'best', 'the', 'and', 'with', 'good', 'face', 'prone', 'aging'].includes(w) && !CONCERNS.includes(w))
  return out
}

