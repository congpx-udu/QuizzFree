import { loadConfig } from './config'
import { connectDb } from './db'
import { createApp } from './app'
import type { AiScanner } from './ai/types'
import { createGeminiScanner } from './ai/gemini'

const config = loadConfig()
const { col } = await connectDb(config.mongoUri, config.mongoDb)
const ai: AiScanner = config.geminiApiKey
  ? createGeminiScanner(config.geminiApiKey)
  : { scan: async () => { throw new Error('GEMINI_API_KEY is not set') } }
createApp({ col, config, ai }).listen(config.port, () => console.log(`QuizzFree API on :${config.port}`))
