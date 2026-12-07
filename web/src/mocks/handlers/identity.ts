import type { HandlerSeed, Me, PersistedIdentityState, SeedAccount } from './types'

export const IDENTITY_STORAGE_KEY = 'sunshine:msw:identity'

function isSeedAccount(value: unknown): value is SeedAccount {
  if (typeof value !== 'object' || value === null) return false
  const record = value as Record<string, unknown>
  return (
    typeof record.id === 'number' &&
    typeof record.username === 'string' &&
    typeof record.password === 'string' &&
    typeof record.realNameVerified === 'boolean'
  )
}

export function loadIdentityState(seed?: HandlerSeed): PersistedIdentityState {
  const fallback: PersistedIdentityState = {
    activeUsername: seed?.initialUsername !== undefined ? seed.initialUsername : 'demo',
    accounts: [{ id: 1, username: 'demo', password: '12345678', realNameVerified: false }],
  }
  if (!seed?.storage) return fallback

  try {
    const raw = seed.storage.getItem(IDENTITY_STORAGE_KEY)
    if (!raw) return fallback
    const parsed = JSON.parse(raw) as unknown
    if (typeof parsed !== 'object' || parsed === null) return fallback
    const record = parsed as Record<string, unknown>
    if (
      (record.activeUsername !== null && typeof record.activeUsername !== 'string') ||
      !Array.isArray(record.accounts) ||
      record.accounts.length === 0 ||
      !record.accounts.every(isSeedAccount)
    ) {
      return fallback
    }
    return {
      activeUsername: record.activeUsername,
      accounts: record.accounts.map((account) => ({ ...account })),
    }
  } catch {
    return fallback
  }
}

export function toMe(account: SeedAccount): Me {
  if (account.realNameVerified) {
    return {
      id: account.id,
      username: account.username,
      realNameVerified: true,
      realName: account.realName ?? null,
      idNumberTail: account.idNumberTail ?? null,
    }
  }
  return {
    id: account.id,
    username: account.username,
    realNameVerified: false,
  }
}
