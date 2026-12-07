import type { Announcement, Event } from '../types'

export const initialAnnouncements: Announcement[] = [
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

export type EventSeed = Omit<Event, 'serverTime'>

export const initialEvents: EventSeed[] = [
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
