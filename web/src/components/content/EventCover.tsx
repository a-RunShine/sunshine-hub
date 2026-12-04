import { CoverSilhouette } from '@/components/common/CoverSilhouette'
import { DiagonalSurface } from '@/components/common/DiagonalSurface'
import { cn } from '@/lib/utils'

interface EventCoverProps {
  readonly title: string
  readonly coverUrl?: string
  readonly className?: string
}

export function EventCover({ title, coverUrl, className }: EventCoverProps) {
  return (
    <div className={cn('relative overflow-hidden border-b border-line bg-ink-900', className)}>
      <DiagonalSurface variant="card" />
      {coverUrl ? (
        <img
          src={coverUrl}
          alt={title}
          className="relative z-[2] h-full w-full object-contain p-3 drop-shadow-[0_14px_20px_rgba(0,0,0,0.72)]"
        />
      ) : (
        <div className="relative z-[2] flex h-full items-center justify-center">
          <CoverSilhouette variant="box" className="h-12 w-12" />
        </div>
      )}
    </div>
  )
}
