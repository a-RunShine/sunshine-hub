import { useState } from 'react'
import { useNavigate, useParams } from 'react-router-dom'
import { getProductDetail } from '@/api/catalog'
import { getUpcomingCampaigns } from '@/api/campaign'
import { ApiError } from '@/api/client'
import { createOrder } from '@/api/orders'
import { AddressSelector } from '@/components/address/AddressSelector'
import { ActionButton, ActionLink } from '@/components/common/ActionButton'
import { DiagonalSurface } from '@/components/common/DiagonalSurface'
import { LimitedBadge } from '@/components/common/LimitedBadge'
import { PageState } from '@/components/common/PageState'
import { formatPrice } from '@/components/Price'
import { ProductCover } from '@/components/product/ProductCover'
import { ProductKindMark } from '@/components/product/ProductKindMark'
import { useResource } from '@/hooks/useResource'
import { cn } from '@/lib/utils'

const PRICE_STYLE = 'text-[30px] font-bold leading-none tabular-nums text-foreground'
const META_STYLE = 'text-[13px] font-medium text-[#c4cac6]'

function orderErrorMessage(error: unknown): string {
  if (error instanceof ApiError && error.code === 'STOCK_INSUFFICIENT') {
    return '库存不足，暂时无法下单'
  }
  if (error instanceof ApiError && error.code === 'ADDRESS_REQUIRED') {
    return '请选择收货地址'
  }
  return error instanceof ApiError ? error.message : '网络出了点问题，请稍后重试'
}

export default function ProductDetailPage() {
  const { productId = '' } = useParams<{ productId: string }>()
  const navigate = useNavigate()
  const detail = useResource((signal) => getProductDetail(productId, signal), [productId], {
    notFoundCode: 'PRODUCT_NOT_FOUND',
  })
  const upcoming = useResource(() => getUpcomingCampaigns(), [])
  const [selectedSkuId, setSelectedSkuId] = useState<number | null>(null)
  const [addressId, setAddressId] = useState<number | null>(null)
  const [submitting, setSubmitting] = useState(false)
  const [submitError, setSubmitError] = useState<string | null>(null)

  if (detail.state.status === 'loading') {
    return (
      <main className="mx-auto max-w-6xl px-6 py-10">
        <PageState variant="loading" />
      </main>
    )
  }

  if (detail.state.status === 'not-found') {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center gap-3 px-6 text-center">
        <h1 className="text-xl font-medium text-foreground">商品不存在</h1>
        <p className="text-sm text-muted">你要找的商品可能已下架，或链接有误。</p>
        <ActionLink to="/" intent="link">
          返回首页
        </ActionLink>
      </main>
    )
  }

  if (detail.state.status === 'error') {
    return (
      <main className="mx-auto flex min-h-[60vh] max-w-3xl flex-col items-center justify-center gap-4 px-6 text-center">
        <h1 className="text-xl font-medium text-foreground">暂时看不到这件商品</h1>
        <PageState variant="error" message={detail.state.message} onRetry={detail.reload} />
      </main>
    )
  }

  const product = detail.state.data
  const fallbackSku = product.skus.find((sku) => sku.stock > 0) ?? product.skus[0]
  const selectedSku = product.skus.find((sku) => sku.id === selectedSkuId) ?? fallbackSku

  if (selectedSku === undefined) {
    return (
      <main className="mx-auto max-w-3xl px-6 py-10">
        <PageState variant="empty" />
      </main>
    )
  }

  const coverProduct = { ...product, minPrice: selectedSku.price }
  const upcomingCampaign =
    upcoming.state.status === 'ready'
      ? upcoming.state.data.items.find((campaign) => campaign.productId === product.id)
      : undefined

  async function handleSubmit() {
    if (submitting || selectedSku.stock <= 0) return
    if (product.kind === 'PHYSICAL' && addressId === null) {
      setSubmitError('请选择收货地址')
      return
    }

    setSubmitting(true)
    setSubmitError(null)
    try {
      const order = await createOrder({
        items: [{ skuId: selectedSku.id, quantity: 1 }],
        ...(product.kind === 'PHYSICAL' && addressId !== null ? { addressId } : {}),
      })
      navigate(`/orders/${encodeURIComponent(order.orderNo)}`)
    } catch (error) {
      setSubmitError(orderErrorMessage(error))
    } finally {
      setSubmitting(false)
    }
  }

  return (
    <main className="mx-auto max-w-6xl px-6 py-10">
      <div className="grid grid-cols-1 gap-10 md:grid-cols-[minmax(0,1fr)_minmax(0,420px)]">
        <section className="relative flex min-h-[360px] items-center justify-center overflow-hidden border-y border-line bg-[#111513] px-8 py-12">
          <DiagonalSurface variant="band" />
          <div className="relative z-[2] flex h-[280px] items-center justify-center">
            <ProductCover product={coverProduct} placement="lead" />
          </div>
        </section>

        <section className="flex flex-col gap-6">
          <div className="flex flex-col gap-3">
            <div className="flex flex-wrap items-center gap-3">
              <ProductKindMark kind={product.kind} />
              <LimitedBadge limited={product.limited} variant="pill" />
            </div>
            <h1 className="text-[30px] font-bold leading-[1.15] tracking-[-0.02em] text-foreground">
              {product.name}
            </h1>
            <p className="text-[14px] leading-6 text-[#c4cac6]">{product.description}</p>
          </div>

          <div
            role="group"
            aria-label="当前规格"
            className="flex flex-wrap items-baseline gap-x-6 gap-y-2 border-y border-line py-4"
          >
            <div role="group" aria-label="当前价格">
              <span className={PRICE_STYLE}>{formatPrice(selectedSku.price)}</span>
            </div>
            <span className={cn(META_STYLE, selectedSku.stock <= 0 && 'text-danger')}>
              {selectedSku.stock > 0 ? `库存 ${selectedSku.stock}` : '无库存'}
            </span>
            {product.totalLimit !== null && product.totalLimit !== undefined && (
              <span className={META_STYLE}>限量 {product.totalLimit} 件</span>
            )}
            {product.purchaseLimit !== null && product.purchaseLimit !== undefined && (
              <span className={META_STYLE}>每账号限购 {product.purchaseLimit} 件</span>
            )}
          </div>

          <fieldset className="flex flex-col gap-2.5">
            <legend className="mb-1 text-[13px] font-medium text-foreground">规格</legend>
            {product.skus.map((sku) => {
              const selected = sku.id === selectedSku.id
              return (
                <label
                  key={sku.id}
                  className={cn(
                    'flex cursor-pointer items-center justify-between gap-3 rounded-[2px] border px-3.5 py-3 transition-colors',
                    selected
                      ? 'border-accent bg-accent/[0.06]'
                      : 'border-line bg-ink-950 hover:border-[#3c4640]',
                  )}
                >
                  <span className="flex items-center gap-3">
                    <input
                      type="radio"
                      name="sku"
                      value={sku.id}
                      checked={selected}
                      onChange={() => setSelectedSkuId(sku.id)}
                      className="accent-accent"
                    />
                    <span className="text-[14px] font-medium text-foreground">{sku.name}</span>
                  </span>
                  <span className="flex items-center gap-4">
                    <span className="text-[13px] tabular-nums text-[#c4cac6]">
                      {formatPrice(sku.price)}
                    </span>
                    <span
                      className={cn(
                        'text-[12px] tabular-nums',
                        sku.stock > 0 ? 'text-muted' : 'text-danger',
                      )}
                    >
                      {sku.stock > 0 ? `库存 ${sku.stock}` : '无库存'}
                    </span>
                  </span>
                </label>
              )
            })}
          </fieldset>

          {product.kind === 'PHYSICAL' && (
            <AddressSelector
              value={addressId}
              onChange={setAddressId}
              onCreateNew={() => navigate('/addresses')}
            />
          )}

          {submitError !== null && (
            <p role="alert" className="text-[13px] text-danger">
              {submitError}
            </p>
          )}

          <div className="flex flex-wrap items-center gap-4">
            <ActionButton
              disabled={
                submitting ||
                selectedSku.stock <= 0 ||
                (product.kind === 'PHYSICAL' && addressId === null)
              }
              onClick={() => void handleSubmit()}
            >
              {submitting ? '提交中…' : '立即下单'}
            </ActionButton>
            {upcomingCampaign !== undefined && (
              <ActionLink to={`/campaigns/${upcomingCampaign.id}`} intent="secondary">
                去抢购
                <span aria-hidden="true">→</span>
              </ActionLink>
            )}
          </div>
        </section>
      </div>
    </main>
  )
}
