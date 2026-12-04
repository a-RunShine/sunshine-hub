import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import { createHandlers } from './handlers'

const ORIGIN = 'http://localhost:3000'

const server = setupServer(...createHandlers())

beforeAll(() => server.listen({ onUnhandledRequest: 'error' }))
beforeEach(() => server.resetHandlers(...createHandlers()))
afterEach(() => server.resetHandlers())
afterAll(() => server.close())

interface SubjectBody {
  id: number
  name: string
  kind: string
  sortOrder: number
}

interface ProductListBody {
  items: Array<{ id: number; name: string; subjectIds: number[]; kind: string }>
  page: number
  size: number
  total: number
}

async function getJson<T>(path: string): Promise<T> {
  const res = await fetch(`${ORIGIN}${path}`)
  expect(res.status).toBe(200)
  return (await res.json()) as T
}

function jsonBody(body: unknown): RequestInit {
  return {
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify(body),
  }
}

describe('游戏主体资源与检索契约', () => {
  it('GET /subjects 按 sortOrder 升序返回全部主体，并支持 kind 过滤', async () => {
    const all = await getJson<SubjectBody[]>('/api/subjects')
    expect(all.map((subject) => subject.id)).toEqual([1, 2, 3, 4, 5, 6, 7])
    expect(all[0]).toMatchObject({ name: 'AWP', kind: 'FIREARM' })

    const firearms = await getJson<SubjectBody[]>('/api/subjects?kind=FIREARM')
    expect(firearms.map((subject) => subject.name)).toEqual(['AWP', 'M4A1', 'Vector', 'AK-47'])
    expect(firearms.every((subject) => subject.kind === 'FIREARM')).toBe(true)

    const characters = await getJson<SubjectBody[]>('/api/subjects?kind=CHARACTER')
    expect(characters.map((subject) => subject.name)).toEqual(['铁驭', '幽影'])
  })

  it('分类与商品都带形态归属：GET /categories?kind= 只返回对应形态', async () => {
    const virtual = await getJson<Array<{ id: number; kind: string }>>('/api/categories?kind=VIRTUAL')
    expect(virtual.map((category) => category.id)).toEqual([1, 2])
    expect(virtual.every((category) => category.kind === 'VIRTUAL')).toBe(true)

    const physical = await getJson<Array<{ id: number; kind: string }>>('/api/categories?kind=PHYSICAL')
    expect(physical.map((category) => category.id)).toEqual([3, 4, 5])
  })

  it('商品覆盖 0、1、2+ 个游戏主体，摘要返回 subjectIds 数组', async () => {
    const body = await getJson<ProductListBody>('/api/products?size=50')
    const byId = new Map(body.items.map((product) => [product.id, product]))
    expect(byId.get(3)?.subjectIds).toEqual([])
    expect(byId.get(4)?.subjectIds).toEqual([1])
    expect(byId.get(6)?.subjectIds).toEqual([1, 2])
  })

  it('keyword 对名称与描述做不区分大小写的子串匹配，首尾空白视为未提供', async () => {
    const byName = await getJson<ProductListBody>('/api/products?keyword=%E7%A3%81%E8%BD%A8%E5%85%85%E8%83%BD')
    expect(byName.items.map((product) => product.id)).toEqual([4])

    const byDescription = await getJson<ProductListBody>('/api/products?keyword=m4a1')
    expect(byDescription.items.map((product) => product.id)).toEqual([1, 6])

    const blank = await getJson<ProductListBody>('/api/products?keyword=%20%20')
    expect(blank.total).toBe(6)
  })

  it('subjectId、limited、categoryId、kind 与 keyword 按 AND 组合，并支持分页', async () => {
    const bySubject = await getJson<ProductListBody>('/api/products?subjectId=1')
    expect(bySubject.items.map((product) => product.id)).toEqual([4, 6])

    const limited = await getJson<ProductListBody>('/api/products?limited=true')
    expect(limited.items.map((product) => product.id)).toEqual([4, 1, 2, 6])

    const nonLimited = await getJson<ProductListBody>('/api/products?limited=false')
    expect(nonLimited.items.map((product) => product.id)).toEqual([5, 3])

    const combined = await getJson<ProductListBody>(
      '/api/products?kind=VIRTUAL&categoryId=1&subjectId=2&keyword=%E5%8F%8C%E6%9E%AA&limited=true',
    )
    expect(combined.items.map((product) => product.id)).toEqual([6])

    const pageTwo = await getJson<ProductListBody>('/api/products?kind=VIRTUAL&page=2&size=2')
    expect(pageTwo.page).toBe(2)
    expect(pageTwo.size).toBe(2)
    expect(pageTwo.total).toBe(4)
    expect(pageTwo.items.map((product) => product.id)).toEqual([1, 6])
  })
})

describe('管理端游戏主体维护', () => {
  it('POST /admin/subjects 创建后可被 GET /subjects 读到', async () => {
    const created = await fetch(`${ORIGIN}/api/admin/subjects`, {
      method: 'POST',
      ...jsonBody({ name: 'M9 刺刀', kind: 'MELEE', sortOrder: 8 }),
    })
    expect(created.status).toBe(201)
    const subject = (await created.json()) as SubjectBody
    expect(subject).toMatchObject({ name: 'M9 刺刀', kind: 'MELEE', sortOrder: 8 })

    const list = await getJson<SubjectBody[]>('/api/subjects?kind=MELEE')
    expect(list.map((item) => item.name)).toEqual(['暗夜爪刀', 'M9 刺刀'])
  })

  it('PUT /admin/subjects/{id} 改名与排序，404 表示主体不存在', async () => {
    const updated = await fetch(`${ORIGIN}/api/admin/subjects/5`, {
      method: 'PUT',
      ...jsonBody({ name: '暗夜爪刀 · 典藏', kind: 'MELEE', sortOrder: 0 }),
    })
    expect(updated.status).toBe(200)
    expect(await updated.json()).toMatchObject({ id: 5, name: '暗夜爪刀 · 典藏', sortOrder: 0 })

    const missing = await fetch(`${ORIGIN}/api/admin/subjects/999`, {
      method: 'PUT',
      ...jsonBody({ name: '不存在', kind: 'MELEE', sortOrder: 1 }),
    })
    expect(missing.status).toBe(404)
    expect((await missing.json()).code).toBe('SUBJECT_NOT_FOUND')
  })

  it('删除被商品引用的主体回 409 SUBJECT_IN_USE；删除未被引用的主体回 204', async () => {
    const inUse = await fetch(`${ORIGIN}/api/admin/subjects/1`, { method: 'DELETE' })
    expect(inUse.status).toBe(409)
    expect((await inUse.json()).code).toBe('SUBJECT_IN_USE')

    const unreferenced = await fetch(`${ORIGIN}/api/admin/subjects/4`, { method: 'DELETE' })
    expect(unreferenced.status).toBe(204)

    const missing = await fetch(`${ORIGIN}/api/admin/subjects/999`, { method: 'DELETE' })
    expect(missing.status).toBe(404)
    expect((await missing.json()).code).toBe('SUBJECT_NOT_FOUND')
  })
})

describe('管理端商品整体更新', () => {
  it('PUT /admin/products/{id} 可迁移分类与游戏主体，返回更新后的详情', async () => {
    const res = await fetch(`${ORIGIN}/api/admin/products/1`, {
      method: 'PUT',
      ...jsonBody({
        name: '暗夜猎手 限定皮肤',
        kind: 'VIRTUAL',
        categoryId: 2,
        subjectIds: [2, 1, 2],
        description: '迁移后的描述',
        coverUrl: '/assets/rifle-trim.png',
      }),
    })
    expect(res.status).toBe(200)
    const detail = (await res.json()) as { categoryId: number; subjectIds: number[] }
    expect(detail.categoryId).toBe(2)
    expect(detail.subjectIds).toEqual([1, 2])

    const list = await getJson<ProductListBody>('/api/products?categoryId=2')
    expect(list.items.map((product) => product.id)).toEqual([1])
  })

  it('商品形态与分类不一致回 400 CATEGORY_KIND_MISMATCH', async () => {
    const res = await fetch(`${ORIGIN}/api/admin/products/1`, {
      method: 'PUT',
      ...jsonBody({
        name: '暗夜猎手 限定皮肤',
        kind: 'PHYSICAL',
        categoryId: 1,
        subjectIds: [1],
        description: '形态不一致',
        coverUrl: '',
      }),
    })
    expect(res.status).toBe(400)
    expect((await res.json()).code).toBe('CATEGORY_KIND_MISMATCH')
  })

  it('引用不存在的游戏主体回 404 SUBJECT_NOT_FOUND，商品不存在回 404 PRODUCT_NOT_FOUND', async () => {
    const missingSubject = await fetch(`${ORIGIN}/api/admin/products/1`, {
      method: 'PUT',
      ...jsonBody({
        name: '暗夜猎手 限定皮肤',
        kind: 'VIRTUAL',
        categoryId: 1,
        subjectIds: [999],
        description: '',
        coverUrl: '',
      }),
    })
    expect(missingSubject.status).toBe(404)
    expect((await missingSubject.json()).code).toBe('SUBJECT_NOT_FOUND')

    const missingProduct = await fetch(`${ORIGIN}/api/admin/products/999`, {
      method: 'PUT',
      ...jsonBody({
        name: '不存在',
        kind: 'VIRTUAL',
        categoryId: 1,
        subjectIds: [],
        description: '',
        coverUrl: '',
      }),
    })
    expect(missingProduct.status).toBe(404)
    expect((await missingProduct.json()).code).toBe('PRODUCT_NOT_FOUND')
  })
})
