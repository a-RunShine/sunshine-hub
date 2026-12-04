import { useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import {
  getCategories,
  getProducts,
  getSubjects,
  type Category,
  type ProductKind,
  type ProductSummary,
  type Subject,
  type SubjectKind,
} from '@/api/catalog'
import { ActionButton } from '@/components/common/ActionButton'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { SubjectDirectory } from '@/components/catalog/SubjectDirectory'
import { ProductCard } from '@/components/product/ProductCard'
import { useResource } from '@/hooks/useResource'
import { cn } from '@/lib/utils'

const PAGE_SIZE = 12
const DIRECTORY_SNAPSHOT_SIZE = 50

interface StorefrontMeta {
  readonly title: string
  readonly cue: string
}

const STOREFRONT: Record<ProductKind, StorefrontMeta> = {
  VIRTUAL: {
    title: '游戏道具',
    cue: '游戏内虚拟道具 · 秒到道具库 · 同账号限购 1 件',
  },
  PHYSICAL: {
    title: '实体周边',
    cue: '实体周边 · 选规格尺码 · 快递配送 · 满额包邮',
  },
}

interface CatalogPageProps {
  readonly kind: ProductKind
}

function parsePositiveInt(value: string | null): number | undefined {
  if (value === null) return undefined
  const parsed = Number(value)
  return Number.isInteger(parsed) && parsed > 0 ? parsed : undefined
}

function directoryCounts(
  items: readonly ProductSummary[],
  subjectById: ReadonlyMap<number, Subject>,
): { perSubject: Map<number, number>; perKind: Map<SubjectKind, number> } {
  const perSubject = new Map<number, number>()
  const perKind = new Map<SubjectKind, number>()
  for (const product of items) {
    for (const subjectId of product.subjectIds) {
      perSubject.set(subjectId, (perSubject.get(subjectId) ?? 0) + 1)
    }
    const kinds = new Set<SubjectKind>()
    for (const subjectId of product.subjectIds) {
      const kind = subjectById.get(subjectId)?.kind
      if (kind !== undefined) kinds.add(kind)
    }
    for (const kind of kinds) {
      perKind.set(kind, (perKind.get(kind) ?? 0) + 1)
    }
  }
  return { perSubject, perKind }
}

export default function CatalogPage({ kind }: CatalogPageProps) {
  const [searchParams, setSearchParams] = useSearchParams()
  const [railOpen, setRailOpen] = useState(false)

  const categoryId = parsePositiveInt(searchParams.get('categoryId'))
  const subjectId = parsePositiveInt(searchParams.get('subjectId'))
  const page = parsePositiveInt(searchParams.get('page')) ?? 1
  const keyword = searchParams.get('keyword') ?? ''
  const limited = searchParams.get('limited') === 'true'
  const normalizedKeyword = keyword.trim().toLowerCase()

  const categories = useResource<Category[]>(() => getCategories(kind), [kind])
  const subjects = useResource<Subject[]>(() => getSubjects(), [])
  const snapshot = useResource(
    () => getProducts({ kind, size: DIRECTORY_SNAPSHOT_SIZE }),
    [kind],
  )
  const products = useResource(
    () =>
      getProducts({
        kind,
        categoryId,
        subjectId,
        keyword: normalizedKeyword,
        limited: limited ? true : undefined,
        page,
        size: PAGE_SIZE,
      }),
    [kind, categoryId, subjectId, normalizedKeyword, limited, page],
  )

  const subjectById = useMemo(() => {
    const list = subjects.state.status === 'ready' ? subjects.state.data : []
    return new Map(list.map((subject) => [subject.id, subject]))
  }, [subjects.state])

  const counts = useMemo(() => {
    const items = snapshot.state.status === 'ready' ? snapshot.state.data.items : []
    return directoryCounts(items, subjectById)
  }, [snapshot.state, subjectById])

  const directoryTotal = snapshot.state.status === 'ready' ? snapshot.state.data.total : 0
  const subjectList = subjects.state.status === 'ready' ? subjects.state.data : []

  function updateFilter(key: string, value: string | undefined) {
    const next = new URLSearchParams(searchParams)
    if (value === undefined || value === '') next.delete(key)
    else next.set(key, value)
    next.delete('page')
    setSearchParams(next)
  }

  function selectCategory(nextCategoryId: number | undefined) {
    updateFilter('categoryId', nextCategoryId === undefined ? undefined : String(nextCategoryId))
  }

  function selectSubject(nextSubjectId: number | undefined) {
    updateFilter('subjectId', nextSubjectId === undefined ? undefined : String(nextSubjectId))
    setRailOpen(false)
  }

  function toggleLimited() {
    updateFilter('limited', limited ? undefined : 'true')
  }

  function updateKeyword(value: string) {
    updateFilter('keyword', value)
  }

  function resetFilters() {
    const next = new URLSearchParams(searchParams)
    for (const key of ['categoryId', 'subjectId', 'keyword', 'limited', 'page']) next.delete(key)
    setSearchParams(next)
  }

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(searchParams)
    if (nextPage <= 1) next.delete('page')
    else next.set('page', String(nextPage))
    setSearchParams(next)
  }

  const pageData = products.state.status === 'ready' ? products.state.data : null
  const visibleItems = pageData ? pageData.items : []
  const totalPages = pageData ? Math.max(1, Math.ceil(pageData.total / pageData.size)) : 1
  const hasAnyFilter =
    categoryId !== undefined ||
    subjectId !== undefined ||
    normalizedKeyword !== '' ||
    limited
  const isHybridDefault = !hasAnyFilter && page === 1 && visibleItems.length >= 4
  const activeSubjectName =
    subjectId !== undefined ? subjectById.get(subjectId)?.name ?? '已选主题' : '全部主题'

  return (
    <div>
      <SectionHeader
        as="h1"
        title={STOREFRONT[kind].title}
        className="mb-3"
        right={
          <label className="search-chamfer relative flex w-full items-center border border-[#2b322e] bg-[#111513] transition-colors focus-within:border-accent sm:w-[340px]">
            <span className="pl-3.5 pr-2 text-muted" aria-hidden="true">
              <svg width="15" height="15" viewBox="0 0 24 24" fill="none">
                <circle cx="11" cy="11" r="7" stroke="currentColor" strokeWidth="1.8" />
                <path d="M20 20L16.2 16.2" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" />
              </svg>
            </span>
            <input
              type="search"
              aria-label="搜索商品"
              value={keyword}
              onChange={(event) => updateKeyword(event.target.value)}
              placeholder="搜索商品名称或描述"
              className="h-[42px] w-full bg-transparent pr-12 text-[16px] text-foreground outline-none placeholder:text-faint sm:h-[40px] sm:text-[13px]"
            />
            {keyword.length > 0 && (
              <button
                type="button"
                onClick={() => updateKeyword('')}
                className="absolute right-3 text-[12px] text-muted transition-colors hover:text-accent"
              >
                清空
              </button>
            )}
          </label>
        }
      />

      <p className="mb-5 text-[13px] text-[#c4cac6]">{STOREFRONT[kind].cue}</p>

      <div className="mb-4 lg:hidden">
        <button
          type="button"
          aria-expanded={railOpen}
          onClick={() => setRailOpen((open) => !open)}
          className="flex w-full items-center justify-between border border-line bg-[#111513] px-4 py-2.5 text-[13px] font-medium text-foreground"
        >
          <span>游戏主体目录：{activeSubjectName}</span>
          <span aria-hidden="true" className="text-muted">
            {railOpen ? '收起 ▲' : '展开 ▼'}
          </span>
        </button>
      </div>

      <div className="grid grid-cols-1 gap-7 lg:grid-cols-[240px_minmax(0,1fr)] lg:items-start">
        <SubjectDirectory
          subjects={subjectList}
          perSubjectCounts={counts.perSubject}
          perKindCounts={counts.perKind}
          totalCount={directoryTotal}
          selectedSubjectId={subjectId}
          onSelectSubject={selectSubject}
          open={railOpen}
        />

        <div className="min-w-0">
          <section aria-label="分类与属性筛选" className="mb-5 border-b border-line pb-3">
            {categories.state.status === 'loading' && <PageState variant="loading" />}
            {categories.state.status === 'error' && (
              <PageState
                variant="error"
                message={categories.state.message}
                onRetry={categories.reload}
              />
            )}
            {categories.state.status === 'ready' && categories.state.data.length === 0 && (
              <PageState variant="empty" />
            )}
            {categories.state.status === 'ready' && categories.state.data.length > 0 && (
              <div
                role="group"
                aria-label="商品分类"
                className="flex max-w-full items-center gap-[clamp(18px,2.2vw,28px)] overflow-x-auto"
              >
                <button
                  type="button"
                  aria-pressed={categoryId === undefined}
                  onClick={() => selectCategory(undefined)}
                  className={cn(
                    'relative inline-flex h-[42px] shrink-0 items-center whitespace-nowrap pb-[6px] text-[14px] leading-5 transition-colors',
                    categoryId === undefined
                      ? 'font-semibold text-foreground'
                      : 'font-medium text-muted hover:text-foreground',
                  )}
                >
                  全部
                  {categoryId === undefined && (
                    <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />
                  )}
                </button>
                {categories.state.data.map((category) => {
                  const active = categoryId === category.id
                  return (
                    <button
                      key={category.id}
                      type="button"
                      aria-pressed={active}
                      onClick={() => selectCategory(category.id)}
                      className={cn(
                        'relative inline-flex h-[42px] shrink-0 items-center whitespace-nowrap pb-[6px] text-[14px] leading-5 transition-colors',
                        active
                          ? 'font-semibold text-foreground'
                          : 'font-medium text-muted hover:text-foreground',
                      )}
                    >
                      {category.name}
                      {active && <span className="absolute inset-x-0 bottom-0 h-0.5 bg-accent" />}
                    </button>
                  )
                })}
              </div>
            )}

            <div className="mt-3 flex flex-wrap items-center justify-between gap-3 border-t border-line/70 pt-3">
              <button
                type="button"
                aria-pressed={limited}
                onClick={toggleLimited}
                className={cn(
                  'rounded-[2px] border px-3 py-1 text-[13px] transition-colors',
                  limited
                    ? 'border-accent bg-accent/[0.1] font-semibold text-accent'
                    : 'border-line bg-ink-950 text-[#c4cac6] hover:border-[#3c4640] hover:text-foreground',
                )}
              >
                仅看限量
              </button>

              <div className="flex items-center gap-4">
                {pageData && (
                  <span
                    className="text-[13px] font-medium tabular-nums text-[#c4cac6]"
                    aria-live="polite"
                  >
                    共 {pageData.total} 件
                  </span>
                )}
                {hasAnyFilter && (
                  <ActionButton intent="link" onClick={resetFilters}>
                    清空全部筛选
                  </ActionButton>
                )}
              </div>
            </div>
          </section>

          <section aria-label="商品列表">
            {products.state.status === 'loading' && <PageState variant="loading" />}
            {products.state.status === 'error' && (
              <PageState
                variant="error"
                message={products.state.message}
                onRetry={products.reload}
              />
            )}
            {pageData && visibleItems.length === 0 && (
              <div className="flex flex-col items-center gap-3">
                <PageState variant="empty" />
                {hasAnyFilter && (
                  <ActionButton intent="secondary" onClick={resetFilters}>
                    清空搜索与筛选
                  </ActionButton>
                )}
              </div>
            )}
            {pageData && visibleItems.length > 0 && (
              <>
                {isHybridDefault ? (
                  <div key={`hybrid-${page}`} className="catalog-enter flex flex-col gap-6">
                    <ProductCard product={visibleItems[0]} variant="lead" />

                    <div className="grid grid-cols-1 gap-6 lg:grid-cols-[7fr_5fr]">
                      {visibleItems.slice(1, 3).map((product) => (
                        <ProductCard key={product.id} product={product} />
                      ))}
                    </div>

                    {visibleItems.length > 3 && (
                      <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                        {visibleItems.slice(3).map((product) => (
                          <ProductCard key={product.id} product={product} />
                        ))}
                      </div>
                    )}
                  </div>
                ) : (
                  <div
                    key={`${categoryId ?? 'all'}-${subjectId ?? 'all'}-${limited}-${normalizedKeyword}-${page}`}
                    className="catalog-enter grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3"
                  >
                    {visibleItems.map((product) => (
                      <ProductCard key={product.id} product={product} />
                    ))}
                  </div>
                )}

                {pageData.total > pageData.size && (
                  <nav
                    aria-label="分页导航"
                    className="mt-10 flex items-center justify-center gap-4 border-t border-line pt-6"
                  >
                    <ActionButton
                      intent="secondary"
                      disabled={page <= 1}
                      onClick={() => goToPage(page - 1)}
                    >
                      上一页
                    </ActionButton>
                    <span className="font-mono text-[13px] tabular-nums text-muted">
                      第 {page} / {totalPages} 页
                    </span>
                    <ActionButton
                      intent="secondary"
                      disabled={page >= totalPages}
                      onClick={() => goToPage(page + 1)}
                    >
                      下一页
                    </ActionButton>
                  </nav>
                )}
              </>
            )}
          </section>
        </div>
      </div>
    </div>
  )
}
