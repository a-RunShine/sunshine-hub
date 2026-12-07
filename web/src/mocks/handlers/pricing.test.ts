import { describe, expect, it } from 'vitest'
import { calculateFreight } from './pricing'
import type { Order } from './types'

const line = (
  kind: Order['items'][number]['kind'],
  unitPrice: number,
  quantity: number,
): Order['items'][number] => ({
  productId: 1,
  productName: '测试商品',
  skuId: 1,
  skuName: '默认',
  kind,
  quantity,
  unitPrice,
  collectibleNumber: null,
})

describe('calculateFreight', () => {
  it('纯虚拟商品订单不收运费', () => {
    expect(calculateFreight([line('VIRTUAL', 12800, 3)])).toBe(0)
  })

  it('实体商品首件 600 分，每多一件加 300 分', () => {
    expect(calculateFreight([line('PHYSICAL', 19900, 1)])).toBe(600)
    expect(calculateFreight([line('PHYSICAL', 19900, 2)])).toBe(900)
    expect(
      calculateFreight([line('PHYSICAL', 19900, 1), line('PHYSICAL', 19900, 1)]),
    ).toBe(900)
  })

  it('实体商品金额满 100000 分免运费', () => {
    expect(calculateFreight([line('PHYSICAL', 59900, 2)])).toBe(0)
    expect(calculateFreight([line('PHYSICAL', 99900, 1)])).toBe(600)
  })

  it('免邮门槛只累计实体商品金额', () => {
    expect(
      calculateFreight([line('PHYSICAL', 19900, 1), line('VIRTUAL', 99900, 1)]),
    ).toBe(600)
  })
})
