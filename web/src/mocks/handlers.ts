import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import type { components, paths } from '@/types/api'
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '@/lib/authValidation'
import { DEFAULT_SCENARIO_ID, MOCK_SCENARIO_HEADER, scenarios } from './scenarios'
import type { MockScenario } from './scenarios'

type ProductSummary = components['schemas']['ProductSummary']
type ProductDetail = components['schemas']['ProductDetail']
type Sku = components['schemas']['Sku']
type ProductInput = components['schemas']['ProductInput']
type Category = components['schemas']['Category']
type CategoryInput = components['schemas']['CategoryInput']
type Subject = components['schemas']['Subject']
type SubjectInput = components['schemas']['SubjectInput']
type Me = components['schemas']['Me']
type RegisterInput = paths['/auth/register']['post']['requestBody']['content']['application/json']
type LoginInput = paths['/auth/login']['post']['requestBody']['content']['application/json']
type RealNameInput = paths['/me/real-name']['put']['requestBody']['content']['application/json']
type ChangePasswordInput = paths['/me/password']['put']['requestBody']['content']['application/json']
type FlashCampaignDetail = components['schemas']['FlashCampaignDetail']
type SimpleCampaignDetail = components['schemas']['SimpleCampaignDetail']
type Order = components['schemas']['Order']
type ClaimResult = components['schemas']['ClaimResult']
type Address = components['schemas']['Address']
type AddressInput = components['schemas']['AddressInput']
type Fulfillment = components['schemas']['Fulfillment']
type Refund = components['schemas']['Refund']
type RefundCreateInput = paths['/refunds']['post']['requestBody']['content']['application/json']
type OwnedItem = components['schemas']['OwnedItem']
type AnnouncementSummary = components['schemas']['AnnouncementSummary']
type Announcement = components['schemas']['Announcement']
type EventSummary = components['schemas']['EventSummary']
type Event = components['schemas']['Event']

interface SeedAddress extends Address {
  createdAt: number
}

interface SeedOrder extends Order {
  owner: string
  addressId?: number
}

type SeedProduct = ProductSummary & {
  description: string
  skus?: Sku[]
  totalLimit?: number | null
  purchaseLimit?: number | null
}

export interface HandlerSeed {
  addresses?: Address[]
  storage?: Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>
  initialUsername?: string | null
}

interface SeedAccount {
  id: number
  username: string
  password: string
  realNameVerified: boolean
  realName?: string | null
  idNumberTail?: string | null
}

interface PersistedIdentityState {
  activeUsername: string | null
  accounts: SeedAccount[]
}

const IDENTITY_STORAGE_KEY = 'sunshine:msw:identity'

const FREIGHT_FIRST_ITEM = 600
const FREIGHT_ADDITIONAL_ITEM = 300
const FREE_SHIPPING_THRESHOLD = 100000

const now = () => new Date().toISOString()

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

function loadIdentityState(seed?: HandlerSeed): PersistedIdentityState {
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

function toMe(account: SeedAccount): Me {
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

const flashCampaign: FlashCampaignDetail = {
  id: 1,
  name: '暗夜猎手 首发',
  type: 'FLASH',
  productId: 1,
  startAt: new Date(Date.now() + 3600_000).toISOString(),
  endAt: null,
  status: 'UPCOMING',
  serverTime: now(),
  allocation: { total: 5000, available: 4817, occupied: 183, pendingRepool: 0, sold: 0 },
  campaignLimit: 2,
  remainingCampaignLimit: 1,
  cooldownUntil: null,
  reserved: true,
}

const flashCampaignLimitReached: FlashCampaignDetail = {
  id: 3,
  name: '暗夜猎手 返场抢购',
  type: 'FLASH',
  productId: 1,
  startAt: new Date(Date.now() - 1800_000).toISOString(),
  endAt: null,
  status: 'ONGOING',
  serverTime: now(),
  allocation: { total: 2000, available: 300, occupied: 1700, pendingRepool: 0, sold: 0 },
  campaignLimit: 2,
  remainingCampaignLimit: 0,
  cooldownUntil: null,
  reserved: false,
}

const flashAnonymousCampaign: FlashCampaignDetail = {
  id: 4,
  name: '暗夜猎手 加场',
  type: 'FLASH',
  productId: 1,
  startAt: new Date(Date.now() + 1800_000).toISOString(),
  endAt: null,
  status: 'UPCOMING',
  serverTime: now(),
  allocation: { total: 3000, available: 2960, occupied: 40, pendingRepool: 0, sold: 0 },
  campaignLimit: 2,
  remainingCampaignLimit: null,
  cooldownUntil: null,
  reserved: null,
}

const discountCampaign: SimpleCampaignDetail = {
  id: 2,
  name: '暗夜猎手 折扣返场',
  type: 'DISCOUNT',
  productId: 1,
  startAt: new Date(Date.now() - 3600_000).toISOString(),
  endAt: null,
  status: 'ONGOING',
  serverTime: now(),
  discountPrice: 9800,
  reserved: null,
}

const products: SeedProduct[] = [
  {
    id: 4,
    name: '幽影长弓 磁轨狙击',
    kind: 'VIRTUAL',
    categoryId: 1,
    subjectIds: [1],
    coverUrl: '/assets/weapon-sniper.png',
    minPrice: 16800,
    limited: true,
    description: 'AWP 专属磁轨充能涂装，拉栓伴随冷蓝电弧与计数面板。',
  },
  {
    id: 5,
    name: '疾风行动 战术冲锋枪',
    kind: 'VIRTUAL',
    categoryId: 1,
    subjectIds: [3],
    coverUrl: '/assets/weapon-smg.png',
    minPrice: 8800,
    limited: false,
    description: 'Vector 高射速冲锋枪涂装，碳纤维护木搭配琥珀导轨刻度。',
  },
  {
    id: 1,
    name: '暗夜猎手 限定皮肤',
    kind: 'VIRTUAL',
    categoryId: 1,
    subjectIds: [2],
    coverUrl: '/assets/rifle-trim.png',
    minPrice: 12800,
    limited: true,
    description: 'M4A1 消音步枪黑曜定制涂装，含夜视准星与专属检视动作。',
  },
  {
    id: 2,
    name: '破晓之环 典藏手办',
    kind: 'PHYSICAL',
    categoryId: 4,
    subjectIds: [6],
    coverUrl: '/assets/product-figurine.png',
    minPrice: 59900,
    limited: true,
    description: '1/6 比例角色铁驭实体手办，含磁轨步枪替换件与金属底座铭牌。',
  },
  {
    id: 3,
    name: '赛季队服',
    kind: 'PHYSICAL',
    categoryId: 5,
    subjectIds: [],
    coverUrl: '/assets/product-jersey.png',
    minPrice: 19900,
    limited: false,
    description: 'Sunshine 职业联赛官方主客场队服，通用服饰，不绑定武器或角色主题。',
    skus: [
      {
        id: 31,
        name: '黑色 L 码',
        attrs: { 颜色: '黑', 尺码: 'L' },
        price: 19900,
        stock: 5,
      },
      {
        id: 32,
        name: '白色 M 码',
        attrs: { 颜色: '白', 尺码: 'M' },
        price: 20900,
        stock: 0,
      },
    ],
  },
  {
    id: 6,
    name: '黑曜双枪典藏套装',
    kind: 'VIRTUAL',
    categoryId: 1,
    subjectIds: [1, 2],
    coverUrl: '/assets/rifle-trim.png',
    minPrice: 26800,
    limited: true,
    description: 'AWP 与 M4A1 双枪联动涂装礼盒，同套黑曜纹样。',
  },
]

const initialCategories: Category[] = [
  { id: 1, name: '武器皮肤', kind: 'VIRTUAL', sortOrder: 1 },
  { id: 2, name: '角色皮肤', kind: 'VIRTUAL', sortOrder: 2 },
  { id: 3, name: '徽章', kind: 'PHYSICAL', sortOrder: 3 },
  { id: 4, name: '手办', kind: 'PHYSICAL', sortOrder: 4 },
  { id: 5, name: '服饰', kind: 'PHYSICAL', sortOrder: 5 },
]

const initialSubjects: Subject[] = [
  { id: 1, name: 'AWP', kind: 'FIREARM', sortOrder: 1 },
  { id: 2, name: 'M4A1', kind: 'FIREARM', sortOrder: 2 },
  { id: 3, name: 'Vector', kind: 'FIREARM', sortOrder: 3 },
  { id: 4, name: 'AK-47', kind: 'FIREARM', sortOrder: 4 },
  { id: 5, name: '暗夜爪刀', kind: 'MELEE', sortOrder: 5 },
  { id: 6, name: '铁驭', kind: 'CHARACTER', sortOrder: 6 },
  { id: 7, name: '幽影', kind: 'CHARACTER', sortOrder: 7 },
]

const initialAddresses: SeedAddress[] = [
  { id: 1, receiver: '林晚', phone: '13800000001', province: '四川省', city: '成都市', district: '武侯区', detail: '天府三街 1 号', isDefault: true, createdAt: 1 },
  { id: 2, receiver: '林晚', phone: '13800000002', province: '四川省', city: '成都市', district: '锦江区', detail: '春熙路 2 号', isDefault: false, createdAt: 2 },
  { id: 3, receiver: '周野', phone: '13800000003', province: '广东省', city: '深圳市', district: '南山区', detail: '科技园 3 号', isDefault: false, createdAt: 3 },
]

const initialFulfillments: Fulfillment[] = [
  {
    id: 1,
    orderNo: 'SO-SEED-1',
    kind: 'PHYSICAL',
    status: 'SHIPPED',
    trackingNo: 'SF1000000001',
    shippedAt: new Date(Date.now() - 86_400_000).toISOString(),
    signedAt: null,
    address: {
      id: 1,
      receiver: '林晚',
      phone: '13800000001',
      province: '四川省',
      city: '成都市',
      district: '武侯区',
      detail: '天府三街 1 号',
      isDefault: true,
    },
    items: [
      {
        productId: 2,
        productName: '破晓之环 典藏手办',
        skuId: 20,
        skuName: '黑色 L 码',
        kind: 'PHYSICAL',
        quantity: 1,
        unitPrice: 59900,
        collectibleNumber: '0427',
      },
    ],
  },
  {
    id: 2,
    orderNo: 'SO-SEED-2',
    kind: 'VIRTUAL',
    status: 'COMPLETED',
    trackingNo: null,
    shippedAt: null,
    signedAt: null,
    items: [
      {
        productId: 1,
        productName: '暗夜猎手 限定皮肤',
        skuId: 10,
        skuName: '默认',
        kind: 'VIRTUAL',
        quantity: 1,
        unitPrice: 12800,
        collectibleNumber: null,
      },
    ],
  },
  {
    id: 3,
    orderNo: 'SO-SEED-3',
    kind: 'PHYSICAL',
    status: 'PENDING',
    trackingNo: null,
    shippedAt: null,
    signedAt: null,
    address: {
      id: 3,
      receiver: '周野',
      phone: '13800000003',
      province: '广东省',
      city: '深圳市',
      district: '南山区',
      detail: '科技园 3 号',
      isDefault: false,
    },
    items: [
      {
        productId: 3,
        productName: '赛季队服',
        skuId: 30,
        skuName: '黑色 M 码',
        kind: 'PHYSICAL',
        quantity: 1,
        unitPrice: 19900,
        collectibleNumber: null,
      },
    ],
  },
  {
    id: 4,
    orderNo: 'SO-SEED-4',
    kind: 'PHYSICAL',
    status: 'COMPLETED',
    trackingNo: null,
    shippedAt: null,
    signedAt: null,
    address: {
      id: 2,
      receiver: '林晚',
      phone: '13800000002',
      province: '四川省',
      city: '成都市',
      district: '锦江区',
      detail: '春熙路 2 号',
      isDefault: false,
    },
    items: [
      {
        productId: 3,
        productName: '赛季队服',
        skuId: 30,
        skuName: '黑色 M 码',
        kind: 'PHYSICAL',
        quantity: 1,
        unitPrice: 19900,
        collectibleNumber: null,
      },
    ],
  },
  {
    id: 5,
    orderNo: 'SO-SEED-5',
    kind: 'PHYSICAL',
    status: 'SIGNED',
    trackingNo: 'SF1000000005',
    shippedAt: new Date(Date.now() - 5 * 86_400_000).toISOString(),
    signedAt: new Date(Date.now() - 3 * 86_400_000).toISOString(),
    address: {
      id: 2,
      receiver: '林晚',
      phone: '13800000002',
      province: '四川省',
      city: '成都市',
      district: '锦江区',
      detail: '春熙路 2 号',
      isDefault: false,
    },
    items: [
      {
        productId: 3,
        productName: '赛季队服',
        skuId: 31,
        skuName: '黑色 L 码',
        kind: 'PHYSICAL',
        quantity: 1,
        unitPrice: 19900,
        collectibleNumber: null,
      },
    ],
  },
  {
    id: 6,
    orderNo: 'SO-SEED-6',
    kind: 'PHYSICAL',
    status: 'COMPLETED',
    trackingNo: 'SF1000000006',
    shippedAt: new Date(Date.now() - 8 * 86_400_000).toISOString(),
    signedAt: new Date(Date.now() - 6 * 86_400_000).toISOString(),
    address: {
      id: 2,
      receiver: '林晚',
      phone: '13800000002',
      province: '四川省',
      city: '成都市',
      district: '锦江区',
      detail: '春熙路 2 号',
      isDefault: false,
    },
    items: [
      {
        productId: 3,
        productName: '赛季队服',
        skuId: 30,
        skuName: '黑色 M 码',
        kind: 'PHYSICAL',
        quantity: 1,
        unitPrice: 19900,
        collectibleNumber: null,
      },
    ],
  },
]

const initialRefunds: Refund[] = [
  {
    refundNo: 'RF-SEED-REQUESTED',
    orderNo: 'SO-SEED-1',
    fulfillmentId: 1,
    type: 'USER_REQUEST',
    status: 'REQUESTED',
    amount: 59900,
    reason: '手办底座有划痕',
    rejectReason: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    approvedAt: null,
    receivedAt: null,
    refundedAt: null,
  },
  {
    refundNo: 'RF-SEED-APPROVED',
    orderNo: 'SO-SEED-3',
    fulfillmentId: 3,
    type: 'USER_REQUEST',
    status: 'APPROVED',
    amount: 19900,
    reason: '尺码不合适',
    rejectReason: null,
    createdAt: '2026-12-02T08:00:00.000Z',
    approvedAt: '2026-12-03T08:00:00.000Z',
    receivedAt: null,
    refundedAt: null,
  },
  {
    refundNo: 'RF-SEED-REFUNDED',
    orderNo: 'SO-SEED-4',
    fulfillmentId: 4,
    type: 'USER_REQUEST',
    status: 'REFUNDED',
    amount: 19900,
    reason: '尺码不合适',
    rejectReason: null,
    createdAt: '2026-12-04T08:00:00.000Z',
    approvedAt: '2026-12-05T08:00:00.000Z',
    receivedAt: '2026-12-06T08:00:00.000Z',
    refundedAt: '2026-12-07T08:00:00.000Z',
  },
  {
    refundNo: 'RF-SEED-REJECTED',
    orderNo: 'SO-SEED-5',
    fulfillmentId: 5,
    type: 'USER_REQUEST',
    status: 'REJECTED',
    amount: 19900,
    reason: '不想要了',
    rejectReason: '商品已签收且无质量问题，不符合退款条件',
    createdAt: '2026-12-08T08:00:00.000Z',
    approvedAt: null,
    receivedAt: null,
    refundedAt: null,
  },
]

const initialOwnedItems: OwnedItem[] = [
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

const initialAnnouncements: Announcement[] = [
  {
    id: 1,
    title: '赛季 4 停服维护公告',
    body: '各位玩家：\n\n服务器将于 12 月 5 日 02:00 起停服维护，预计 4 小时。维护期间商城、道具库与订单支付暂不可用，请提前安排购买与领取。\n\n维护完成后会在本页更新进展。',
    pinned: true,
    publishedAt: '2026-11-30T02:00:00.000Z',
  },
  {
    id: 2,
    title: '周末双倍经验开启',
    body: '本周六、周日全天，经典模式与排位模式对局经验翻倍。组队完成三局还可领取补给箱。',
    pinned: false,
    publishedAt: '2026-12-04T02:00:00.000Z',
  },
  {
    id: 3,
    title: '冬季版本武器平衡调整',
    body: '本次更新调整了突击步枪与冲锋枪的后坐力曲线，具体数值见版本说明。',
    pinned: false,
    publishedAt: '2026-12-03T02:00:00.000Z',
  },
  {
    id: 4,
    title: '商城支付通道升级说明',
    body: '支付通道将于本周三凌晨升级，期间可能出现短暂的下单失败，稍后重试即可。',
    pinned: false,
    publishedAt: '2026-12-02T02:00:00.000Z',
  },
  {
    id: 5,
    title: '反作弊处罚名单公示',
    body: '本期共处理违规账号 1,284 个，处罚结果已在官网公示。',
    pinned: false,
    publishedAt: '2026-12-01T02:00:00.000Z',
  },
  {
    id: 6,
    title: '客服工作时间调整',
    body: '即日起人工客服服务时间调整为每日 09:00 至 22:00。',
    pinned: false,
    publishedAt: '2026-11-29T02:00:00.000Z',
  },
  {
    id: 7,
    title: '第 12 赛季通行证上线',
    body: '第 12 赛季通行证已上线，包含全新角色皮肤与武器涂装。',
    pinned: false,
    publishedAt: '2026-11-28T02:00:00.000Z',
  },
  {
    id: 8,
    title: '实体周边发货时效说明',
    body: '受物流高峰影响，实体周边订单预计延迟 1 至 2 天发出。',
    pinned: false,
    publishedAt: '2026-11-27T02:00:00.000Z',
  },
]

const contentEpoch = Date.now()
const contentDay = 86_400_000
const contentTime = (offsetDays: number) =>
  new Date(contentEpoch + offsetDays * contentDay).toISOString()

type EventSeed = Omit<Event, 'serverTime'>

const initialEvents: EventSeed[] = [
  {
    id: 3,
    title: '破晓之环 手办首发',
    body: '破晓之环 1/6 典藏手办首发，附磁轨步枪替换件与金属底座铭牌。\n\n首发期下单赠送限定徽章。',
    coverUrl: '',
    startAt: contentTime(-0.25),
    endAt: contentTime(11),
    ongoing: true,
    campaignId: null,
  },
  {
    id: 2,
    title: '暗夜猎手 折扣周',
    body: '暗夜猎手礼包折扣周开启，活动期间下单可享专属价格。',
    coverUrl: '/assets/rifle-trim.png',
    startAt: contentTime(-1),
    endAt: contentTime(7),
    ongoing: true,
    campaignId: 2,
  },
  {
    id: 1,
    title: '冬季行动 双倍经验',
    body: '冬季行动期间，经典模式与排位模式对局经验翻倍。',
    coverUrl: '/assets/weapon-sniper.png',
    startAt: contentTime(-2),
    endAt: contentTime(4),
    ongoing: true,
    campaignId: null,
  },
  {
    id: 5,
    title: '周末社区联赛',
    body: '社区联赛周末开赛，观赛与参赛均可获得补给奖励。',
    coverUrl: '/assets/weapon-smg.png',
    startAt: contentTime(-10),
    endAt: contentTime(-3),
    ongoing: false,
    campaignId: null,
  },
  {
    id: 4,
    title: '赛季末冲分赛',
    body: '赛季末冲分赛已经结束，奖励将在三个工作日内发放。',
    coverUrl: '/assets/product-figurine.png',
    startAt: contentTime(-20),
    endAt: contentTime(-5),
    ongoing: false,
    campaignId: null,
  },
]

const happyOrder: Order = {
  orderNo: 'SO' + Date.now(),
  status: 'PENDING_PAYMENT',
  amount: 12800,
  freight: 0,
  payDeadline: new Date(Date.now() + 900_000).toISOString(),
  secondsLeft: 900,
  serverTime: now(),
  closeReason: null,
  createdAt: now(),
  items: [
    {
      productId: 1,
      productName: '暗夜猎手 限定皮肤',
      skuId: 10,
      skuName: '默认',
      kind: 'VIRTUAL',
      quantity: 1,
      unitPrice: 12800,
      collectibleNumber: '0427',
    },
  ],
}

const seedOrders: SeedOrder[] = [
  {
    orderNo: 'SO-UNPAID-1',
    owner: 'demo',
    status: 'PENDING_PAYMENT',
    amount: 28700,
    freight: 0,
    payDeadline: new Date(Date.now() + 900_000).toISOString(),
    secondsLeft: 900,
    serverTime: now(),
    closeReason: null,
    createdAt: '2026-12-04T08:00:00.000Z',
    addressId: 3,
    items: [
      {
        productId: 5,
        productName: '疾风行动 战术冲锋枪',
        skuId: 50,
        skuName: '默认',
        kind: 'VIRTUAL',
        quantity: 1,
        unitPrice: 8800,
        collectibleNumber: null,
      },
      {
        productId: 3,
        productName: '赛季队服',
        skuId: 30,
        skuName: '黑色 M 码',
        kind: 'PHYSICAL',
        quantity: 1,
        unitPrice: 19900,
        collectibleNumber: null,
      },
    ],
  },
  {
    orderNo: 'SO-PAID-1',
    owner: 'demo',
    status: 'PAID',
    amount: 12800,
    freight: 0,
    payDeadline: null,
    secondsLeft: null,
    serverTime: now(),
    closeReason: null,
    createdAt: '2026-12-03T08:00:00.000Z',
    items: [
      {
        productId: 1,
        productName: '暗夜猎手 限定皮肤',
        skuId: 10,
        skuName: '默认',
        kind: 'VIRTUAL',
        quantity: 1,
        unitPrice: 12800,
        collectibleNumber: '0427',
      },
    ],
  },
  {
    orderNo: 'SO-CLOSED-1',
    owner: 'demo',
    status: 'CLOSED',
    amount: 8800,
    freight: 0,
    payDeadline: null,
    secondsLeft: null,
    serverTime: now(),
    closeReason: 'CANCELLED',
    createdAt: '2026-12-02T08:00:00.000Z',
    items: [
      {
        productId: 5,
        productName: '疾风行动 战术冲锋枪',
        skuId: 50,
        skuName: '默认',
        kind: 'VIRTUAL',
        quantity: 1,
        unitPrice: 8800,
        collectibleNumber: null,
      },
    ],
  },
  {
    orderNo: 'SO-REFUNDED-1',
    owner: 'demo',
    status: 'REFUNDED',
    amount: 99700,
    freight: 1200,
    payDeadline: null,
    secondsLeft: null,
    serverTime: now(),
    closeReason: null,
    createdAt: '2026-12-01T08:00:00.000Z',
    items: [
      {
        productId: 2,
        productName: '破晓之环 典藏手办',
        skuId: 20,
        skuName: '黑色 L 码',
        kind: 'PHYSICAL',
        quantity: 1,
        unitPrice: 59900,
        collectibleNumber: '0427',
      },
      {
        productId: 3,
        productName: '赛季队服',
        skuId: 30,
        skuName: '黑色 M 码',
        kind: 'PHYSICAL',
        quantity: 2,
        unitPrice: 19900,
        collectibleNumber: null,
      },
    ],
  },
]

function resolveScenario(
  request: Request,
  registry: readonly MockScenario[],
): MockScenario | Response {
  const rawId = request.headers.get(MOCK_SCENARIO_HEADER)?.trim() ?? ''
  const scenarioId = rawId === '' ? DEFAULT_SCENARIO_ID : rawId
  const scenario = registry.find((item) => item.id === scenarioId)
  return scenario ?? jsonError(400, 'BAD_REQUEST', `未知的 mock 场景「${scenarioId}」`)
}

function jsonError(status: number, code: string, message: string): Response {
  return HttpResponse.json({ code, message }, { status })
}

export function createHandlers(
  registry: readonly MockScenario[] = scenarios,
  seed?: HandlerSeed,
): HttpHandler[] {
  const reservedByCampaign = new Map<number, boolean>()
  const identityState = loadIdentityState(seed)
  const persistIdentity = () => {
    if (!seed?.storage) return
    seed.storage.setItem(IDENTITY_STORAGE_KEY, JSON.stringify(identityState))
  }
  if (seed?.storage && !seed.storage.getItem(IDENTITY_STORAGE_KEY)) {
    persistIdentity()
  }
  const getActiveAccount = (): SeedAccount | null => {
    if (identityState.activeUsername === null) return null
    return (
      identityState.accounts.find((account) => account.username === identityState.activeUsername) ??
      null
    )
  }
  const categories = new Map<number, Category>(initialCategories.map((c) => [c.id, c]))
  let nextCategoryId = initialCategories.length + 1
  const subjects = new Map<number, Subject>(initialSubjects.map((s) => [s.id, s]))
  let nextSubjectId = Math.max(...initialSubjects.map((s) => s.id)) + 1
  const catalogProducts = new Map<number, SeedProduct>(products.map((p) => [p.id, { ...p }]))
  const seedAddresses: SeedAddress[] = (seed?.addresses ?? initialAddresses).map((address, index) => ({
    ...address,
    createdAt: index + 1,
  }))
  const addresses = new Map<number, SeedAddress>(seedAddresses.map((a) => [a.id, a]))
  let nextAddressId = addresses.size === 0 ? 1 : Math.max(...addresses.keys()) + 1
  const fulfillments = new Map<number, Fulfillment>(
    initialFulfillments.map((f) => [
      f.id,
      {
        ...f,
        address: f.address ? { ...f.address } : undefined,
        items: f.items ? f.items.map((item) => ({ ...item })) : undefined,
      },
    ]),
  )
  const refunds = new Map<string, Refund>(initialRefunds.map((refund) => [refund.refundNo, { ...refund }]))
  const fulfillmentOwners = new Map<number, string>(
    initialFulfillments.map((fulfillment) => [fulfillment.id, 'demo']),
  )
  const refundOwners = new Map<string, string>(
    initialRefunds.map((refund) => [refund.refundNo, 'demo']),
  )
  let nextRefundSeq = 0
  const nextRefundNo = () => `RF${Date.now()}${String(nextRefundSeq++).padStart(2, '0')}`
  const hasOpenRefund = (fulfillmentId: number) =>
    [...refunds.values()].some(
      (refund) =>
        refund.fulfillmentId === fulfillmentId &&
        (refund.status === 'REQUESTED' || refund.status === 'APPROVED'),
    )
  const orders = new Map<string, SeedOrder>(seedOrders.map((order) => [order.orderNo, { ...order }]))
  let nextOrderSeq = 0
  const nextOrderNo = () => `SO${Date.now()}${String(nextOrderSeq++).padStart(2, '0')}`
  const ownedItemsByAccount = new Map<string, OwnedItem[]>([
    ['demo', initialOwnedItems.map((item) => ({ ...item }))],
  ])

  const toAddress = (address: SeedAddress): Address => ({
    id: address.id,
    receiver: address.receiver,
    phone: address.phone,
    province: address.province,
    city: address.city,
    district: address.district,
    detail: address.detail,
    isDefault: address.isDefault,
  })

  const toSummary = (product: SeedProduct): ProductSummary => ({
    id: product.id,
    name: product.name,
    kind: product.kind,
    categoryId: product.categoryId,
    subjectIds: product.subjectIds,
    coverUrl: product.coverUrl,
    minPrice: product.minPrice,
    limited: product.limited,
  })

  const skusOf = (product: SeedProduct): Sku[] =>
    product.skus ?? [
      {
        id: product.id * 10,
        name: product.kind === 'VIRTUAL' ? '默认' : '黑色 L 码',
        attrs: product.kind === 'VIRTUAL' ? {} : { 颜色: '黑', 尺码: 'L' },
        price: product.minPrice,
        stock: 100,
      },
    ]

  const toDetail = (product: SeedProduct): ProductDetail => ({
    ...toSummary(product),
    description: product.description,
    totalLimit:
      product.totalLimit !== undefined
        ? product.totalLimit
        : product.limited
          ? 5000
          : null,
    purchaseLimit:
      product.purchaseLimit !== undefined
        ? product.purchaseLimit
        : product.kind === 'VIRTUAL'
          ? 1
          : null,
    skus: skusOf(product),
  })

  const resolveSku = (skuId: number): { product: SeedProduct; sku: Sku } | null => {
    for (const product of catalogProducts.values()) {
      const sku = skusOf(product).find((item) => item.id === skuId)
      if (sku) return { product, sku }
    }
    return null
  }

  const toOrder = (order: SeedOrder): Order => ({
    orderNo: order.orderNo,
    status: order.status,
    amount: order.amount,
    freight: order.freight,
    payDeadline: order.payDeadline ?? null,
    secondsLeft: order.secondsLeft ?? null,
    serverTime: order.serverTime,
    closeReason: order.closeReason ?? null,
    items: order.items.map((item) => ({
      productId: item.productId,
      productName: item.productName,
      skuId: item.skuId,
      skuName: item.skuName,
      kind: item.kind,
      quantity: item.quantity,
      unitPrice: item.unitPrice,
      collectibleNumber: item.collectibleNumber ?? null,
    })),
    createdAt: order.createdAt,
  })

  const calculateFreight = (items: Order['items']): number => {
    const physicalItems = items.filter((item) => item.kind === 'PHYSICAL')
    if (physicalItems.length === 0) return 0
    const physicalAmount = physicalItems.reduce(
      (sum, item) => sum + item.unitPrice * item.quantity,
      0,
    )
    if (physicalAmount >= FREE_SHIPPING_THRESHOLD) return 0
    const physicalCount = physicalItems.reduce((sum, item) => sum + item.quantity, 0)
    return FREIGHT_FIRST_ITEM + Math.max(0, physicalCount - 1) * FREIGHT_ADDITIONAL_ITEM
  }

  const toAnnouncementSummary = (announcement: Announcement): AnnouncementSummary => ({
    id: announcement.id,
    title: announcement.title,
    pinned: announcement.pinned,
    publishedAt: announcement.publishedAt,
  })

  const sortedAnnouncements = () =>
    [...initialAnnouncements].sort(
      (a, b) => Number(b.pinned) - Number(a.pinned) || b.publishedAt.localeCompare(a.publishedAt),
    )

  const sortedEvents = () =>
    [...initialEvents].sort((a, b) => b.startAt.localeCompare(a.startAt))

  const toEventSummary = (event: EventSeed): EventSummary => ({
    id: event.id,
    title: event.title,
    coverUrl: event.coverUrl,
    startAt: event.startAt,
    endAt: event.endAt,
    ongoing: event.ongoing,
    serverTime: now(),
  })

  const toEvent = (event: EventSeed): Event => ({
    ...event,
    serverTime: now(),
  })

  const detailWithReserved = (
    base: FlashCampaignDetail | SimpleCampaignDetail,
    campaignId: number,
  ) => {
    const reserved = reservedByCampaign.get(campaignId)
    const body = reserved === undefined ? base : { ...base, reserved }
    return HttpResponse.json(body)
  }

  return [
    http.get('/api/products', ({ request }) => {
      const url = new URL(request.url, 'http://localhost:3000')
      const kind = url.searchParams.get('kind')
      const categoryId = url.searchParams.get('categoryId')
      const subjectId = url.searchParams.get('subjectId')
      const limited = url.searchParams.get('limited')
      const keyword = (url.searchParams.get('keyword') ?? '').trim().toLowerCase()
      const pageRaw = Number(url.searchParams.get('page') ?? '1')
      const sizeRaw = Number(url.searchParams.get('size') ?? '20')
      const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1
      const size = Number.isInteger(sizeRaw) && sizeRaw >= 1 ? sizeRaw : 20

      let filtered = [...catalogProducts.values()]
      if (kind !== null) filtered = filtered.filter((p) => p.kind === kind)
      if (categoryId !== null) {
        filtered = filtered.filter((p) => p.categoryId === Number(categoryId))
      }
      if (subjectId !== null) {
        filtered = filtered.filter((p) => p.subjectIds.includes(Number(subjectId)))
      }
      if (limited === 'true') filtered = filtered.filter((p) => p.limited)
      if (limited === 'false') filtered = filtered.filter((p) => !p.limited)
      if (keyword.length > 0) {
        filtered = filtered.filter(
          (p) =>
            p.name.toLowerCase().includes(keyword) ||
            p.description.toLowerCase().includes(keyword),
        )
      }

      const start = (page - 1) * size
      const items = filtered.slice(start, start + size).map(toSummary)
      return HttpResponse.json({ items, page, size, total: filtered.length })
    }),

    http.get('/api/subjects', ({ request }) => {
      const url = new URL(request.url, 'http://localhost:3000')
      const kind = url.searchParams.get('kind')
      const sorted = [...subjects.values()]
        .filter((subject) => kind === null || subject.kind === kind)
        .sort((a, b) => a.sortOrder - b.sortOrder)
      return HttpResponse.json(sorted)
    }),

    http.get('/api/categories', ({ request }) => {
      const url = new URL(request.url, 'http://localhost:3000')
      const kind = url.searchParams.get('kind')
      const sorted = [...categories.values()]
        .filter((category) => kind === null || category.kind === kind)
        .sort((a, b) => a.sortOrder - b.sortOrder)
      return HttpResponse.json(sorted)
    }),

    http.get('/api/products/:productId', ({ params }) => {
      const product = catalogProducts.get(Number(params.productId))
      if (!product) {
        return HttpResponse.json(
          { code: 'PRODUCT_NOT_FOUND', message: '商品不存在' },
          { status: 404 },
        )
      }
      return HttpResponse.json(toDetail(product))
    }),

    http.post('/api/admin/categories', async ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.categoryFailure) {
        return jsonError(
          resolved.categoryFailure.status,
          resolved.categoryFailure.code,
          resolved.categoryFailure.message,
        )
      }
      const body = (await request.json()) as CategoryInput
      const created: Category = {
        id: nextCategoryId++,
        name: body.name,
        kind: body.kind,
        sortOrder: body.sortOrder,
      }
      categories.set(created.id, created)
      return HttpResponse.json(created, { status: 201 })
    }),

    http.put('/api/admin/categories/:categoryId', async ({ request, params }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.categoryFailure) {
        return jsonError(
          resolved.categoryFailure.status,
          resolved.categoryFailure.code,
          resolved.categoryFailure.message,
        )
      }
      const id = Number(params.categoryId)
      const existing = categories.get(id)
      if (!existing) {
        return jsonError(404, 'CATEGORY_NOT_FOUND', '分类不存在')
      }
      const body = (await request.json()) as CategoryInput
      const nextKind = body.kind ?? existing.kind
      const referenced = [...catalogProducts.values()].some((p) => p.categoryId === id)
      if (nextKind !== existing.kind && referenced) {
        return jsonError(409, 'CATEGORY_IN_USE', '分类下还有商品，不能改变商品形态')
      }
      const updated: Category = {
        ...existing,
        name: body.name,
        kind: nextKind,
        sortOrder: body.sortOrder,
      }
      categories.set(id, updated)
      return HttpResponse.json(updated, { status: 200 })
    }),

    http.delete('/api/admin/categories/:categoryId', ({ request, params }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.categoryFailure) {
        return jsonError(
          resolved.categoryFailure.status,
          resolved.categoryFailure.code,
          resolved.categoryFailure.message,
        )
      }
      const id = Number(params.categoryId)
      if (!categories.has(id)) {
        return jsonError(404, 'CATEGORY_NOT_FOUND', '分类不存在')
      }
      const referenced = [...catalogProducts.values()].some((p) => p.categoryId === id)
      if (referenced) {
        return jsonError(409, 'CATEGORY_IN_USE', '分类下还有商品，先迁移商品再删除')
      }
      categories.delete(id)
      return new HttpResponse(null, { status: 204 })
    }),

    http.post('/api/admin/subjects', async ({ request }) => {
      const body = (await request.json()) as SubjectInput
      const created: Subject = {
        id: nextSubjectId++,
        name: body.name,
        kind: body.kind,
        sortOrder: body.sortOrder,
      }
      subjects.set(created.id, created)
      return HttpResponse.json(created, { status: 201 })
    }),

    http.put('/api/admin/subjects/:subjectId', async ({ request, params }) => {
      const id = Number(params.subjectId)
      const existing = subjects.get(id)
      if (!existing) {
        return jsonError(404, 'SUBJECT_NOT_FOUND', '游戏主体不存在')
      }
      const body = (await request.json()) as SubjectInput
      const updated: Subject = {
        ...existing,
        name: body.name,
        kind: body.kind,
        sortOrder: body.sortOrder,
      }
      subjects.set(id, updated)
      return HttpResponse.json(updated, { status: 200 })
    }),

    http.delete('/api/admin/subjects/:subjectId', ({ params }) => {
      const id = Number(params.subjectId)
      if (!subjects.has(id)) {
        return jsonError(404, 'SUBJECT_NOT_FOUND', '游戏主体不存在')
      }
      const referenced = [...catalogProducts.values()].some((p) => p.subjectIds.includes(id))
      if (referenced) {
        return jsonError(409, 'SUBJECT_IN_USE', '游戏主体下还有商品，先迁移商品再删除')
      }
      subjects.delete(id)
      return new HttpResponse(null, { status: 204 })
    }),

    http.put('/api/admin/products/:productId', async ({ request, params }) => {
      const id = Number(params.productId)
      const existing = catalogProducts.get(id)
      if (!existing) {
        return jsonError(404, 'PRODUCT_NOT_FOUND', '商品不存在')
      }
      const body = (await request.json()) as ProductInput
      const category = categories.get(body.categoryId)
      if (!category) {
        return jsonError(404, 'CATEGORY_NOT_FOUND', '分类不存在')
      }
      if (category.kind !== body.kind) {
        return jsonError(400, 'CATEGORY_KIND_MISMATCH', '商品形态与分类不一致')
      }
      const subjectIds = [...new Set(body.subjectIds ?? [])].sort((a, b) => a - b)
      if (subjectIds.some((subjectId) => !subjects.has(subjectId))) {
        return jsonError(404, 'SUBJECT_NOT_FOUND', '游戏主体不存在')
      }
      const updated: SeedProduct = {
        ...existing,
        name: body.name,
        kind: body.kind,
        categoryId: body.categoryId,
        subjectIds,
        description: body.description,
        coverUrl: body.coverUrl,
      }
      catalogProducts.set(id, updated)
      return HttpResponse.json(toDetail(updated), { status: 200 })
    }),

    http.get('/api/addresses', () => {
      const items = [...addresses.values()].sort((a, b) => a.createdAt - b.createdAt)
      return HttpResponse.json({ items: items.map(toAddress) })
    }),

    http.post('/api/addresses', async ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.addressCreateFailure) {
        return jsonError(
          resolved.addressCreateFailure.status,
          resolved.addressCreateFailure.code,
          resolved.addressCreateFailure.message,
        )
      }
      const body = (await request.json()) as AddressInput
      if (addresses.size >= 10) {
        return jsonError(400, 'ADDRESS_LIMIT_EXCEEDED', '最多保存 10 条收货地址')
      }
      const id = nextAddressId++
      const created: SeedAddress = {
        ...body,
        id,
        isDefault: addresses.size === 0,
        createdAt: Date.now(),
      }
      addresses.set(id, created)
      return HttpResponse.json(toAddress(created), { status: 201 })
    }),

    http.put('/api/addresses/:addressId', async ({ request, params }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.addressUpdateFailure) {
        return jsonError(
          resolved.addressUpdateFailure.status,
          resolved.addressUpdateFailure.code,
          resolved.addressUpdateFailure.message,
        )
      }
      const id = Number(params.addressId)
      const existing = addresses.get(id)
      if (!existing) {
        return jsonError(404, 'ADDRESS_NOT_FOUND', '地址不存在，或不属于当前账号')
      }
      const body = (await request.json()) as AddressInput
      const updated: SeedAddress = {
        ...existing,
        receiver: body.receiver,
        phone: body.phone,
        province: body.province,
        city: body.city,
        district: body.district,
        detail: body.detail,
      }
      addresses.set(id, updated)
      return HttpResponse.json(toAddress(updated), { status: 200 })
    }),

    http.delete('/api/addresses/:addressId', ({ request, params }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.addressDeleteFailure) {
        return jsonError(
          resolved.addressDeleteFailure.status,
          resolved.addressDeleteFailure.code,
          resolved.addressDeleteFailure.message,
        )
      }
      const id = Number(params.addressId)
      const existing = addresses.get(id)
      if (!existing) {
        return jsonError(404, 'ADDRESS_NOT_FOUND', '地址不存在，或不属于当前账号')
      }
      const referencedByPendingOrder = [...orders.values()].some(
        (order) => order.addressId === id && order.status === 'PENDING_PAYMENT',
      )
      if (referencedByPendingOrder) {
        return jsonError(409, 'ADDRESS_IN_USE', '这个地址还被未支付订单使用，先取消订单或换地址')
      }
      const wasDefault = existing.isDefault
      addresses.delete(id)
      if (wasDefault && addresses.size > 0) {
        const earliest = [...addresses.values()].sort((a, b) => a.createdAt - b.createdAt)[0]
        earliest.isDefault = true
      }
      return new HttpResponse(null, { status: 204 })
    }),

    http.put('/api/addresses/:addressId/default', ({ request, params }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.addressDefaultFailure) {
        return jsonError(
          resolved.addressDefaultFailure.status,
          resolved.addressDefaultFailure.code,
          resolved.addressDefaultFailure.message,
        )
      }
      const id = Number(params.addressId)
      const existing = addresses.get(id)
      if (!existing) {
        return jsonError(404, 'ADDRESS_NOT_FOUND', '地址不存在，或不属于当前账号')
      }
      for (const item of addresses.values()) {
        item.isDefault = item.id === id
      }
      return HttpResponse.json(toAddress(existing), { status: 200 })
    }),

    http.get('/api/fulfillments', ({ request }) => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const url = new URL(request.url, 'http://localhost:3000')
      const status = url.searchParams.get('status')
      let items = [...fulfillments.values()].filter(
        (fulfillment) => fulfillmentOwners.get(fulfillment.id) === active.username,
      )
      if (status !== null) items = items.filter((f) => f.status === status)
      return HttpResponse.json({ items })
    }),

    http.get('/api/me/items', () => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const items = [...(ownedItemsByAccount.get(active.username) ?? [])].sort(
        (a, b) => Date.parse(b.acquiredAt) - Date.parse(a.acquiredAt),
      )
      return HttpResponse.json({ items }, { status: 200 })
    }),

    http.post('/api/fulfillments/:fulfillmentId/sign', ({ request, params }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.signFailure) {
        return jsonError(
          resolved.signFailure.status,
          resolved.signFailure.code,
          resolved.signFailure.message,
        )
      }
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const id = Number(params.fulfillmentId)
      const fulfillment = fulfillments.get(id)
      if (!fulfillment || fulfillmentOwners.get(id) !== active.username) {
        return jsonError(404, 'FULFILLMENT_NOT_FOUND', '履约单不存在，或不属于当前账号')
      }
      const signable = fulfillment.kind === 'PHYSICAL' &&
        (fulfillment.status === 'SHIPPED' || fulfillment.status === 'SIGNED')
      if (!signable) {
        return jsonError(409, 'FULFILLMENT_NOT_SIGNABLE', '这个履约单现在不能签收')
      }
      if (fulfillment.status !== 'SIGNED') {
        fulfillment.status = 'SIGNED'
        fulfillment.signedAt = now()
        fulfillments.set(id, fulfillment)
      }
      return HttpResponse.json(fulfillment, { status: 200 })
    }),

    http.post('/api/refunds', async ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.refundFailure) {
        return jsonError(
          resolved.refundFailure.status,
          resolved.refundFailure.code,
          resolved.refundFailure.message,
        )
      }
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const body = (await request.json().catch(() => null)) as Partial<RefundCreateInput> | null
      if (body === null || typeof body.fulfillmentId !== 'number') {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }
      const reason = typeof body.reason === 'string' ? body.reason.trim() : ''
      if (reason === '' || reason.length > 200) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }
      const fulfillment = fulfillments.get(body.fulfillmentId)
      if (!fulfillment || fulfillmentOwners.get(fulfillment.id) !== active.username) {
        return jsonError(404, 'FULFILLMENT_NOT_FOUND', '履约单不存在，或不属于当前账号')
      }
      if (fulfillment.kind !== 'PHYSICAL') {
        return jsonError(409, 'REFUND_NOT_ALLOWED', '虚拟道具不支持退款申请')
      }
      if (hasOpenRefund(fulfillment.id)) {
        return jsonError(409, 'REFUND_ALREADY_OPEN', '这个履约单已有进行中的退款申请')
      }
      const amount = (fulfillment.items ?? []).reduce(
        (sum, item) => sum + item.unitPrice * item.quantity,
        0,
      )
      const created: Refund = {
        refundNo: nextRefundNo(),
        orderNo: fulfillment.orderNo,
        fulfillmentId: fulfillment.id,
        type: 'USER_REQUEST',
        status: 'REQUESTED',
        amount,
        reason,
        rejectReason: null,
        createdAt: now(),
        approvedAt: null,
        receivedAt: null,
        refundedAt: null,
      }
      refunds.set(created.refundNo, created)
      refundOwners.set(created.refundNo, active.username)
      return HttpResponse.json(created, { status: 201 })
    }),

    http.get('/api/refunds/:refundNo', ({ params }) => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const refundNo = String(params.refundNo)
      const refund = refunds.get(refundNo)
      if (!refund || refundOwners.get(refundNo) !== active.username) {
        return jsonError(404, 'REFUND_NOT_FOUND', '退款单不存在')
      }
      return HttpResponse.json(refund)
    }),

    http.get('/api/announcements', ({ request }) => {
      const url = new URL(request.url, 'http://localhost:3000')
      const pageRaw = Number(url.searchParams.get('page') ?? '1')
      const sizeRaw = Number(url.searchParams.get('size') ?? '20')
      const page = Number.isInteger(pageRaw) && pageRaw >= 1 ? pageRaw : 1
      const size = Number.isInteger(sizeRaw) && sizeRaw >= 1 ? sizeRaw : 20
      const sorted = sortedAnnouncements()
      const start = (page - 1) * size
      return HttpResponse.json({
        items: sorted.slice(start, start + size).map(toAnnouncementSummary),
        page,
        size,
        total: sorted.length,
      })
    }),

    http.get('/api/announcements/:announcementId', ({ params }) => {
      const announcement = initialAnnouncements.find(
        (item) => item.id === Number(params.announcementId),
      )
      if (!announcement) {
        return jsonError(404, 'ANNOUNCEMENT_NOT_FOUND', '公告不存在')
      }
      return HttpResponse.json(announcement)
    }),

    http.get('/api/events', () => {
      return HttpResponse.json({ items: sortedEvents().map(toEventSummary) })
    }),

    http.get('/api/events/:eventId', ({ params }) => {
      const event = initialEvents.find((item) => item.id === Number(params.eventId))
      if (!event) {
        return jsonError(404, 'EVENT_NOT_FOUND', '活动不存在')
      }
      return HttpResponse.json(toEvent(event))
    }),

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
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      const id = Number(params.campaignId)
      if (resolved.campaignDetail) return detailWithReserved(resolved.campaignDetail, id)

      if (id === 3) return detailWithReserved(flashCampaignLimitReached, id)
      if (id === 4) return detailWithReserved(flashAnonymousCampaign, id)
      if (id === 2) return detailWithReserved(discountCampaign, id)
      if (id === 1) return detailWithReserved(flashCampaign, id)
      return jsonError(404, 'CAMPAIGN_NOT_FOUND', '场次不存在')
    }),

    http.post('/api/campaigns/:campaignId/claim', ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.claimFailure) {
        return jsonError(
          resolved.claimFailure.status,
          resolved.claimFailure.code,
          resolved.claimFailure.message,
        )
      }

      const claim: ClaimResult = {
        orderNo: nextOrderNo(),
        collectibleNumber: '0427',
        payDeadline: new Date(Date.now() + 900_000).toISOString(),
        serverTime: now(),
      }
      const active = getActiveAccount()
      if (active) {
        orders.set(claim.orderNo, {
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
      reservedByCampaign.set(Number(params.campaignId), true)
      return new HttpResponse(null, { status: 204 })
    }),

    http.delete('/api/campaigns/:campaignId/reserve', ({ params }) => {
      reservedByCampaign.set(Number(params.campaignId), false)
      return new HttpResponse(null, { status: 204 })
    }),

    http.get('/api/orders', () => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const items = [...orders.values()]
        .filter((order) => order.owner === active.username)
        .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        .map(toOrder)
      return HttpResponse.json({ items })
    }),

    http.get('/api/orders/:orderNo', ({ params }) => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const order = orders.get(String(params.orderNo))
      if (!order || order.owner !== active.username) {
        return jsonError(404, 'ORDER_NOT_FOUND', '订单不存在')
      }
      return HttpResponse.json(toOrder(order))
    }),

    http.post('/api/orders', async ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.orderFailure) {
        return jsonError(
          resolved.orderFailure.status,
          resolved.orderFailure.code,
          resolved.orderFailure.message,
        )
      }
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }

      const body = (await request.json().catch(() => null)) as
        | Partial<paths['/orders']['post']['requestBody']['content']['application/json']>
        | null
      const requestedItems = body?.items
      if (!Array.isArray(requestedItems) || requestedItems.length === 0) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }

      const items: Order['items'] = []
      const quantityBySku = new Map<number, number>()
      for (const line of requestedItems) {
        if (
          typeof line !== 'object' ||
          line === null ||
          !Number.isInteger(line.skuId) ||
          !Number.isInteger(line.quantity) ||
          line.quantity < 1
        ) {
          return jsonError(400, 'BAD_REQUEST', '参数不合法')
        }
        const found = resolveSku(line.skuId)
        if (!found) {
          return jsonError(400, 'BAD_REQUEST', '参数不合法')
        }
        quantityBySku.set(line.skuId, (quantityBySku.get(line.skuId) ?? 0) + line.quantity)
        items.push({
          productId: found.product.id,
          productName: found.product.name,
          skuId: found.sku.id,
          skuName: found.sku.name,
          kind: found.product.kind,
          quantity: line.quantity,
          unitPrice: found.sku.price,
          collectibleNumber: found.product.limited ? '0427' : null,
        })
      }

      for (const [skuId, quantity] of quantityBySku) {
        const available = resolveSku(skuId)?.sku.stock ?? 0
        if (quantity > available) {
          return jsonError(409, 'STOCK_INSUFFICIENT', '库存不足')
        }
      }

      const hasPhysical = items.some((item) => item.kind === 'PHYSICAL')
      const addressId = body?.addressId
      if (hasPhysical && (addressId === undefined || addressId === null)) {
        return jsonError(400, 'ADDRESS_REQUIRED', '包含实体商品时必须选择收货地址')
      }
      if (hasPhysical && (typeof addressId !== 'number' || !addresses.has(addressId))) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }

      const amount = items.reduce((sum, item) => sum + item.unitPrice * item.quantity, 0)
      const created: SeedOrder = {
        orderNo: nextOrderNo(),
        owner: active.username,
        status: 'PENDING_PAYMENT',
        amount,
        freight: calculateFreight(items),
        payDeadline: new Date(Date.now() + 900_000).toISOString(),
        secondsLeft: 900,
        serverTime: now(),
        closeReason: null,
        createdAt: now(),
        addressId: hasPhysical ? (addressId as number) : undefined,
        items,
      }
      orders.set(created.orderNo, created)
      return HttpResponse.json(toOrder(created), { status: 201 })
    }),

    http.post('/api/orders/:orderNo/cancel', ({ params }) => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const order = orders.get(String(params.orderNo))
      if (!order || order.owner !== active.username) {
        return jsonError(404, 'ORDER_NOT_FOUND', '订单不存在')
      }
      if (order.status !== 'PENDING_PAYMENT') {
        return jsonError(409, 'ORDER_NOT_CANCELLABLE', '订单已支付或已关闭')
      }
      order.status = 'CLOSED'
      order.closeReason = 'CANCELLED'
      order.secondsLeft = null
      order.payDeadline = null
      order.serverTime = now()
      return HttpResponse.json(toOrder(order))
    }),

    http.post('/api/orders/:orderNo/pay', ({ params }) => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const order = orders.get(String(params.orderNo))
      if (!order || order.owner !== active.username) {
        return jsonError(404, 'ORDER_NOT_FOUND', '订单不存在')
      }
      if (order.status === 'CLOSED') {
        return jsonError(409, 'ORDER_NOT_PAYABLE', '订单已关闭，无法支付')
      }
      const firstPayment = order.status !== 'PAID'
      order.status = 'PAID'
      order.secondsLeft = null
      order.payDeadline = null
      order.closeReason = null
      order.serverTime = now()
      if (firstPayment) {
        const library = ownedItemsByAccount.get(active.username) ?? []
        for (const item of order.items) {
          if (item.kind !== 'VIRTUAL') continue
          library.push({
            productId: item.productId,
            productName: item.productName,
            kind: item.kind,
            coverUrl: catalogProducts.get(item.productId)?.coverUrl,
            collectibleNumber: item.collectibleNumber ?? null,
            acquiredAt: now(),
          })
        }
        ownedItemsByAccount.set(active.username, library)
      }
      return HttpResponse.json(
        {
          tradeNo: `T${order.orderNo}`,
          amount: order.amount,
          payUrl: `/payment/pay?tradeNo=T${order.orderNo}`,
        },
        { status: 200 },
      )
    }),

    http.post('/api/auth/register', async ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.registerFailure) {
        return jsonError(
          resolved.registerFailure.status,
          resolved.registerFailure.code,
          resolved.registerFailure.message,
        )
      }
      const body = (await request.json().catch(() => null)) as Partial<RegisterInput> | null
      const username = typeof body?.username === 'string' ? body.username : ''
      const password = typeof body?.password === 'string' ? body.password : ''
      if (
        username.length < USERNAME_MIN_LENGTH ||
        username.length > USERNAME_MAX_LENGTH ||
        !USERNAME_PATTERN.test(username) ||
        password.length < PASSWORD_MIN_LENGTH ||
        password.length > PASSWORD_MAX_LENGTH
      ) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }
      if (identityState.accounts.some((account) => account.username === username)) {
        return jsonError(409, 'USERNAME_TAKEN', '这个用户名已经被占用')
      }
      const nextId =
        identityState.accounts.length === 0
          ? 1
          : Math.max(...identityState.accounts.map((account) => account.id)) + 1
      const created: SeedAccount = {
        id: nextId,
        username,
        password,
        realNameVerified: false,
      }
      identityState.accounts.push(created)
      identityState.activeUsername = created.username
      persistIdentity()
      return HttpResponse.json(toMe(created), { status: 201 })
    }),

    http.post('/api/auth/login', async ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.loginFailure) {
        return jsonError(
          resolved.loginFailure.status,
          resolved.loginFailure.code,
          resolved.loginFailure.message,
        )
      }
      const body = (await request.json().catch(() => null)) as Partial<LoginInput> | null
      const username = typeof body?.username === 'string' ? body.username : ''
      const password = typeof body?.password === 'string' ? body.password : ''
      if (username.trim() === '' || password === '') {
        return jsonError(401, 'BAD_CREDENTIALS', '用户名或密码不对')
      }
      const account = identityState.accounts.find((item) => item.username === username)
      if (!account || account.password !== password) {
        return jsonError(401, 'BAD_CREDENTIALS', '用户名或密码不对')
      }
      identityState.activeUsername = account.username
      persistIdentity()
      return HttpResponse.json(toMe(account), { status: 200 })
    }),

    http.post('/api/auth/logout', ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.logoutFailure) {
        return jsonError(
          resolved.logoutFailure.status,
          resolved.logoutFailure.code,
          resolved.logoutFailure.message,
        )
      }
      if (!getActiveAccount()) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      identityState.activeUsername = null
      persistIdentity()
      return new HttpResponse(null, { status: 204 })
    }),

    http.put('/api/me/real-name', async ({ request }) => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const body = (await request.json().catch(() => null)) as Partial<RealNameInput> | null
      const realName = typeof body?.realName === 'string' ? body.realName.trim() : ''
      const idNumber = typeof body?.idNumber === 'string' ? body.idNumber.trim() : ''
      if (realName === '' || idNumber === '') {
        return jsonError(400, 'BAD_REQUEST', '姓名与证件号不能为空')
      }
      if (active.realNameVerified) {
        return jsonError(409, 'REAL_NAME_ALREADY_SET', '实名信息已提交，不能修改')
      }
      active.realNameVerified = true
      active.realName = realName
      active.idNumberTail = idNumber.slice(-4)
      persistIdentity()
      return HttpResponse.json(toMe(active), { status: 200 })
    }),

    http.put('/api/me/password', async ({ request }) => {
      const resolved = resolveScenario(request, registry)
      if (resolved instanceof Response) return resolved
      if (resolved.passwordFailure) {
        return jsonError(
          resolved.passwordFailure.status,
          resolved.passwordFailure.code,
          resolved.passwordFailure.message,
        )
      }
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const body = (await request.json().catch(() => null)) as Partial<ChangePasswordInput> | null
      const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''
      if (
        currentPassword.length < 1 ||
        currentPassword.length > PASSWORD_MAX_LENGTH ||
        newPassword.length < PASSWORD_MIN_LENGTH ||
        newPassword.length > PASSWORD_MAX_LENGTH ||
        newPassword === currentPassword
      ) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }
      if (currentPassword !== active.password) {
        return jsonError(400, 'INVALID_CURRENT_PASSWORD', '当前密码不正确')
      }
      active.password = newPassword
      identityState.activeUsername = null
      persistIdentity()
      return new HttpResponse(null, { status: 204 })
    }),

    http.get('/api/me', () => {
      const active = getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      return HttpResponse.json(toMe(active), { status: 200 })
    }),
  ]
}

export const handlers = createHandlers()
