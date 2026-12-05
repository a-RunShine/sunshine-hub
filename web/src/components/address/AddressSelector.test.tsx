import { useState } from 'react'
import { fireEvent, screen, waitFor } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'
import { createHandlers } from '@/mocks/handlers'
import { renderWithDataRouter } from '@/test/dataRouter'
import { AddressSelector } from './AddressSelector'

const server = setupServer(...createHandlers())

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

interface HarnessProps {
  readonly onCreateNew?: () => void
}

function Harness({ onCreateNew }: HarnessProps) {
  const [value, setValue] = useState<number | null>(null)
  return (
    <div>
      <AddressSelector value={value} onChange={setValue} onCreateNew={onCreateNew} />
      <output data-testid="selected">{value === null ? 'none' : String(value)}</output>
    </div>
  )
}

function renderSelector(props: HarnessProps = {}) {
  return renderWithDataRouter([{ path: '/', element: <Harness {...props} /> }])
}

describe('AddressSelector 地址选择器', () => {
  it('加载完成后按默认地址预选，其余地址可选', async () => {
    renderSelector()

    const defaultRadio = await screen.findByRole('radio', { name: /13800000001/ })
    await waitFor(() => expect(defaultRadio).toBeChecked())
    expect(screen.getByRole('radio', { name: /13800000002/ })).not.toBeChecked()
    expect(screen.getByText('四川省成都市武侯区天府三街 1 号')).toBeInTheDocument()
    await waitFor(() => expect(screen.getByTestId('selected')).toHaveTextContent('1'))
  })

  it('选择另一条地址后受控值随之更新', async () => {
    renderSelector()

    const second = await screen.findByRole('radio', { name: /13800000002/ })
    fireEvent.click(second)

    expect(second).toBeChecked()
    expect(screen.getByRole('radio', { name: /13800000001/ })).not.toBeChecked()
    expect(screen.getByTestId('selected')).toHaveTextContent('2')
  })

  it('空地址时展示空态并提供新增入口', async () => {
    server.resetHandlers(...createHandlers(undefined, { addresses: [] }))
    const onCreateNew = vi.fn()
    renderSelector({ onCreateNew })

    expect(await screen.findByText('还没有收货地址')).toBeInTheDocument()
    fireEvent.click(screen.getByRole('button', { name: '新增收货地址' }))
    expect(onCreateNew).toHaveBeenCalledTimes(1)
    expect(screen.getByTestId('selected')).toHaveTextContent('none')
  })

  it('加载失败时展示错误，重试成功后展示地址', async () => {
    let failing = true
    server.use(
      http.get('/api/addresses', () =>
        failing
          ? HttpResponse.json({ code: 'INTERNAL_ERROR', message: '服务出了点问题' }, { status: 500 })
          : HttpResponse.json({
              items: createHandlersSeed(),
            }),
      ),
    )
    renderSelector()

    expect(await screen.findByText('服务出了点问题')).toBeInTheDocument()

    failing = false
    fireEvent.click(screen.getByRole('button', { name: '重试' }))

    const recovered = await screen.findByRole('radio', { name: /13800000001/ })
    await waitFor(() => expect(recovered).toBeChecked())
  })
})

function createHandlersSeed() {
  return [
    {
      id: 1,
      receiver: '林晚',
      phone: '13800000001',
      province: '四川省',
      city: '成都市',
      district: '武侯区',
      detail: '天府三街 1 号',
      isDefault: true,
    },
  ]
}
