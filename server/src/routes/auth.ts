import { randomUUID } from 'node:crypto'
import { Router, type Response } from 'express'
import bcrypt from 'bcryptjs'
import { z } from 'zod'
import type { AppDeps } from '../app'
import { HttpError, vnDay } from '../http'
import { SESSION_COOKIE, endSession, rateCount, rateHit, requireUser, startSession, toUser, unauthorized } from '../auth'

const RE_USERNAME = /^[a-z0-9._-]{3,32}$/
const LOGIN_WINDOW = 15 * 60_000
const LOGIN_MAX_FAILS = 10

const RegisterBody = z.object({ username: z.string(), displayName: z.string(), password: z.string() })
const LoginBody = z.object({ username: z.string(), password: z.string() })

export function authRoutes({ col, config }: AppDeps): Router {
  const r = Router()
  const setSession = (res: Response, userId: string) => startSession(col, config, res, userId)

  r.post('/register', async (req, res) => {
    const b = RegisterBody.parse(req.body)
    const username = b.username.trim().toLowerCase()
    const displayName = b.displayName.trim()
    if (!RE_USERNAME.test(username)) throw new HttpError(400, 'invalid-username', 'Tên đăng nhập 3–32 ký tự, chỉ gồm chữ không dấu, số và . _ -')
    if (b.password.length < 6) throw new HttpError(400, 'weak-password', 'Mật khẩu cần ít nhất 6 ký tự.')
    if (!displayName || displayName.length > 40) throw new HttpError(400, 'invalid-input', 'Tên hiển thị cần 1–40 ký tự.')
    // Count first (atomic $inc), so parallel signups cannot all slip under the limit.
    const ipKey = `reg:${req.ip}:${vnDay()}`
    if ((await rateHit(col.rateLimits, ipKey, 86400_000)) > config.registerPerIpDaily) {
      throw new HttpError(429, 'too-many-accounts', 'Đã tạo quá nhiều tài khoản hôm nay từ mạng này.')
    }
    const giveBack = () => col.rateLimits.updateOne({ _id: ipKey, count: { $gt: 0 } }, { $inc: { count: -1 } })
    const doc = { _id: randomUUID(), username, displayName, passwordHash: await bcrypt.hash(b.password, 10), onboarded: false, createdAt: Date.now() }
    try {
      await col.users.insertOne(doc)
    } catch (e) {
      await giveBack()
      if ((e as { code?: number }).code === 11000) throw new HttpError(409, 'username-taken', 'Tên đăng nhập đã có người dùng.')
      throw e
    }
    await setSession(res, doc._id)
    res.json({ user: toUser(doc) })
  })

  r.post('/login', async (req, res) => {
    const b = LoginBody.parse(req.body)
    const username = b.username.trim().toLowerCase()
    const key = `login:${req.ip}:${username}`
    if ((await rateCount(col.rateLimits, key)) >= LOGIN_MAX_FAILS) {
      throw new HttpError(429, 'too-many-attempts', 'Thử sai quá nhiều lần, hãy đợi 15 phút.')
    }
    const u = await col.users.findOne({ username })
    if (!u || !(await bcrypt.compare(b.password, u.passwordHash))) {
      await rateHit(col.rateLimits, key, LOGIN_WINDOW)
      throw new HttpError(401, 'wrong-credentials', 'Sai tên đăng nhập hoặc mật khẩu.')
    }
    await setSession(res, u._id)
    res.json({ user: toUser(u) })
  })

  r.post('/logout', async (req, res) => {
    await endSession(col, config, req.cookies?.[SESSION_COOKIE], res)
    res.json({ ok: true })
  })

  const auth = requireUser(col, config)
  r.get('/me', auth, async (_req, res) => {
    const u = await col.users.findOne({ _id: res.locals.userId })
    if (!u) throw unauthorized()
    res.json({ user: toUser(u) })
  })

  r.post('/onboarded', auth, async (_req, res) => {
    const u = await col.users.findOneAndUpdate({ _id: res.locals.userId }, { $set: { onboarded: true } }, { returnDocument: 'after' })
    if (!u) throw unauthorized()
    res.json({ user: toUser(u) })
  })

  return r
}
