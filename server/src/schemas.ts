import { z } from 'zod'

const str = (max: number) => z.string().max(max)
const id = z.string().min(1).max(100)

export const McqWarning = z.enum(['no-answer', 'multiple-marked', 'answer-conflict', 'too-few-options', 'empty-question'])
export const CardWarning = z.enum(['no-separator', 'empty-side'])
export const DeckType = z.enum(['mcq', 'flashcard'])

export const ParsedQuestion = z.object({
  text: str(20_000),
  options: z.array(str(5_000)).max(10),
  correctIndex: z.number().int().min(0).max(9).nullable(),
  warnings: z.array(McqWarning).max(10),
})
export const ParsedCard = z.object({ front: str(5_000), back: str(20_000), warnings: z.array(CardWarning).max(10) })

export const Question = ParsedQuestion.extend({ id, deckId: id, order: z.number().int().min(0) })
export const Card = ParsedCard.extend({ id, deckId: id, order: z.number().int().min(0), known: z.boolean() })
export const Deck = z.object({
  id, name: str(200), type: DeckType, createdAt: z.number(), updatedAt: z.number(), sourceFileName: str(500).nullable(),
})
export const AttemptInput = z.object({
  deckId: id, date: z.number(), score: z.number().int().min(0), total: z.number().int().min(0), wrongQuestionIds: z.array(id).max(10_000),
})
export const Attempt = AttemptInput.extend({ id })

export const CreateDeck = z.object({
  name: str(200),
  type: DeckType,
  sourceFileName: str(500).nullable(),
  questions: z.array(ParsedQuestion).max(5_000).optional(),
  cards: z.array(ParsedCard).max(10_000).optional(),
}).refine((d) => (d.type === 'mcq' ? !d.cards?.length : !d.questions?.length), { message: 'Mục không khớp loại bộ.' })
