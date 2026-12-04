import { cn } from '@/lib/utils'

const WORDMARK_SOURCES = {
  dark: '/brand/shine-gaming-horizontal-dark.png',
  light: '/brand/shine-gaming-horizontal-light.png',
  mono: '/brand/shine-gaming-horizontal-mono.png',
} as const

export type BrandWordmarkVariant = keyof typeof WORDMARK_SOURCES

interface BrandWordmarkProps {
  readonly variant: BrandWordmarkVariant
  readonly alt: string
  readonly className?: string
}

export function BrandWordmark({ variant, alt, className }: BrandWordmarkProps) {
  return (
    <img
      src={WORDMARK_SOURCES[variant]}
      alt={alt}
      width={138}
      height={32}
      className={cn('block object-contain', className)}
    />
  )
}
