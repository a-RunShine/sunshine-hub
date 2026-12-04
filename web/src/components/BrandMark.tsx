import { cn } from '@/lib/utils'

interface BrandMarkProps {
  readonly size?: number
  readonly className?: string
}

export function BrandMark({ size = 16, className }: BrandMarkProps) {
  return (
    <img
      src="/brand/shine-icon-02.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className={cn('block object-contain', className)}
    />
  )
}
