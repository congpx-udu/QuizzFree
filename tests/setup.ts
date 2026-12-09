import '@testing-library/jest-dom/vitest'
import { beforeEach } from 'vitest'
import { setBackend } from '../src/data/backend'
import { MemoryBackend } from './memoryBackend'

beforeEach(() => { setBackend(new MemoryBackend()) })
