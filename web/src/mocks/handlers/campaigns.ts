import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import { now } from './clock'
import type { MockContext } from './context'
import { jsonError } from './http'
import { failureResponse, resolveScenario } from './scenario'
import {
  discountCampaign,
  flashAnonymousCampaign,
  flashCampaign,
  flashCampaignLimitReached,
} from './seeds/campaigns'
import { happyOrder } from './seeds/orders'
import type { ClaimResult, FlashCampaignDetail, SimpleCampaignDetail } from './types'

function detailWithReserved(
  ctx: MockContext,
  base: FlashCampaignDetail | SimpleCampaignDetail,
  campaignId: number,
) {
  const reserved = ctx.reservedByCampaign.get(campaignId)
  const body = reserved === undefined ? base : { ...base, reserved }
  return HttpResponse.json(body)
}

export function campaignHandlers(ctx: MockContext): HttpHandler[] {
  return [
    http.get('/api/campaigns/upcoming', () =>
      HttpResponse.json({
        serverTime: now(),
        items: [
          {
            id: 1,
            name: '暗夜猎手 首发',
            type: 'FLASH',
            productId: 1,
            productName: '暗夜猎手 限定皮肤',
            startAt: new Date(Date.now() + 3600_000).toISOString(),
            coverUrl: '/assets/rifle-trim.png',
          },
        ],
      }),
    ),

    http.get('/api/campaigns/:campaignId', ({ request, params }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const id = Number(params.campaignId)
      if (resolved.campaignDetail) return detailWithReserved(ctx, resolved.campaignDetail, id)

      if (id === 3) return detailWithReserved(ctx, flashCampaignLimitReached, id)
      if (id === 4) return detailWithReserved(ctx, flashAnonymousCampaign, id)
      if (id === 2) return detailWithReserved(ctx, discountCampaign, id)
      if (id === 1) return detailWithReserved(ctx, flashCampaign, id)
      return jsonError(404, 'CAMPAIGN_NOT_FOUND', '场次不存在')
    }),

    http.post('/api/campaigns/:campaignId/claim', ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'claimFailure')
      if (failure) return failure

      const claim: ClaimResult = {
        orderNo: ctx.nextOrderNo(),
        collectibleNumber: '0427',
        payDeadline: new Date(Date.now() + 900_000).toISOString(),
        serverTime: now(),
      }
      const active = ctx.getActiveAccount()
      if (active) {
        ctx.orders.set(claim.orderNo, {
          ...happyOrder,
          orderNo: claim.orderNo,
          owner: active.username,
          payDeadline: claim.payDeadline,
          secondsLeft: 900,
          serverTime: claim.serverTime,
          createdAt: now(),
          items: happyOrder.items.map((item) => ({
            ...item,
            collectibleNumber: claim.collectibleNumber,
          })),
        })
      }
      return HttpResponse.json(claim, { status: 201 })
    }),

    http.post('/api/campaigns/:campaignId/reserve', ({ params }) => {
      ctx.reservedByCampaign.set(Number(params.campaignId), true)
      return new HttpResponse(null, { status: 204 })
    }),

    http.delete('/api/campaigns/:campaignId/reserve', ({ params }) => {
      ctx.reservedByCampaign.set(Number(params.campaignId), false)
      return new HttpResponse(null, { status: 204 })
    }),
  ]
}
