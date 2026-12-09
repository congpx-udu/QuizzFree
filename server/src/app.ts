import express from 'express'
import cookieParser from 'cookie-parser'
import type { Config } from './config'
import type { Collections } from './db'
import type { AiScanner } from './ai/types'
import { errorHandler, notFound } from './http'
import { authRoutes } from './routes/auth'
import { deckRoutes } from './routes/decks'
import { backupRoutes } from './routes/backup'
import { aiRoutes } from './routes/ai'

export interface AppDeps { col: Collections; config: Config; ai: AiScanner }

export function createApp(deps: AppDeps): express.Express {
  const app = express()
  app.set('trust proxy', deps.config.trustProxy)
  app.disable('x-powered-by')
  const api = express.Router()
  const jsonSmall = express.json({ limit: '5mb' })
  const jsonBackup = express.json({ limit: '60mb' })
  api.use((req, res, next) => (req.path === '/backup' ? jsonBackup : jsonSmall)(req, res, next))
  api.use(cookieParser())
  api.get('/health', (_req, res) => { res.json({ ok: true }) })
  api.use('/auth', authRoutes(deps))
  api.use('/backup', backupRoutes(deps))
  api.use('/ai', aiRoutes(deps))
  api.use(deckRoutes(deps))
  api.use(() => { throw notFound() })
  app.use('/api', api)
  app.use(errorHandler)
  return app
}
