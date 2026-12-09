export interface Config {
  mongoUri: string
  mongoDb: string
  geminiApiKey: string
  sessionSecret: string
  geminiModel: string
  geminiFallbackModel: string
  userDailyLimit: number
  globalDailyLimit: number
  port: number
  frontendOrigin: string
  /** Public URL of this API (Render), used for direct AI scan uploads. Empty = same origin. */
  publicApiUrl: string
  production: boolean
  /** Accounts one IP may create per Vietnam day. */
  registerPerIpDaily: number
  /** Proxy hops in front of the app (Express 'trust proxy'). Vercel rewrite + Render = 2. */
  trustProxy: number
}

type Env = Record<string, string | undefined>

const num = (v: string | undefined, d: number) => (v && Number.isFinite(Number(v)) ? Number(v) : d)

export function loadConfig(env: Env = process.env): Config {
  const missing = ['MONGODB_URI', 'SESSION_SECRET'].filter((k) => !env[k]?.trim())
  if (missing.length) throw new Error(`Thiếu biến môi trường: ${missing.join(', ')}`)
  return {
    mongoUri: env.MONGODB_URI!.trim(),
    mongoDb: env.MONGODB_DB?.trim() || 'quizzfree',
    geminiApiKey: env.GEMINI_API_KEY?.trim() ?? '',
    sessionSecret: env.SESSION_SECRET!.trim(),
    geminiModel: env.GEMINI_MODEL?.trim() || 'gemini-3.8-flash',
    geminiFallbackModel: env.GEMINI_FALLBACK_MODEL?.trim() || 'gemini-3.5-flash-lite',
    userDailyLimit: num(env.AI_USER_DAILY_LIMIT, 5),
    globalDailyLimit: num(env.AI_GLOBAL_DAILY_LIMIT, 30),
    port: num(env.PORT, 8787),
    frontendOrigin: env.FRONTEND_ORIGIN?.trim() || 'http://localhost:5173',
    publicApiUrl: (env.PUBLIC_API_URL?.trim() ?? '').replace(/\/$/, ''),
    production: env.NODE_ENV === 'production',
    registerPerIpDaily: num(env.REGISTER_PER_IP_DAILY, 3),
    trustProxy: num(env.TRUST_PROXY, 1),
  }
}
