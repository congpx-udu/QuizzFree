import type { Draft } from './pages/ImportPage'

/** The review screen's unsaved work, kept in this tab so a session expiry does not lose it. */
const KEY = 'qf:review-draft'

export function saveReviewDraft(userId: string, draft: Draft) {
  try { sessionStorage.setItem(KEY, JSON.stringify({ userId, draft })) } catch { /* storage full or blocked: best effort */ }
}

export function loadReviewDraft(userId: string): Draft | null {
  try {
    const v = JSON.parse(sessionStorage.getItem(KEY) ?? 'null') as { userId: string; draft: Draft } | null
    return v && v.userId === userId ? v.draft : null
  } catch { return null }
}

export function clearReviewDraft() {
  try { sessionStorage.removeItem(KEY) } catch { /* ignore */ }
}
