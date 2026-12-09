// Local e2e only: in-memory MongoDB and a fake AI scanner. Never used in production.
import { MongoMemoryServer } from 'mongodb-memory-server'
import { MongoClient } from 'mongodb'
import { createApp } from './app'
import { collections, ensureIndexes } from './db'
import { loadConfig } from './config'
import type { AiScanner } from './ai/types'

const mongo = await MongoMemoryServer.create()
const client = await new MongoClient(mongo.getUri()).connect()
const col = collections(client.db('dev'))
await ensureIndexes(col)
const config = loadConfig({ ...process.env, MONGODB_URI: mongo.getUri(), SESSION_SECRET: 'dev-fake-secret-dev-fake-secret' })
const ai: AiScanner = {
  scan: async ({ mode, part }) => {
    await new Promise((r) => setTimeout(r, 300))
    const src = 'text' in part ? part.text.split('\n').length + ' dòng' : 'file'
    return mode === 'mcq'
      ? { questions: [{ text: `Câu AI (${src})`, options: ['Đúng', 'Sai'], correctIndex: 0 }] }
      : { cards: [{ front: 'dog', back: `con chó (${src})` }] }
  },
}
createApp({ col, config, ai }).listen(config.port, () => console.log(`QuizzFree DEV-FAKE API on :${config.port}`))
