// "Where to buy" links. We do not store product page URLs, so each button opens the
// retailer's own search for "brand + product name" — always a real, working page.
const RETAILERS = [
  { key: 'nykaa', label: 'Nykaa', url: (q) => `https://www.nykaa.com/search/result/?q=${q}&root=search` },
  { key: 'amazon', label: 'Amazon', url: (q) => `https://www.amazon.in/s?k=${q}` },
  { key: 'purplle', label: 'Purplle', url: (q) => `https://www.purplle.com/search?q=${q}` },
  { key: 'tira', label: 'Tira', url: (q) => `https://www.tirabeauty.com/search?q=${q}` },
]

export function buyLinks(product) {
  const text = `${product?.brand?.name ?? ''} ${product?.name ?? ''}`.replace(/\s+/g, ' ').trim()
  const q = encodeURIComponent(text)
  return RETAILERS.map((r) => ({ key: r.key, label: r.label, href: r.url(q) }))
}
