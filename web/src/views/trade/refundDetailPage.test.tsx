import { fireEvent, screen } from '@testing-library/react'
import { delay, http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from '@/mocks/handlers'
import { renderWithDataRouter } from '@/test/dataRouter'
import RefundDetailPage from './RefundDetailPage'

const server = setupServer(...createHandlers())

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

function renderRefund(refundNo: string) {
  return renderWithDataRouter(
    [{ path: '/refunds/:refundNo', element: <RefundDetailPage /> }],
    { initialEntries: [`/refunds/${refundNo}`] },
  )
}

describe('退款详情', () => {
  it('待审核展示退款单号、状态、金额与申请时间，未到的阶段时间不显示', async () => {
    renderRefund('RF-SEED-REQUESTED')

    expect(screen.getByText('正在加载…')).toBeInTheDocument()

    expect(await screen.findByRole('heading', { name: '退款详情' })).toBeInTheDocument()
    expect(screen.getByText('RF-SEED-REQUESTED')).toBeInTheDocument()
    expect(screen.getByText('待审核')).toBeInTheDocument()
    expect(screen.getByText('¥599')).toBeInTheDocument()
    expect(screen.getByText('2026-12-01 16:00')).toBeInTheDocument()
    expect(screen.getByText(/运费不退/)).toBeInTheDocument()

    expect(screen.queryByText('同意时间')).not.toBeInTheDocument()
    expect(screen.queryByText('收到退货时间')).not.toBeInTheDocument()
    expect(screen.queryByText('退款时间')).not.toBeInTheDocument()
  })

  it('已同意展示同意时间，尚未退款时没有退款时间', async () => {
    renderRefund('RF-SEED-APPROVED')

    expect(await screen.findByText('已同意')).toBeInTheDocument()
    expect(screen.getByText('同意时间')).toBeInTheDocument()
    expect(screen.getByText('2026-12-03 16:00')).toBeInTheDocument()
    expect(screen.getByText('¥199')).toBeInTheDocument()
    expect(screen.queryByText('收到退货时间')).not.toBeInTheDocument()
    expect(screen.queryByText('退款时间')).not.toBeInTheDocument()
  })

  it('已退款展示退款完成、收到退货时间与退款时间', async () => {
    renderRefund('RF-SEED-REFUNDED')

    expect(await screen.findByText('已退款')).toBeInTheDocument()
    expect(screen.getByText('退款完成')).toBeInTheDocument()
    expect(screen.getByText('同意时间')).toBeInTheDocument()
    expect(screen.getByText('2026-12-05 16:00')).toBeInTheDocument()
    expect(screen.getByText('收到退货时间')).toBeInTheDocument()
    expect(screen.getByText('2026-12-06 16:00')).toBeInTheDocument()
    expect(screen.getByText('退款时间')).toBeInTheDocument()
    expect(screen.getByText('2026-12-07 16:00')).toBeInTheDocument()
  })

  it('已驳回展示驳回原因', async () => {
    renderRefund('RF-SEED-REJECTED')

    expect(await screen.findByText('已驳回')).toBeInTheDocument()
    expect(screen.getByText('驳回原因')).toBeInTheDocument()
    expect(
      screen.getByText('商品已签收且无质量问题，不符合退款条件'),
    ).toBeInTheDocument()
    expect(screen.queryByText('退款完成')).not.toBeInTheDocument()
  })

  it('退款单不存在时展示不存在提示与返回入口', async () => {
    renderRefund('RF-NOT-EXIST')

    expect(await screen.findByText('退款单不存在')).toBeInTheDocument()
    expect(screen.getByRole('link', { name: /返回履约单/ })).toHaveAttribute(
      'href',
      '/fulfillments',
    )
  })

  it('加载失败显示错误态，重试后恢复详情', async () => {
    server.use(
      http.get('/api/refunds/:refundNo', () =>
        HttpResponse.json({ code: 'INTERNAL_ERROR', message: '退款单加载失败' }, { status: 500 }),
      ),
    )
    renderRefund('RF-SEED-REQUESTED')

    expect(await screen.findByText('退款单加载失败')).toBeInTheDocument()

    server.resetHandlers(...createHandlers())
    fireEvent.click(screen.getByRole('button', { name: '重试' }))

    expect(await screen.findByText('RF-SEED-REQUESTED')).toBeInTheDocument()
  })

  it('请求返回前展示加载态', async () => {
    server.use(
      http.get('/api/refunds/:refundNo', async () => {
        await delay(50)
        return HttpResponse.json({
          refundNo: 'RF-SLOW',
          orderNo: 'SO-SEED-6',
          fulfillmentId: 6,
          type: 'USER_REQUEST',
          status: 'REQUESTED',
          amount: 19900,
          reason: '尺码不合适',
          rejectReason: null,
          createdAt: '2026-12-01T08:00:00.000Z',
          approvedAt: null,
          receivedAt: null,
          refundedAt: null,
        })
      }),
    )
    renderRefund('RF-SLOW')

    expect(await screen.findByText('正在加载…')).toBeInTheDocument()
    expect(await screen.findByText('RF-SLOW')).toBeInTheDocument()
  })
})
