import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderApp, loggedIn } from './util'
import * as repo from '../../src/data/repo'
import { ApiError, backend } from '../../src/data/backend'
import type { MemoryBackend } from '../memoryBackend'

beforeEach(async () => {
  localStorage.clear()
  await loggedIn()
})
afterEach(cleanup)

test('quiz: wrong then right → result 1/2 → retry wrong has 1 question', async () => {
  const d = await repo.createDeck({
    name: 'Quiz', type: 'mcq', sourceFileName: null,
    questions: [
      { text: 'Một cộng một?', options: ['1', '2'], correctIndex: 1, warnings: [] },
      { text: 'Hai cộng hai?', options: ['4', '5'], correctIndex: 0, warnings: [] },
    ],
  })
  const { user } = renderApp(`/deck/${d.id}`)
  await user.click(await screen.findByLabelText('Xáo câu hỏi'))
  await user.click(screen.getByLabelText('Xáo đáp án'))
  await user.click(screen.getByRole('button', { name: 'Bắt đầu' }))
  expect(await screen.findByText('Một cộng một?')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /^A\s*1$/ }))
  expect(await screen.findByText('Sai rồi')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Tiếp' }))
  await user.click(await screen.findByRole('button', { name: /^A\s*4$/ }))
  expect(await screen.findByText('Đúng rồi!')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Xem kết quả' }))
  expect(await screen.findByText('1/2')).toBeInTheDocument()
  expect(screen.getByText('Một cộng một?')).toBeInTheDocument()
  expect((await repo.listDecks())[0].lastScore).toEqual({ score: 1, total: 2 })
  await user.click(screen.getByRole('button', { name: 'Làm lại câu sai' }))
  expect(await screen.findByText('Câu 1/1')).toBeInTheDocument()
})

test('flashcards: flip, mark, review unknown', async () => {
  const d = await repo.createDeck({
    name: 'Thẻ', type: 'flashcard', sourceFileName: null,
    cards: [{ front: 'apple', back: 'quả táo', warnings: [] }, { front: 'dog', back: 'con chó', warnings: [] }],
  })
  const { user } = renderApp(`/deck/${d.id}`)
  await user.click(await screen.findByLabelText('Xáo thẻ'))
  await user.click(screen.getByRole('button', { name: 'Lật thẻ' }))
  await user.click(await screen.findByRole('button', { name: /apple/ }))
  expect(await screen.findByText('quả táo')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Đã thuộc' }))
  await user.click(await screen.findByRole('button', { name: 'Chưa thuộc' }))
  expect(await screen.findByRole('button', { name: 'Ôn lại thẻ chưa thuộc (1)' })).toBeInTheDocument()
})

test('flashcard deck quiz: show word, pick meaning, retry wrong', async () => {
  const d = await repo.createDeck({
    name: 'Từ vựng', type: 'flashcard', sourceFileName: null,
    cards: [{ front: 'apple', back: 'quả táo', warnings: [] }, { front: 'dog', back: 'con chó', warnings: [] }],
  })
  const { user } = renderApp(`/deck/${d.id}`)
  await user.click(await screen.findByLabelText('Xáo thẻ'))
  await user.click(screen.getByRole('button', { name: 'Làm bài' }))
  expect(await screen.findByText('apple')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /con chó/ }))
  expect(await screen.findByText('Sai rồi')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Tiếp' }))
  expect(await screen.findByText('dog')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: /con chó/ }))
  await user.click(screen.getByRole('button', { name: 'Xem kết quả' }))
  expect(await screen.findByText('1/2')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Làm lại câu sai' }))
  expect(await screen.findByText('Câu 1/1')).toBeInTheDocument()
  expect(screen.getByText('apple')).toBeInTheDocument()
})

async function oneQuestionDeck() {
  return repo.createDeck({
    name: 'Một câu', type: 'mcq', sourceFileName: null,
    questions: [{ text: 'Thủ đô của Việt Nam?', options: ['Hà Nội', 'Huế', 'Đà Nẵng', 'Cần Thơ'], correctIndex: 0, warnings: [] }],
  })
}

async function startWithOnly(kindLabel: string) {
  const d = await oneQuestionDeck()
  const r = renderApp(`/deck/${d.id}`)
  await r.user.click(await r.findByRole('button', { name: 'Trắc nghiệm', pressed: true }))
  await r.user.click(r.getByRole('button', { name: kindLabel, pressed: false }))
  await r.user.click(r.getByRole('button', { name: 'Bắt đầu' }))
  return r
}

test('kind: type the answer (no diacritics → correct with hint)', async () => {
  const { user } = await startWithOnly('Điền đáp án')
  await user.type(await screen.findByLabelText('Nhập đáp án'), 'ha noi{enter}')
  expect(await screen.findByText('Đúng rồi!')).toBeInTheDocument()
  expect(screen.getByText(/Chú ý dấu/)).toBeInTheDocument()
})

test('kind: select from dropdown', async () => {
  const { user } = await startWithOnly('Chọn trong danh sách')
  await user.selectOptions(await screen.findByLabelText('Chọn đáp án'), 'Huế')
  await user.click(screen.getByRole('button', { name: 'Kiểm tra' }))
  expect(await screen.findByText('Sai rồi')).toBeInTheDocument()
  expect(screen.getByText('Hà Nội')).toBeInTheDocument()
})

test('kind: true/false', async () => {
  const { user } = await startWithOnly('Đúng / Sai')
  const shown = await screen.findByTestId('candidate')
  const isRight = shown.textContent === 'Hà Nội'
  await user.click(screen.getByRole('button', { name: isRight ? 'Đúng' : 'Sai' }))
  expect(await screen.findByText('Đúng rồi!')).toBeInTheDocument()
})

test('cannot start with no kind selected', async () => {
  const d = await oneQuestionDeck()
  const { user } = renderApp(`/deck/${d.id}`)
  await user.click(await screen.findByRole('button', { name: 'Trắc nghiệm', pressed: true }))
  expect(screen.getByRole('button', { name: 'Bắt đầu' })).toBeDisabled()
})

import { vi } from 'vitest'

const offline = () => new ApiError(0, 'network', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')

test('I7: saving the attempt fails (server unreachable) → result still shown and a visible error banner', async () => {
  const d = await oneQuestionDeck()
  const { user } = renderApp(`/deck/${d.id}`)
  await user.click(await screen.findByRole('button', { name: 'Bắt đầu' }))
  await user.click(await screen.findByRole('button', { name: /Hà Nội/ }))
  const spy = vi.spyOn(backend(), 'saveAttempt').mockRejectedValue(offline())
  try {
    await user.click(screen.getByRole('button', { name: 'Xem kết quả' }))
    expect(await screen.findByText('1/1')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Không kết nối được máy chủ')
  } finally { spy.mockRestore() }
})

test('I7: saving an edit fails (server unreachable) → visible error banner', async () => {
  const d = await oneQuestionDeck()
  const { user } = renderApp(`/deck/${d.id}`)
  const input = await screen.findByLabelText('Nội dung câu 1')
  const spy = vi.spyOn(backend(), 'upsertQuestion').mockRejectedValue(offline())
  try {
    await user.type(input, '!')
    expect(await screen.findByRole('alert')).toHaveTextContent('Không kết nối được máy chủ')
  } finally { spy.mockRestore() }
})

test('deck page has visible ways back to the home screen', async () => {
  const d = await oneQuestionDeck()
  const { user } = renderApp(`/deck/${d.id}`)
  await user.click(await screen.findByRole('link', { name: 'Tất cả bộ' }))
  expect(await screen.findByText('Hôm nay ôn gì?')).toBeInTheDocument()
  await user.click(screen.getByRole('link', { name: /Một câu/ }))
  await user.click(await screen.findByRole('link', { name: 'Trang chủ' }))
  expect(await screen.findByText('Hôm nay ôn gì?')).toBeInTheDocument()
})

test('session expires mid-use → back to login with a notice', async () => {
  const d = await oneQuestionDeck()
  const { user } = renderApp(`/deck/${d.id}`)
  await screen.findByRole('button', { name: 'Bắt đầu' })
  ;(backend() as MemoryBackend).expireSession()
  await user.click(screen.getByRole('link', { name: 'Tất cả bộ' }))
  expect(await screen.findByText('Phiên đăng nhập đã hết, hãy đăng nhập lại.')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Đăng nhập' })).toBeInTheDocument()
})
