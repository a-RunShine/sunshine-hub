import { screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { useLocation } from 'react-router-dom'
import { renderWithDataRouter } from '@/test/dataRouter'
import ProductsRedirect from './ProductsRedirect'

function ProbeLocation() {
  const location = useLocation()
  return <div data-testid="probe">{`${location.pathname}${location.search}`}</div>
}

function renderRedirect(initialEntry: string) {
  return renderWithDataRouter(
    [
      { path: '/products', element: <ProductsRedirect /> },
      { path: '/virtual', element: <ProbeLocation /> },
      { path: '/merch', element: <ProbeLocation /> },
    ],
    { initialEntries: [initialEntry] },
  )
}

describe('/products 旧路由重定向', () => {
  it('默认进入游戏道具分馆', async () => {
    renderRedirect('/products')
    expect(await screen.findByTestId('probe')).toHaveTextContent('/virtual')
  })

  it('带 kind=PHYSICAL 的值进入实体周边分馆，并保留其余筛选参数', async () => {
    renderRedirect('/products?kind=PHYSICAL&categoryId=4&page=2')
    expect(await screen.findByTestId('probe')).toHaveTextContent('/merch?categoryId=4&page=2')
  })

  it('带 kind=VIRTUAL 的值进入游戏道具分馆，并去掉 kind 参数', async () => {
    renderRedirect('/products?kind=VIRTUAL&keyword=%E7%A3%81%E8%BD%A8')
    expect(await screen.findByTestId('probe')).toHaveTextContent('/virtual?keyword=%E7%A3%81%E8%BD%A8')
  })
})
