import { useState } from 'react'
import { messageOf } from './model'

export function useSaving() {
  const [busy, setBusy] = useState(false)
  const [problem, setProblem] = useState('')
  const perform = async (task: () => Promise<void>) => {
    if (busy) return
    setBusy(true); setProblem('')
    try { await task() } catch (e) { setProblem(messageOf(e)) } finally { setBusy(false) }
  }
  return { busy, problem, perform }
}
