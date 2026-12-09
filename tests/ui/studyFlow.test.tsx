import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderApp, loggedIn } from './util'
import * as repo from '../../src/data/repo'

beforeEach(async () => {
  localStorage.clear()
  const u = await loggedIn()
  repo.setActiveUser(u.id)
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

test('I7: storage full → result still shown and a visible error banner', async () => {
  const d = await oneQuestionDeck()
  const { user } = renderApp(`/deck/${d.id}`)
  await user.click(await screen.findByRole('button', { name: 'Bắt đầu' }))
  await user.click(await screen.findByRole('button', { name: /Hà Nội/ }))
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  try {
    await user.click(screen.getByRole('button', { name: 'Xem kết quả' }))
    expect(await screen.findByText('1/1')).toBeInTheDocument()
    expect(await screen.findByRole('alert')).toHaveTextContent('Bộ nhớ trình duyệt đã đầy')
  } finally { spy.mockRestore() }
})

test('I7: storage full while editing a deck → visible error banner', async () => {
  const d = await oneQuestionDeck()
  const { user } = renderApp(`/deck/${d.id}`)
  const input = await screen.findByLabelText('Nội dung câu 1')
  const spy = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('full', 'QuotaExceededError') })
  try {
    await user.type(input, '!')
    expect(await screen.findByRole('alert')).toHaveTextContent('Bộ nhớ trình duyệt đã đầy')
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
