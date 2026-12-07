import type { HttpHandler } from 'msw'
import { scenarios } from '../scenarios'
import type { MockScenario } from '../scenarios'
import { accountHandlers } from './account'
import { addressHandlers } from './addresses'
import { campaignHandlers } from './campaigns'
import { catalogHandlers } from './catalog'
import { contentHandlers } from './content'
import { createMockContext } from './context'
import { fulfillmentHandlers } from './fulfillments'
import { itemHandlers } from './items'
import { orderHandlers } from './orders'
import { refundHandlers } from './refunds'
import type { HandlerSeed } from './types'

export type { HandlerSeed } from './types'

export function createHandlers(
  registry: readonly MockScenario[] = scenarios,
  seed?: HandlerSeed,
): HttpHandler[] {
  const ctx = createMockContext(registry, seed)
  return [
    ...catalogHandlers(ctx),
    ...addressHandlers(ctx),
    ...fulfillmentHandlers(ctx),
    ...itemHandlers(ctx),
    ...refundHandlers(ctx),
    ...contentHandlers(),
    ...campaignHandlers(ctx),
    ...orderHandlers(ctx),
    ...accountHandlers(ctx),
  ]
}

export const handlers = createHandlers()
