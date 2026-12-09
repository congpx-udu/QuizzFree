import { createHmac, timingSafeEqual } from 'node:crypto'
import type { RequestHandler } from 'express'
import type { Collection } from 'mongodb'
import type { RateLimitDoc, UserDoc } from './db'
import type { User } from '../../src/types'
import { HttpError } from './http'

export const SESSION_COOKIE = 'qf_session'
export const SESSION_MS = 30 * 86400_000

const b64 = (s: string) => Buffer.from(s).toString('base64url')
const mac = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest('base64url')

/** Token = base64url("userId.expiresAt") + "." + HMAC. */
export function signSession(userId: string, secret: string, now = Date.now()): string {
  const body = b64(`${userId}.${now + SESSION_MS}`)
  return `${body}.${mac(body, secret)}`
}

export function verifySession(token: string | undefined, secret: string, now = Date.now()): string | null {
  if (!token) return null
  const [body, sig] = token.split('.')
  if (!body || !sig) return null
  const expect = Buffer.from(mac(body, secret))
  const got = Buffer.from(sig)
  if (expect.length !== got.length || !timingSafeEqual(expect, got)) return null
  const raw = Buffer.from(body, 'base64url').toString()
  const dot = raw.lastIndexOf('.')
  const userId = raw.slice(0, dot)
  const exp = Number(raw.slice(dot + 1))
  if (!userId || !Number.isFinite(exp) || exp <= now) return null
  return userId
}

export const unauthorized = () => new HttpError(401, 'unauthorized', 'Phiên đăng nhập đã hết, hãy đăng nhập lại.')

export function requireUser(secret: string): RequestHandler {
  return (req, res, next) => {
    const userId = verifySession(req.cookies?.[SESSION_COOKIE], secret)
    if (!userId) return next(unauthorized())
    res.locals.userId = userId
    next()
  }
}

/** Increment a windowed counter and return the new count. */
export async function rateHit(col: Collection<RateLimitDoc>, key: string, windowMs: number): Promise<number> {
  const doc = await col.findOneAndUpdate(
    { _id: key },
    { $inc: { count: 1 }, $setOnInsert: { expiresAt: new Date(Date.now() + windowMs) } },
    { upsert: true, returnDocument: 'after' },
  )
  return doc?.count ?? 1
}

export async function rateCount(col: Collection<RateLimitDoc>, key: string): Promise<number> {
  const doc = await col.findOne({ _id: key, expiresAt: { $gt: new Date() } })
  return doc?.count ?? 0
}

export const toUser = (u: UserDoc): User => ({
  id: u._id, username: u.username, displayName: u.displayName, createdAt: u.createdAt, onboarded: u.onboarded,
})
