import { Fragment, useEffect, useRef } from 'react'
import { getProducts } from '@/api/catalog'
import { getUpcomingCampaigns } from '@/api/campaign'
import { CampaignCard, formatStartAt } from '@/components/campaign/CampaignCard'
import { ActionLink } from '@/components/common/ActionButton'
import { CoverSilhouette } from '@/components/common/CoverSilhouette'
import { DiagonalSurface } from '@/components/common/DiagonalSurface'
import { PageState } from '@/components/common/PageState'
import { SectionHeader } from '@/components/common/SectionHeader'
import { useResource } from '@/hooks/useResource'
import { HomeAccordion } from './HomeAccordion'
import { HomeAnnouncementsPanel } from './HomeAnnouncementsPanel'
import { HomeCountdown } from './HomeCountdown'
import { HomeEventsBand } from './HomeEventsBand'

export default function HomePage() {
  const upcoming = useResource(() => getUpcomingCampaigns(), [])
  const products = useResource(() => getProducts({ size: 5 }), [])
  const weaponStageRef = useRef<HTMLDivElement | null>(null)

  useEffect(() => {
    const prefersReduced =
      typeof window.matchMedia === 'function' &&
      window.matchMedia('(prefers-reduced-motion: reduce)').matches
    if (prefersReduced) return

    let rafId = 0
    const syncParallax = () => {
      rafId = 0
      const el = weaponStageRef.current
      if (!el) return
      const offset = Math.min(72, Math.max(0, window.scrollY * 0.12))
      el.style.transform = `translate3d(0, ${offset.toFixed(1)}px, 0)`
    }
    const onScroll = () => {
      if (rafId === 0) rafId = window.requestAnimationFrame(syncParallax)
    }

    syncParallax()
    window.addEventListener('scroll', onScroll, { passive: true })
    return () => {
      window.removeEventListener('scroll', onScroll)
      if (rafId !== 0) window.cancelAnimationFrame(rafId)
    }
  }, [])

  const upcomingItems = upcoming.state.status === 'ready' ? upcoming.state.data.items : []
  const featured =
    upcomingItems.find((item) => item.type === 'FLASH') ?? upcomingItems[0] ?? null
  const rest = featured ? upcomingItems.filter((item) => item.id !== featured.id) : []

  const featuredProducts =
    products.state.status === 'ready' ? products.state.data.items.slice(0, 5) : []

  const heroTitleLines = featured ? featured.name.trim().split(/\s+/).filter(Boolean) : []

  return (
    <div>
      <section
        aria-labelledby={featured ? 'hero-title' : undefined}
        className="mx-auto w-full max-w-[1360px] px-[clamp(20px,4vw,48px)] py-4"
      >
        <div className="grid min-h-[calc(100vh-96px)] grid-cols-[minmax(0,72fr)_minmax(0,28fr)] grid-rows-[minmax(460px,1fr)_clamp(180px,23vh,210px)] gap-4 max-[1080px]:min-h-0 max-[1080px]:grid-cols-1 max-[1080px]:grid-rows-none">
          <div className="relative flex min-h-[460px] flex-col justify-end overflow-hidden border border-line bg-ink-950 max-[1080px]:min-h-[420px]">
            {upcoming.state.status === 'loading' && (
              <div className="flex flex-1 items-center justify-center">
                <PageState variant="loading" />
              </div>
            )}
            {upcoming.state.status === 'error' && (
              <div className="flex flex-1 items-center justify-center">
                <PageState
                  variant="error"
                  message={upcoming.state.message}
                  onRetry={upcoming.reload}
                />
              </div>
            )}
            {upcoming.state.status === 'ready' && featured === null && (
              <div className="flex flex-1 items-center justify-center">
                <PageState variant="empty" />
              </div>
            )}

            {featured && (
              <>
                <DiagonalSurface variant="hero" className="z-[1]" />

                <div
                  ref={weaponStageRef}
                  className="pointer-events-none absolute right-[clamp(-40px,-1.2vw,-8px)] top-[clamp(16px,3.4vh,40px)] z-[3] w-[min(58%,560px)] will-change-transform max-[1080px]:-right-[32px] max-[1080px]:top-[22px] max-[1080px]:w-[min(60%,480px)] max-[860px]:relative max-[860px]:right-auto max-[860px]:top-auto max-[860px]:w-full max-[860px]:pl-3"
                  aria-hidden="true"
                >
                  {featured.coverUrl ? (
                    <img
                      src={featured.coverUrl}
                      alt={featured.productName}
                      className="block h-auto w-full origin-[64%_45%] -rotate-6 select-none drop-shadow-[0_30px_44px_rgba(0,0,0,0.8)] max-[860px]:w-[min(92vw,460px)] max-[860px]:max-w-none"
                    />
                  ) : (
                    <div className="flex h-[260px] w-full items-center justify-center">
                      <CoverSilhouette
                        variant="weapon"
                        className="h-[150px] w-auto text-[#4f5954]"
                      />
                    </div>
                  )}
                </div>

                <div className="relative z-[4] flex flex-1 items-end px-[clamp(18px,3vw,40px)] pb-[clamp(44px,7vh,64px)] pt-[clamp(24px,4vh,40px)] max-[860px]:py-0">
                  <div className="max-w-[400px]">
                    <h1
                      id="hero-title"
                      className="m-0 text-[clamp(38px,4vw,56px)] font-extrabold leading-[1.04] tracking-[-0.03em] text-foreground max-[860px]:text-[clamp(38px,11vw,54px)]"
                    >
                      {heroTitleLines.map((line, index) => (
                        <Fragment key={`${line}-${index}`}>
                          {index > 0 && (
                            <>
                              {' '}
                              <br />
                            </>
                          )}
                          {line}
                        </Fragment>
                      ))}
                    </h1>

                    <HomeCountdown target={featured.startAt} />

                    <div className="flex flex-wrap items-center gap-[16px]">
                      <ActionLink
                        to={`/campaigns/${featured.id}`}
                        intent="primary"
                        className="px-6 py-3 text-[14px] tracking-[0.04em]"
                      >
                        <span>查看场次</span>
                        <span aria-hidden="true">→</span>
                      </ActionLink>
                      <span className="text-[13px] font-medium tracking-[0.02em] tabular-nums text-[#c4cac6]">
                        {formatStartAt(featured.startAt)} 开售
                      </span>
                    </div>
                  </div>
                </div>

                <a
                  href="#featured-armory"
                  aria-label="下滑查看精选军需"
                  className="absolute bottom-[16px] left-1/2 z-[5] inline-flex -translate-x-1/2 flex-col items-center gap-[4px] px-3 py-1.5 text-[#c4cac6] transition-all hover:translate-y-[3px] hover:text-accent max-[860px]:hidden"
                >
                  <span className="block h-4 w-px bg-current opacity-75" aria-hidden="true" />
                  <svg width="14" height="8" viewBox="0 0 14 8" fill="none" aria-hidden="true">
                    <path
                      d="M1.5 1.5L7 6.5L12.5 1.5"
                      stroke="currentColor"
                      strokeWidth="1.35"
                      strokeLinecap="round"
                      strokeLinejoin="round"
                    />
                  </svg>
                </a>
              </>
            )}
          </div>

          <HomeAnnouncementsPanel />
          <HomeEventsBand />
        </div>
      </section>

      <section
        id="featured-armory"
        aria-labelledby="featured-armory-title"
        className="flex min-h-[calc(100vh-64px)] scroll-mt-[64px] flex-col justify-center border-t border-line bg-ink-950 pb-[clamp(56px,7vh,80px)] pt-[clamp(44px,5.8vh,64px)] max-[860px]:min-h-0 max-[860px]:scroll-mt-[108px] max-[860px]:py-10 max-[860px]:pb-16"
      >
        <div className="mx-auto w-full max-w-[1360px] px-[clamp(20px,4vw,48px)]">
          <SectionHeader
            as="h2"
            titleId="featured-armory-title"
            title="精选军需"
            className="mb-7"
            right={
              <ActionLink to="/virtual" intent="link" className="text-[14px]">
                <span>查看全部</span>
                <span aria-hidden="true">→</span>
              </ActionLink>
            }
          />

          {products.state.status === 'loading' && <PageState variant="loading" />}
          {products.state.status === 'error' && (
            <PageState variant="error" message={products.state.message} onRetry={products.reload} />
          )}
          {products.state.status === 'ready' && featuredProducts.length === 0 && (
            <PageState variant="empty" />
          )}
          {products.state.status === 'ready' && featuredProducts.length > 0 && (
            <HomeAccordion products={featuredProducts} />
          )}
        </div>
      </section>

      {rest.length > 0 && (
        <section className="border-t border-line bg-ink-950 py-14" aria-label="即将开售">
          <div className="mx-auto w-full max-w-[1360px] px-[clamp(20px,4vw,48px)]">
            <SectionHeader
              as="h2"
              title="即将开售"
              className="mb-6"
              right={
                <span className="font-mono text-[13px] tabular-nums text-muted">
                  {upcomingItems.length} 场
                </span>
              }
            />
            <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
              {rest.map((campaign) => (
                <CampaignCard key={campaign.id} campaign={campaign} />
              ))}
            </div>
          </div>
        </section>
      )}
    </div>
  )
}
