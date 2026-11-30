import { useState } from 'react'
import { AnimatePresence, motion } from 'framer-motion'
import { FEEDBACK_REASONS, setFeedback } from '../services/userData'

// "Didn't suit me" — asks why, saves it, and tells the parent so it can swap the product.
export default function DidntSuit({ userId, productId, onDone, label = "Didn't suit me" }) {
  const [open, setOpen] = useState(false)
  const [busy, setBusy] = useState(false)

  async function choose(reason) {
    setBusy(true)
    try {
      await setFeedback(userId, productId, 'bad', reason)
      setOpen(false)
      await onDone?.(reason)
    } catch (e) {
      console.error(e)
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="mt-3">
      <button
        onClick={() => setOpen((v) => !v)}
        disabled={busy}
        className="rounded-full border border-line px-4 py-1.5 text-[0.75rem] text-terra hover:border-terra transition-colors disabled:opacity-50"
      >
        {busy ? 'Finding another…' : label}
      </button>
      <AnimatePresence>
        {open && !busy && (
          <motion.div initial={{ opacity: 0, height: 0 }} animate={{ opacity: 1, height: 'auto' }} exit={{ opacity: 0, height: 0 }} className="overflow-hidden">
            <p className="mt-3 text-[0.72rem] text-ink2">What happened? We'll never suggest it again, and we'll avoid similar formulas.</p>
            <div className="mt-2 flex flex-wrap gap-2">
              {FEEDBACK_REASONS.map((r) => (
                <button key={r} onClick={() => choose(r)} className="rounded-full border border-line bg-card px-3 py-1 text-[0.72rem] capitalize text-ink hover:border-accent">
                  {r}
                </button>
              ))}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}
