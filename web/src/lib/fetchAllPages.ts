export const MAX_CONTRACT_PAGE_SIZE = 50

export interface PageSlice<T> {
  readonly items: readonly T[]
  readonly page: number
  readonly size: number
  readonly total: number
}

export async function fetchAllPages<T>(
  loadPage: (page: number, size: number, signal?: AbortSignal) => Promise<PageSlice<T>>,
  signal?: AbortSignal,
): Promise<T[]> {
  const first = await loadPage(1, MAX_CONTRACT_PAGE_SIZE, signal)
  const items = [...first.items]
  const size = first.size > 0 ? first.size : MAX_CONTRACT_PAGE_SIZE
  let page = first.page

  while (items.length < first.total) {
    if (signal?.aborted) throw new DOMException('Aborted', 'AbortError')
    page += 1
    const next = await loadPage(page, size, signal)
    if (next.items.length === 0) break
    items.push(...next.items)
  }

  return items
}
