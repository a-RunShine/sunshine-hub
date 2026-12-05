import { getOwnedItems, type OwnedItem } from '@/api/items'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { ProductKindMark } from '@/components/product/ProductKindMark'
import { useResource } from '@/hooks/useResource'
import { formatDateTime } from '@/lib/format'

function OwnedItemCard({ item }: { readonly item: OwnedItem }) {
  return (
    <li className="relative overflow-hidden border-y border-line bg-[#131715] px-6 py-5">
      <div className="flex min-h-[24px] flex-wrap items-center justify-between gap-2">
        <ProductKindMark kind={item.kind} />
        {item.collectibleNumber !== null && item.collectibleNumber !== undefined && (
          <span className="inline-flex items-center gap-1.5 border border-accent/60 px-2 py-0.5 text-[12px] font-medium text-accent">
            收藏编号
            <span className="tabular-nums tracking-[0.08em]">{item.collectibleNumber}</span>
          </span>
        )}
      </div>

      <h2 className="mt-4 text-[20px] font-semibold leading-[1.25] tracking-[-0.01em] text-foreground">
        {item.productName}
      </h2>

      <div className="mt-3 flex items-center gap-2 text-[12px] text-muted">
        <span>获得时间</span>
        <time dateTime={item.acquiredAt} className="tabular-nums">
          {formatDateTime(item.acquiredAt)}
        </time>
      </div>
    </li>
  )
}

export default function ItemLibraryPage() {
  const owned = useResource((signal) => getOwnedItems(signal), [])
  const items = owned.state.status === 'ready' ? owned.state.data : []

  return (
    <div>
      <SectionHeader
        as="h1"
        title="我的道具库"
        className="mb-3"
        right={
          items.length > 0 ? (
            <span className="text-[13px] font-medium tabular-nums text-[#c4cac6]">
              共 {items.length} 件
            </span>
          ) : null
        }
      />

      <p className="mb-5 text-[13px] text-[#c4cac6]">
        虚拟道具与限量藏品 · 限量藏品带收藏编号
      </p>

      {owned.state.status === 'loading' && <PageState variant="loading" />}
      {owned.state.status === 'error' && (
        <PageState variant="error" message={owned.state.message} onRetry={owned.reload} />
      )}
      {owned.state.status === 'ready' && items.length === 0 && <PageState variant="empty" />}

      {items.length > 0 && (
        <ul aria-label="我的道具库列表" className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
          {items.map((item) => (
            <OwnedItemCard key={`${item.productId}-${item.acquiredAt}`} item={item} />
          ))}
        </ul>
      )}
    </div>
  )
}
