import { afterEach, beforeEach, expect, test } from 'vitest'
import { cleanup, screen, waitFor } from '@testing-library/react'
import { renderApp, loggedIn } from './util'
import { demo } from '../demo'
import { buildPdf } from '../fixtures/build'
import { backend } from '../../src/data/backend'
import type { MemoryBackend } from '../memoryBackend'

afterEach(cleanup)
let server: MemoryBackend['server']
beforeEach(async () => {
  await loggedIn()
  server = (backend() as MemoryBackend).server
  server.aiHandler = async (req) => req.mode === 'mcq'
    ? { questions: [{ text: 'Thủ đô?', options: ['Hà Nội', 'Huế'], correctIndex: null, warnings: ['no-answer'] }], notices: ['AI không đọc được đoạn dòng 401–800.'], usedFallback: false }
    : { cards: [{ front: 'chó', back: 'con chó', warnings: [] }], notices: [], usedFallback: true }
})

async function openAiTab(mode: RegExp) {
  const r = renderApp('/import')
  await r.user.click(await screen.findByRole('button', { name: mode }))
  await r.user.click(screen.getByRole('tab', { name: 'Quét bằng AI' }))
  return r
}

test('docx → sends tagged text + prompt → review shows AI notices and warnings', async () => {
  const { user } = await openAiTab(/Trắc nghiệm/)
  expect(await screen.findByText('Còn 5/5 lượt hôm nay')).toBeInTheDocument()
  expect(screen.getByText(/Google Gemini/)).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Đáp án đúng là chữ in đậm hoặc gạch chân' }))
  expect(screen.getByLabelText('Yêu cầu cho AI')).toHaveValue('Đáp án đúng là chữ in đậm hoặc gạch chân')
  await user.upload(screen.getByLabelText('Chọn file'), new File([demo('trac_nghiem_dap_an_gach_chan.docx')], 'de.docx'))
  await user.click(screen.getByRole('button', { name: 'Quét' }))
  expect(await screen.findByText('1 câu · 1 cảnh báo')).toBeInTheDocument()
  expect(screen.getByText('Kết quả do AI tạo, hãy kiểm tra trước khi lưu.')).toBeInTheDocument()
  expect(screen.getByText('AI không đọc được đoạn dòng 401–800.')).toBeInTheDocument()
  expect(screen.getByDisplayValue('de')).toBeInTheDocument()
  const req = server.lastAiRequest!
  expect(req.mode).toBe('mcq')
  expect(req.prompt).toBe('Đáp án đúng là chữ in đậm hoặc gạch chân')
  expect(req.file).toBeUndefined()
  expect(req.text).toContain('[u]')
})

test('image → sent as a file; fallback model notice', async () => {
  const { user } = await openAiTab(/Thẻ ghi nhớ/)
  await user.upload(screen.getByLabelText('Chọn file'), new File([new Uint8Array([1, 2, 3])], 'anh.png', { type: 'image/png' }))
  await user.click(screen.getByRole('button', { name: 'Quét' }))
  expect(await screen.findByText('Đã quét bằng bản Lite, hãy kiểm tra kỹ hơn.')).toBeInTheDocument()
  expect(server.lastAiRequest!.file?.name).toBe('anh.png')
  expect(server.lastAiRequest!.text).toBeUndefined()
})

test('PDF: "Đọc như ảnh" sends the file; a PDF without text is sent as a file automatically', async () => {
  const { user } = await openAiTab(/Trắc nghiệm/)
  const pdf = new File([demo('trac_nghiem_dap_an_in_dam.pdf')], 'de.pdf', { type: 'application/pdf' })
  await user.upload(screen.getByLabelText('Chọn file'), pdf)
  await user.click(screen.getByRole('switch', { name: 'Đọc như ảnh' }))
  await user.click(screen.getByRole('button', { name: 'Quét' }))
  await screen.findByText('1 câu · 1 cảnh báo')
  expect(server.lastAiRequest!.file?.name).toBe('de.pdf')
  cleanup()

  const r2 = await openAiTab(/Trắc nghiệm/)
  await r2.user.upload(screen.getByLabelText('Chọn file'), new File([await buildPdf('noText')], 'scan.pdf', { type: 'application/pdf' }))
  await r2.user.click(screen.getByRole('button', { name: 'Quét' }))
  await screen.findByText('1 câu · 1 cảnh báo')
  expect(server.lastAiRequest!.file?.name).toBe('scan.pdf')
})

test('no scans left → button disabled and count shown', async () => {
  server.quota.used = 5
  await openAiTab(/Trắc nghiệm/)
  expect(await screen.findByText('Còn 0/5 lượt hôm nay')).toBeInTheDocument()
  expect(screen.getByRole('button', { name: 'Quét' })).toBeDisabled()
})

test('cancel aborts the scan and stays on the page; errors are shown', async () => {
  let aborted = false
  server.aiHandler = (_req, signal) => new Promise((_, rej) => signal?.addEventListener('abort', () => { aborted = true; rej(new DOMException('x', 'AbortError')) }))
  const { user } = await openAiTab(/Thẻ ghi nhớ/)
  await user.upload(screen.getByLabelText('Chọn file'), new File([new Uint8Array([1])], 'a.png', { type: 'image/png' }))
  await user.click(screen.getByRole('button', { name: 'Quét' }))
  expect(await screen.findByText('Đang quét…')).toBeInTheDocument()
  await user.click(screen.getByRole('button', { name: 'Hủy' }))
  await waitFor(() => expect(aborted).toBe(true))
  expect(await screen.findByRole('button', { name: 'Quét' })).toBeEnabled()
  expect(screen.queryByRole('alert')).not.toBeInTheDocument()

  server.aiHandler = async () => { throw new (await import('../../src/data/backend')).ApiError(502, 'ai-failed', 'AI đang lỗi, thử lại sau.') }
  await user.click(screen.getByRole('button', { name: 'Quét' }))
  expect(await screen.findByRole('alert')).toHaveTextContent('AI đang lỗi, thử lại sau.')
})

test('a PDF without text in the normal file tab suggests the AI scan', async () => {
  const { user } = renderApp('/import')
  await user.click(await screen.findByRole('button', { name: /Trắc nghiệm/ }))
  await user.upload(screen.getByLabelText('Chọn file'), new File([await buildPdf('noText')], 'scan.pdf'))
  expect(await screen.findByRole('alert')).toHaveTextContent('Quét bằng AI')
})
