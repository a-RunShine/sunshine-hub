import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import type { MockContext } from './context'
import { jsonError } from './http'

export function itemHandlers(ctx: MockContext): HttpHandler[] {
  return [
    http.get('/api/me/items', () => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const items = [...(ctx.ownedItemsByAccount.get(active.username) ?? [])].sort(
        (a, b) => Date.parse(b.acquiredAt) - Date.parse(a.acquiredAt),
      )
      return HttpResponse.json({ items }, { status: 200 })
    }),
  ]
}
