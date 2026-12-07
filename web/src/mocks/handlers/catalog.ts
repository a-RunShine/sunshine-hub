import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import type { MockContext } from './context'
import { jsonError } from './http'
import { failureResponse, resolveScenario } from './scenario'
import type { Category, CategoryInput, ProductInput, Subject, SubjectInput } from './types'

export function catalogHandlers(ctx: MockContext): HttpHandler[] {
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

      let filtered = [...ctx.catalogProducts.values()]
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
      const items = filtered.slice(start, start + size).map(ctx.toSummary)
      return HttpResponse.json({ items, page, size, total: filtered.length })
    }),

    http.get('/api/subjects', ({ request }) => {
      const url = new URL(request.url, 'http://localhost:3000')
      const kind = url.searchParams.get('kind')
      const sorted = [...ctx.subjects.values()]
        .filter((subject) => kind === null || subject.kind === kind)
        .sort((a, b) => a.sortOrder - b.sortOrder)
      return HttpResponse.json(sorted)
    }),

    http.get('/api/categories', ({ request }) => {
      const url = new URL(request.url, 'http://localhost:3000')
      const kind = url.searchParams.get('kind')
      const sorted = [...ctx.categories.values()]
        .filter((category) => kind === null || category.kind === kind)
        .sort((a, b) => a.sortOrder - b.sortOrder)
      return HttpResponse.json(sorted)
    }),

    http.get('/api/products/:productId', ({ params }) => {
      const product = ctx.catalogProducts.get(Number(params.productId))
      if (!product) {
        return HttpResponse.json(
          { code: 'PRODUCT_NOT_FOUND', message: '商品不存在' },
          { status: 404 },
        )
      }
      return HttpResponse.json(ctx.toDetail(product))
    }),

    http.post('/api/admin/categories', async ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'categoryFailure')
      if (failure) return failure
      const body = (await request.json()) as CategoryInput
      const created: Category = {
        id: ctx.nextCategoryId++,
        name: body.name,
        kind: body.kind,
        sortOrder: body.sortOrder,
      }
      ctx.categories.set(created.id, created)
      return HttpResponse.json(created, { status: 201 })
    }),

    http.put('/api/admin/categories/:categoryId', async ({ request, params }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'categoryFailure')
      if (failure) return failure
      const id = Number(params.categoryId)
      const existing = ctx.categories.get(id)
      if (!existing) {
        return jsonError(404, 'CATEGORY_NOT_FOUND', '分类不存在')
      }
      const body = (await request.json()) as CategoryInput
      const nextKind = body.kind ?? existing.kind
      const referenced = [...ctx.catalogProducts.values()].some((p) => p.categoryId === id)
      if (nextKind !== existing.kind && referenced) {
        return jsonError(409, 'CATEGORY_IN_USE', '分类下还有商品，不能改变商品形态')
      }
      const updated: Category = {
        ...existing,
        name: body.name,
        kind: nextKind,
        sortOrder: body.sortOrder,
      }
      ctx.categories.set(id, updated)
      return HttpResponse.json(updated, { status: 200 })
    }),

    http.delete('/api/admin/categories/:categoryId', ({ request, params }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'categoryFailure')
      if (failure) return failure
      const id = Number(params.categoryId)
      if (!ctx.categories.has(id)) {
        return jsonError(404, 'CATEGORY_NOT_FOUND', '分类不存在')
      }
      const referenced = [...ctx.catalogProducts.values()].some((p) => p.categoryId === id)
      if (referenced) {
        return jsonError(409, 'CATEGORY_IN_USE', '分类下还有商品，先迁移商品再删除')
      }
      ctx.categories.delete(id)
      return new HttpResponse(null, { status: 204 })
    }),

    http.post('/api/admin/subjects', async ({ request }) => {
      const body = (await request.json()) as SubjectInput
      const created: Subject = {
        id: ctx.nextSubjectId++,
        name: body.name,
        kind: body.kind,
        sortOrder: body.sortOrder,
      }
      ctx.subjects.set(created.id, created)
      return HttpResponse.json(created, { status: 201 })
    }),

    http.put('/api/admin/subjects/:subjectId', async ({ request, params }) => {
      const id = Number(params.subjectId)
      const existing = ctx.subjects.get(id)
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
      ctx.subjects.set(id, updated)
      return HttpResponse.json(updated, { status: 200 })
    }),

    http.delete('/api/admin/subjects/:subjectId', ({ params }) => {
      const id = Number(params.subjectId)
      if (!ctx.subjects.has(id)) {
        return jsonError(404, 'SUBJECT_NOT_FOUND', '游戏主体不存在')
      }
      const referenced = [...ctx.catalogProducts.values()].some((p) => p.subjectIds.includes(id))
      if (referenced) {
        return jsonError(409, 'SUBJECT_IN_USE', '游戏主体下还有商品，先迁移商品再删除')
      }
      ctx.subjects.delete(id)
      return new HttpResponse(null, { status: 204 })
    }),

    http.put('/api/admin/products/:productId', async ({ request, params }) => {
      const id = Number(params.productId)
      const existing = ctx.catalogProducts.get(id)
      if (!existing) {
        return jsonError(404, 'PRODUCT_NOT_FOUND', '商品不存在')
      }
      const body = (await request.json()) as ProductInput
      const category = ctx.categories.get(body.categoryId)
      if (!category) {
        return jsonError(404, 'CATEGORY_NOT_FOUND', '分类不存在')
      }
      if (category.kind !== body.kind) {
        return jsonError(400, 'CATEGORY_KIND_MISMATCH', '商品形态与分类不一致')
      }
      const subjectIds = [...new Set(body.subjectIds ?? [])].sort((a, b) => a - b)
      if (subjectIds.some((subjectId) => !ctx.subjects.has(subjectId))) {
        return jsonError(404, 'SUBJECT_NOT_FOUND', '游戏主体不存在')
      }
      const updated = {
        ...existing,
        name: body.name,
        kind: body.kind,
        categoryId: body.categoryId,
        subjectIds,
        description: body.description,
        coverUrl: body.coverUrl,
      }
      ctx.catalogProducts.set(id, updated)
      return HttpResponse.json(ctx.toDetail(updated), { status: 200 })
    }),
  ]
}
