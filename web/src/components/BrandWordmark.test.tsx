import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BrandWordmark } from './BrandWordmark'

describe('BrandWordmark', () => {
  it.each([
    ['dark', '/brand/shine-gaming-horizontal-dark.png'],
    ['light', '/brand/shine-gaming-horizontal-light.png'],
    ['mono', '/brand/shine-gaming-horizontal-mono.png'],
  ] as const)('variant="%s" 加载对应底色的横版字标', (variant, source) => {
    render(<BrandWordmark variant={variant} alt="SUNSHINE" />)

    const image = screen.getByAltText('SUNSHINE')
    expect(image).toHaveAttribute('src', source)
    expect(image).toHaveClass('object-contain')
  })

  it('品牌文案来自调用处，图片尺寸固定且不拉伸', () => {
    render(<BrandWordmark variant="dark" alt="自定义品牌名" />)

    const image = screen.getByAltText('自定义品牌名')
    expect(image).toHaveAttribute('width', '138')
    expect(image).toHaveAttribute('height', '32')
  })
})
