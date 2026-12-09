import type { Collection } from 'mongodb'
import type { AiUsageDoc } from '../db'

export const GLOBAL = '__global__'

const isDup = (e: unknown) => (e as { code?: number }).code === 11000

/** Take one slot if the counter is below the limit. Race-free: the row is created first, then a conditional $inc. */
async function take(col: Collection<AiUsageDoc>, userId: string, day: string, limit: number): Promise<number | null> {
  try {
    await col.updateOne({ userId, day }, { $setOnInsert: { count: 0 } }, { upsert: true })
  } catch (e) {
    if (!isDup(e)) throw e
  }
  const doc = await col.findOneAndUpdate({ userId, day, count: { $lt: limit } }, { $inc: { count: 1 } }, { returnDocument: 'after' })
  return doc ? doc.count : null
}

async function give(col: Collection<AiUsageDoc>, userId: string, day: string) {
  await col.updateOne({ userId, day, count: { $gt: 0 } }, { $inc: { count: -1 } })
}

export type Reserve = { ok: true; used: number } | { ok: false; reason: 'user-limit' | 'global-limit' }

export async function reserve(col: Collection<AiUsageDoc>, userId: string, day: string, userLimit: number, globalLimit: number): Promise<Reserve> {
  const used = await take(col, userId, day, userLimit)
  if (used === null) return { ok: false, reason: 'user-limit' }
  if ((await take(col, GLOBAL, day, globalLimit)) === null) {
    await give(col, userId, day)
    return { ok: false, reason: 'global-limit' }
  }
  return { ok: true, used }
}

export async function refund(col: Collection<AiUsageDoc>, userId: string, day: string) {
  await Promise.all([give(col, userId, day), give(col, GLOBAL, day)])
}

export async function usedToday(col: Collection<AiUsageDoc>, userId: string, day: string): Promise<number> {
  return (await col.findOne({ userId, day }))?.count ?? 0
}
