import { MemoryBackend, MemoryServer } from './memoryBackend'
import { backendContract } from './backendContract'

const server = new MemoryServer()
backendContract('MemoryBackend (test fake)', async () => new MemoryBackend(server))
