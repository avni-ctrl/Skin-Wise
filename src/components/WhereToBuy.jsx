import { buyLinks } from '../services/retailers'

// Small row of retailer buttons for any product.
export default function WhereToBuy({ product, className = '' }) {
  if (!product?.name) return null
  return (
    <div className={`flex flex-wrap items-center gap-2 ${className}`}>
      <span className="text-[0.7rem] uppercase tracking-wider text-ink2">Where to buy</span>
      {buyLinks(product).map((l) => (
        <a
          key={l.key}
          href={l.href}
          target="_blank"
          rel="noopener noreferrer"
          className="rounded-full border border-line px-3 py-1 text-[0.72rem] text-ink hover:border-accent hover:text-accent transition-colors"
        >
          {l.label}
        </a>
      ))}
    </div>
  )
}
