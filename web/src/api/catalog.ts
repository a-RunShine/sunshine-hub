import { client } from './client'
import { fetchAllPages } from '@/lib/fetchAllPages'
import type { components, paths } from '@/types/api'

export type Category = components['schemas']['Category']
export type CategoryKind = Category['kind']
export type Subject = components['schemas']['Subject']
export type SubjectKind = Subject['kind']
export type ProductSummary = components['schemas']['ProductSummary']
export type ProductDetail = components['schemas']['ProductDetail']
export type Sku = components['schemas']['Sku']
export type ProductKind = ProductSummary['kind']

export type ProductPage = paths['/products']['get']['responses']['200']['content']['application/json']

export interface ProductQueryParams {
  readonly categoryId?: number
  readonly kind?: ProductKind
  readonly keyword?: string
  readonly subjectId?: number
  readonly limited?: boolean
  readonly page?: number
  readonly size?: number
  readonly signal?: AbortSignal
}

export async function getCategories(kind?: ProductKind): Promise<Category[]> {
  const { data } = await client.get<Category[]>('/categories', {
    params: kind === undefined ? undefined : { kind },
  })
  return data
}

export async function getSubjects(kind?: SubjectKind): Promise<Subject[]> {
  const { data } = await client.get<Subject[]>('/subjects', {
    params: kind === undefined ? undefined : { kind },
  })
  return data
}

export async function getProductDetail(
  productId: string | number,
  signal?: AbortSignal,
): Promise<ProductDetail> {
  const { data } = await client.get<ProductDetail>(
    `/products/${encodeURIComponent(String(productId))}`,
    { signal },
  )
  return data
}

export async function getProducts(params: ProductQueryParams = {}): Promise<ProductPage> {
  const query: Record<string, number | string | boolean> = {}
  if (params.categoryId !== undefined) query.categoryId = params.categoryId
  if (params.kind !== undefined) query.kind = params.kind
  if (params.keyword !== undefined && params.keyword.trim() !== '') {
    query.keyword = params.keyword.trim()
  }
  if (params.subjectId !== undefined) query.subjectId = params.subjectId
  if (params.limited !== undefined) query.limited = params.limited
  if (params.page !== undefined) query.page = params.page
  if (params.size !== undefined) query.size = params.size

  const { data } = await client.get<ProductPage>('/products', {
    params: query,
    signal: params.signal,
  })
  return data
}

export async function getAllProducts(
  params: Omit<ProductQueryParams, 'page' | 'size' | 'signal'>,
  signal?: AbortSignal,
): Promise<ProductSummary[]> {
  return fetchAllPages(
    (page, size, pageSignal) => getProducts({ ...params, page, size, signal: pageSignal }),
    signal,
  )
}
