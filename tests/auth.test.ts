import { beforeEach, describe, expect, test } from 'vitest'
import { AuthError, currentUser, login, logout, markOnboarded, register } from '../src/auth/auth'

beforeEach(() => localStorage.clear())

const err = async (p: Promise<unknown>) => { try { await p; return 'ok' } catch (e) { return e instanceof AuthError ? e.code : String(e) } }

describe('auth', () => {
  test('register logs in; logout; login with right/wrong password', async () => {
    const u = await register({ username: 'Lan.Nguyen', displayName: 'Lan', password: 'matkhau1' })
    expect(u).toMatchObject({ username: 'lan.nguyen', displayName: 'Lan', onboarded: false })
    expect(currentUser()?.id).toBe(u.id)
    logout()
    expect(currentUser()).toBeNull()
    expect(await err(login('lan.nguyen', 'sai-mat-khau'))).toBe('wrong-credentials')
    expect(await err(login('khong-co', 'matkhau1'))).toBe('wrong-credentials')
    expect((await login('LAN.NGUYEN', 'matkhau1')).id).toBe(u.id)
  })
  test('username taken (case-insensitive)', async () => {
    await register({ username: 'lan', displayName: 'Lan', password: 'matkhau1' })
    expect(await err(register({ username: 'LAN', displayName: 'X', password: 'matkhau1' }))).toBe('username-taken')
  })
  test.each(['ab', 'có dấu', 'a b c', 'x'.repeat(33)])('invalid username %s', async (name) => {
    expect(await err(register({ username: name, displayName: 'X', password: 'matkhau1' }))).toBe('invalid-username')
  })
  test('weak password', async () => {
    expect(await err(register({ username: 'lan', displayName: 'Lan', password: '12345' }))).toBe('weak-password')
  })
  test('plain password never stored', async () => {
    await register({ username: 'lan', displayName: 'Lan', password: 'bi-mat-123' })
    const all = Object.keys(localStorage).map((k) => localStorage.getItem(k)).join('')
    expect(all).not.toContain('bi-mat-123')
  })
  test('markOnboarded persists', async () => {
    const u = await register({ username: 'lan', displayName: 'Lan', password: 'matkhau1' })
    markOnboarded(u.id)
    expect(currentUser()?.onboarded).toBe(true)
  })
})
