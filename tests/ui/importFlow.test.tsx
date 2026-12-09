import { afterEach, beforeEach, describe, expect, test } from 'vitest'
import { cleanup, screen } from '@testing-library/react'
import { renderApp, loggedIn } from './util'
import { demo } from '../demo'

beforeEach(() => localStorage.clear())
afterEach(cleanup)

describe('auth + onboarding', () => {
  test('guest is sent to login', async () => {
    renderApp('/')
    expect(await screen.findByRole('heading', { name: 'Đăng nhập' })).toBeInTheDocument()
  })

  test('register → onboarding on first login → skip → empty home', async () => {
    const { user } = renderApp('/register')
    await user.type(await screen.findByLabelText('Tên hiển thị'), 'Lan')
    await user.type(screen.getByLabelText('Tên đăng nhập'), 'lan')
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau1')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'matkhau1')
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await screen.findByText('Xin chào, Lan!')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Bỏ qua' }))
    expect(await screen.findByText('Chưa có bộ nào')).toBeInTheDocument()
  })

  test('register shows password mismatch', async () => {
    const { user } = renderApp('/register')
    await user.type(await screen.findByLabelText('Tên đăng nhập'), 'lan')
    await user.type(screen.getByLabelText('Mật khẩu'), 'matkhau1')
    await user.type(screen.getByLabelText('Nhập lại mật khẩu'), 'khac123')
    await user.click(screen.getByRole('button', { name: 'Tạo tài khoản' }))
    expect(await screen.findByText('Mật khẩu nhập lại không khớp.')).toBeInTheDocument()
  })
})

describe('import', () => {
  test('paste flashcards → review with warning → save', async () => {
    await loggedIn()
    const { user } = renderApp('/import')
    await user.click(await screen.findByRole('button', { name: /Thẻ ghi nhớ/ }))
    await user.click(screen.getByRole('tab', { name: 'Dán chữ' }))
    await user.type(screen.getByLabelText('Danh sách từ'), 'apple: quả táo{enter}hello')
    await user.click(screen.getByRole('button', { name: 'Tách thẻ' }))
    expect(await screen.findByText('2 thẻ · 1 cảnh báo')).toBeInTheDocument()
    expect(screen.getByText('Thiếu dấu :')).toBeInTheDocument()
    await user.click(screen.getByLabelText('Chỉ xem mục có cảnh báo'))
    expect(screen.queryByDisplayValue('apple')).not.toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lưu bộ' }))
    expect(await screen.findByRole('heading', { name: 'Bộ thẻ mới' })).toBeInTheDocument()
  })

  test('unsupported file shows Vietnamese error', async () => {
    await loggedIn()
    const { user } = renderApp('/import')
    await user.click(await screen.findByRole('button', { name: /Trắc nghiệm/ }))
    await user.upload(screen.getByLabelText('Chọn file'), new File(['x'], 'a.txt'))
    expect(await screen.findByText('Chỉ hỗ trợ file Word (.docx) và PDF (.pdf).')).toBeInTheDocument()
  })

  test('demo docx → 10 questions, no warnings → saved deck', async () => {
    await loggedIn()
    const { user } = renderApp('/import')
    await user.click(await screen.findByRole('button', { name: /Trắc nghiệm/ }))
    await user.upload(screen.getByLabelText('Chọn file'), new File([demo('trac_nghiem_dap_an_gach_chan.docx')], 'trac_nghiem_dap_an_gach_chan.docx'))
    expect(await screen.findByText('10 câu · 0 cảnh báo')).toBeInTheDocument()
    await user.click(screen.getByRole('button', { name: 'Lưu bộ' }))
    expect(await screen.findByRole('heading', { name: 'trac_nghiem_dap_an_gach_chan' })).toBeInTheDocument()
    expect(screen.getByText('10 câu')).toBeInTheDocument()
  })
})
