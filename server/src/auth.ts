import { createHmac, timingSafeEqual } from 'node:crypto'
import { randomUUID } from 'node:crypto'
import type { CookieOptions, RequestHandler, Response } from 'express'
import type { Collection } from 'mongodb'
import type { Collections, RateLimitDoc, UserDoc } from './db'
import type { Config } from './config'
import type { User } from '../../src/types'
import { HttpError } from './http'

export const SESSION_COOKIE = 'qf_session'
export const SESSION_MS = 30 * 86400_000

const b64 = (s: string) => Buffer.from(s).toString('base64url')
const mac = (data: string, secret: string) => createHmac('sha256', secret).update(data).digest('base64url')

/** Token = base64url("sessionId.expiresAt") + "." + HMAC. The session row in MongoDB is what makes it valid. */
export function signSession(sessionId: string, secret: string, now = Date.now()): string {
  const body = b64(`${sessionId}.${now + SESSION_MS}`)
  return `${body}.${mac(body, secret)}`
}

export function verifySession(token: unknown, secret: string, now = Date.now()): string | null {
  if (typeof token !== 'string' || !token) return null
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

const cookieOptions = (config: Config): CookieOptions => ({ httpOnly: true, sameSite: 'lax', secure: config.production, path: '/', maxAge: SESSION_MS })

/** Start a session: a row in `sessions` plus the signed cookie. */
export async function startSession(col: Collections, config: Config, res: Response, userId: string) {
  const _id = randomUUID()
  await col.sessions.insertOne({ _id, userId, expiresAt: new Date(Date.now() + SESSION_MS) })
  res.cookie(SESSION_COOKIE, signSession(_id, config.sessionSecret), cookieOptions(config))
}

export async function endSession(col: Collections, config: Config, token: unknown, res: Response) {
  const sid = verifySession(token, config.sessionSecret)
  if (sid) await col.sessions.deleteOne({ _id: sid })
  res.clearCookie(SESSION_COOKIE, { path: '/' })
}

/** Valid cookie + live session row. Sessions past half their life are extended (sliding 30 days). */
export function requireUser(col: Collections, config: Config): RequestHandler {
  return async (req, res, next) => {
    try {
      const sid = verifySession(req.cookies?.[SESSION_COOKIE], config.sessionSecret)
      if (!sid) return next(unauthorized())
      const s = await col.sessions.findOne({ _id: sid, expiresAt: { $gt: new Date() } })
      if (!s) return next(unauthorized())
      if (s.expiresAt.getTime() - Date.now() < SESSION_MS / 2) {
        await col.sessions.updateOne({ _id: sid }, { $set: { expiresAt: new Date(Date.now() + SESSION_MS) } })
        res.cookie(SESSION_COOKIE, signSession(sid, config.sessionSecret), cookieOptions(config))
      }
      res.locals.userId = s.userId
      next()
    } catch (e) { next(e) }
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
