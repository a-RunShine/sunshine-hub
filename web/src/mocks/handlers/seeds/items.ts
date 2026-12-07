import type { OwnedItem } from '../types'

export const initialOwnedItems: OwnedItem[] = [
  {
    productId: 4,
    productName: '幽影长弓 磁轨狙击',
    kind: 'VIRTUAL',
    coverUrl: '/assets/weapon-sniper.png',
    collectibleNumber: null,
    acquiredAt: '2026-11-22T13:45:00.000Z',
  },
  {
    productId: 1,
    productName: '暗夜猎手 限定皮肤',
    kind: 'VIRTUAL',
    coverUrl: '/assets/rifle-trim.png',
    collectibleNumber: null,
    acquiredAt: '2026-11-20T04:30:00.000Z',
  },
  {
    productId: 2,
    productName: '破晓之环 典藏手办',
    kind: 'PHYSICAL',
    coverUrl: '/assets/product-figurine.png',
    collectibleNumber: '0427',
    acquiredAt: '2026-11-18T01:05:00.000Z',
  },
]
