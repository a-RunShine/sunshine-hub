import { render } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BrandMark } from './BrandMark'

function renderedImage() {
  return document.querySelector('img')!
}

describe('BrandMark', () => {
  it('渲染正式 SHINE 图标，默认尺寸 16 且作为装饰对读屏隐藏', () => {
    render(<BrandMark />)

    const image = renderedImage()
    expect(image).toHaveAttribute('src', '/brand/shine-icon-02.png')
    expect(image).toHaveAttribute('width', '16')
    expect(image).toHaveAttribute('height', '16')
    expect(image).toHaveAttribute('alt', '')
    expect(image).toHaveAttribute('aria-hidden', 'true')
    expect(image).toHaveClass('object-contain')
  })

  it('按 size 缩放并保留调用处传入的 className', () => {
    render(<BrandMark size={28} className="text-accent" />)

    const image = renderedImage()
    expect(image).toHaveAttribute('width', '28')
    expect(image).toHaveAttribute('height', '28')
    expect(image).toHaveClass('text-accent')
  })
})
