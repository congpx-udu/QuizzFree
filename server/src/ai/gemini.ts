import { ApiError, GoogleGenAI, type Part } from '@google/genai'
import { responseSchema, systemPrompt, userPrompt } from './prompt'
import { AiQuotaError, type AiScanner } from './types'

/** Gemini API (Google AI Studio key). Returns parsed JSON; maps quota/overload errors to AiQuotaError. */
export function createGeminiScanner(apiKey: string): AiScanner {
  const ai = new GoogleGenAI({ apiKey })
  return {
    async scan({ mode, prompt, part }, { model, signal }) {
      const content: Part = 'text' in part
        ? { text: part.text }
        : { inlineData: { mimeType: part.file.mime, data: part.file.data.toString('base64') } }
      let text: string | undefined
      try {
        const res = await ai.models.generateContent({
          model,
          contents: [{ role: 'user', parts: [{ text: userPrompt(prompt) }, content] }],
          config: {
            systemInstruction: systemPrompt(mode),
            responseMimeType: 'application/json',
            responseJsonSchema: responseSchema(mode),
            abortSignal: signal,
          },
        })
        text = res.text
      } catch (e) {
        if (e instanceof ApiError && (e.status === 429 || e.status === 503)) throw new AiQuotaError(e.message)
        throw e
      }
      if (!text) throw new Error('Gemini returned no text')
      return JSON.parse(text)
    },
  }
}
