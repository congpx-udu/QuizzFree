import { test, expect } from 'vitest'
test('DOMParser available', () => { expect(typeof DOMParser).toBe('function') })
