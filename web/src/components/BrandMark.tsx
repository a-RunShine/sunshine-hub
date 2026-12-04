interface BrandMarkProps {
  readonly size?: number
}

export function BrandMark({ size = 16 }: BrandMarkProps) {
  return (
    <img
      src="/brand/shine-icon-02.png"
      width={size}
      height={size}
      alt=""
      aria-hidden="true"
      className="block object-contain"
    />
  )
}
