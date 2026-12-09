export interface Span { text: string; bold: boolean; underline: boolean; color: string | null; highlight: boolean }
export interface Line { spans: Span[]; list?: { label: string } }
export type McqWarning = 'no-answer' | 'multiple-marked' | 'answer-conflict' | 'too-few-options' | 'empty-question'
export type CardWarning = 'no-separator' | 'empty-side'
export interface ParsedQuestion { text: string; options: string[]; correctIndex: number | null; warnings: McqWarning[] }
export interface ParsedCard { front: string; back: string; warnings: CardWarning[] }
export interface Deck { id: string; name: string; type: 'mcq' | 'flashcard'; createdAt: number; updatedAt: number; sourceFileName: string | null }
export interface Question extends ParsedQuestion { id: string; deckId: string; order: number }
export interface Card { id: string; deckId: string; order: number; front: string; back: string; known: boolean; warnings: CardWarning[] }
export interface Attempt { id: string; deckId: string; date: number; score: number; total: number; wrongQuestionIds: string[] }

export interface User { id: string; username: string; displayName: string; createdAt: number; onboarded: boolean }

export interface DeckSummary extends Deck {
  itemCount: number
  knownCount: number
  unresolvedCount: number
  lastScore: { score: number; total: number } | null
}

export interface BackupFile { app: 'QuizzFree'; version: 1; exportedAt: number; decks: Deck[]; questions: Question[]; cards: Card[]; attempts: Attempt[] }
