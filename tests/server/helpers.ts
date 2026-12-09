import type { AddressInfo } from 'node:net'
import type { Server } from 'node:http'
import { MongoMemoryServer } from 'mongodb-memory-server'
import { MongoClient } from 'mongodb'
import supertest from 'supertest'
import { createApp } from '../../server/src/app'
import { collections, ensureIndexes, type Collections } from '../../server/src/db'
import { loadConfig, type Config } from '../../server/src/config'
import type { AiScanner } from '../../server/src/ai/types'

export interface TestServer {
  app: ReturnType<typeof createApp>
  col: Collections
  config: Config
  url: string
  agent(): ReturnType<typeof supertest.agent>
  close(): Promise<void>
}

const noAi: AiScanner = { scan: async () => { throw new Error('no ai in this test') } }

export async function startTestServer(opts: { ai?: AiScanner; config?: Partial<Config> } = {}): Promise<TestServer> {
  const mongo = await MongoMemoryServer.create()
  const client = await new MongoClient(mongo.getUri()).connect()
  const col = collections(client.db('test'))
  await ensureIndexes(col)
  const config = { ...loadConfig({ MONGODB_URI: mongo.getUri(), SESSION_SECRET: 'test-secret-test-secret' }), registerPerIpDaily: 1000, ...opts.config }
  const app = createApp({ col, config, ai: opts.ai ?? noAi })
  const server: Server = await new Promise((r) => { const s = app.listen(0, () => r(s)) })
  const url = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  return {
    app, col, config, url,
    agent: () => supertest.agent(server),
    close: async () => {
      server.closeAllConnections?.()
      await new Promise((r) => server.close(r))
      await client.close()
      await mongo.stop()
    },
  }
}
