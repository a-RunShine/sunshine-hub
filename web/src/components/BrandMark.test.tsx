import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { BrandMark } from './BrandMark'

describe('BrandMark', () => {
  it('渲染正式 SHINE 图标，默认尺寸 16 且作为装饰对读屏隐藏', () => {
    render(<BrandMark />)

    const image = screen.getByRole('presentation', { hidden: true })
    expect(image).toHaveAttribute('src', '/brand/shine-icon-02.png')
    expect(image).toHaveAttribute('width', '16')
    expect(image).toHaveAttribute('height', '16')
    expect(image).toHaveAttribute('alt', '')
    expect(image).toHaveAttribute('aria-hidden', 'true')
  })

  it('按 size 同时缩放宽高', () => {
    render(<BrandMark size={28} />)

    const image = screen.getByRole('presentation', { hidden: true })
    expect(image).toHaveAttribute('width', '28')
    expect(image).toHaveAttribute('height', '28')
  })
})
