import { loadConfig } from './config'
import { connectDb } from './db'
import { createApp } from './app'
import type { AiScanner } from './ai/types'

const config = loadConfig()
const { col } = await connectDb(config.mongoUri, config.mongoDb)
const ai: AiScanner = { scan: async () => { throw new Error('AI chưa được cấu hình') } }
createApp({ col, config, ai }).listen(config.port, () => console.log(`QuizzFree API on :${config.port}`))
