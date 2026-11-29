# Skin rules — the knowledge the recommender follows

Table: `skin_rules` (Supabase). Only rows with `approved = true` are used.

| column | meaning |
|---|---|
| skin_type | oily / dry / combination / sensitive / normal — empty = applies to everyone |
| concern | acne / pigmentation / anti-aging / dullness / hydration / pores / dark circles / redness — empty = any |
| ingredient | INCI or common name, e.g. `Niacinamide`, `Cocos Nucifera Oil` |
| effect | good / caution / avoid |
| strength | 1 (mild) · 2 (clear) · 3 (strong — an `avoid` with strength 3 in the first 10 ingredients removes the product) |
| why | one plain sentence shown to the user |
| source_title, source_url | where the rule came from |

New rules go in with `approved = false`; flip to `true` after checking them.
See `skin-rules-template.csv` for the format.
