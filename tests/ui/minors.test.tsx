import { afterEach, beforeEach, expect, test, vi } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { renderApp, loggedIn } from './util'
import { ApiError, backend } from '../../src/data/backend'
import { HttpBackend } from '../../src/data/httpBackend'
import type { MemoryBackend } from '../memoryBackend'

beforeEach(() => sessionStorage.clear())
afterEach(cleanup)

test('session expires on the review screen → after logging in again the edited draft is back', async () => {
  await loggedIn()
  const { user } = renderApp('/import')
  await user.click(await screen.findByRole('button', { name: /Thẻ ghi nhớ/ }))
  await user.click(screen.getByRole('tab', { name: 'Dán chữ' }))
  await user.type(screen.getByLabelText('Danh sách từ'), 'apple: quả táo{enter}dog: con chó')
  await user.click(screen.getByRole('button', { name: 'Tách thẻ' }))
  const name = await screen.findByLabelText('Tên bộ')
  await user.clear(name); await user.type(name, 'Bộ đã sửa')
  ;(backend() as MemoryBackend).expireSession()
  await user.click(screen.getByRole('button', { name: 'Lưu bộ' }))
  expect(await screen.findByText('Phiên đăng nhập đã hết, hãy đăng nhập lại.')).toBeInTheDocument()
  await user.type(screen.getByLabelText('Tên đăng nhập'), 'tester')
  await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau1')
  await user.click(screen.getByRole('button', { name: 'Đăng nhập' }))
  expect(await screen.findByDisplayValue('Bộ đã sửa')).toBeInTheDocument()
  expect(screen.getByText('2 thẻ · 0 cảnh báo')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Lưu bộ' }))
  expect(await screen.findByRole('heading', { name: 'Bộ đã sửa' })).toBeInTheDocument()
  expect(sessionStorage.length).toBe(0)
})

test('logout while offline still signs out locally, with no unhandled error', async () => {
  await loggedIn()
  vi.spyOn(backend(), 'logout').mockRejectedValue(new ApiError(0, 'network', 'Không kết nối được máy chủ.'))
  const { user } = renderApp('/')
  await user.click(await screen.findByRole('button', { name: 'Tài khoản' }))
  await user.click(screen.getByRole('menuitem', { name: 'Đăng xuất' }))
  expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
})

test('an HTML page where JSON was expected (API address not set up) is a clear error', async () => {
  const fetchImpl = (async () => new Response('<!doctype html><html></html>', { status: 200, headers: { 'content-type': 'text/html' } })) as typeof fetch
  const e = await new HttpBackend('', fetchImpl).listDecks().catch((x) => x)
  expect(e).toBeInstanceOf(ApiError)
  expect(e.code).toBe('bad-response')
  expect(e.message).toBe('Máy chủ trả về dữ liệu không hợp lệ. Có thể địa chỉ API chưa được cấu hình đúng.')
})

test('AI tab: a file with more than 4000 lines is stopped before sending', async () => {
  await loggedIn()
  const server = (backend() as MemoryBackend).server
  const { user } = renderApp('/import')
  await user.click(await screen.findByRole('button', { name: /Thẻ ghi nhớ/ }))
  await user.click(screen.getByRole('tab', { name: 'Quét bằng AI' }))
  const { buildLongDocx } = await import('../fixtures/long')
  await user.upload(screen.getByLabelText('Chọn file'), new File([await buildLongDocx(4001)], 'dai.docx'))
  await user.click(screen.getByRole('button', { name: 'Quét' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('File quá dài (tối đa 4000 dòng), hãy tách nhỏ rồi quét.')
  expect(server.lastAiRequest).toBeNull()
  await waitFor(() => expect(screen.getByText('Còn 5/5 lượt hôm nay')).toBeInTheDocument())
})

test('home: the deck list failing to load shows an error instead of a blank page', async () => {
  await loggedIn()
  vi.spyOn(backend(), 'listDecks').mockRejectedValue(new ApiError(0, 'network', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'))
  renderApp('/')
  expect(await screen.findByRole('alert')).toHaveTextContent('Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.')
})

test('flashcards: cards failing to load shows an error', async () => {
  await loggedIn()
  const d = await backend().createDeck({ name: 'T', type: 'flashcard', sourceFileName: null, cards: [{ front: 'a', back: 'b', warnings: [] }] })
  vi.spyOn(backend(), 'getItems').mockRejectedValue(new ApiError(0, 'network', 'Không kết nối được máy chủ. Kiểm tra mạng rồi thử lại.'))
  renderApp(`/deck/${d.id}/cards`)
  expect(await screen.findByRole('alert')).toHaveTextContent('Không kết nối được máy chủ')
})
