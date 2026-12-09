import type { BackupFile } from '../types'
import { backend } from './backend'

export type { BackupFile } from '../types'

export const exportBackup = (): Promise<BackupFile> => backend().exportBackup()
export const importBackup = (data: unknown, mode: 'merge' | 'replace'): Promise<{ decks: number }> => backend().importBackup(data, mode)
