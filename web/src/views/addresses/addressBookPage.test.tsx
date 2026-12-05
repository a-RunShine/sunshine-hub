import { fireEvent, screen, waitFor, within } from '@testing-library/react'
import { http, HttpResponse } from 'msw'
import { setupServer } from 'msw/node'
import { afterAll, afterEach, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import type { Address } from '@/api/addresses'
import { AppShell } from '@/components/layout/AppShell'
import { createHandlers } from '@/mocks/handlers'
import RequireAuth from '@/router/RequireAuth'
import { useAuth } from '@/stores/auth'
import { renderWithDataRouter } from '@/test/dataRouter'
import AddressBookPage from './AddressBookPage'

const server = setupServer(...createHandlers())

let capturedPutBody: Record<string, unknown> | null = null

beforeAll(() => {
  server.listen({ onUnhandledRequest: 'error' })
  server.events.on('request:start', async ({ request }) => {
    if (request.method === 'PUT' && new URL(request.url).pathname === '/api/addresses/2') {
      capturedPutBody = (await request.clone().json()) as Record<string, unknown>
    }
  })
})

beforeEach(() => {
  server.resetHandlers(...createHandlers())
  capturedPutBody = null
  useAuth.setState({
    me: { id: 1, username: 'demo', realNameVerified: false },
    status: 'ready',
  })
})

afterEach(() => {
  server.resetHandlers()
})

afterAll(() => {
  server.close()
})

function renderPage() {
  return renderWithDataRouter(
    [
      {
        path: '/addresses',
        element: (
          <RequireAuth>
            <AppShell>
              <AddressBookPage />
            </AppShell>
          </RequireAuth>
        ),
      },
    ],
    { initialEntries: ['/addresses'] },
  )
}

function rowByPhone(phone: string): HTMLElement {
  const row = screen
    .getAllByRole('listitem')
    .find((item) => item.textContent?.includes(phone))
  if (row === undefined) throw new Error(`找不到包含 ${phone} 的地址行`)
  return row
}

const FIELD_LABELS: Record<string, string> = {
  receiver: '收货人',
  phone: '手机号',
  province: '省',
  city: '市',
  district: '区/县',
  detail: '详细地址',
}

function fillAddressForm(values: Partial<Record<string, string>> = {}) {
  const merged: Record<string, string> = {
    receiver: '林晚',
    phone: '13900000000',
    province: '四川省',
    city: '成都市',
    district: '高新区',
    detail: '天府五街 88 号',
    ...values,
  }
  for (const [field, label] of Object.entries(FIELD_LABELS)) {
    fireEvent.change(screen.getByLabelText(label), { target: { value: merged[field] } })
  }
}

function seedMany(count: number): Address[] {
  return Array.from({ length: count }, (_, index) => ({
    id: index + 1,
    receiver: `收货人${index + 1}`,
    phone: `138000000${String(index + 1).padStart(2, '0')}`,
    province: '四川省',
    city: '成都市',
    district: '武侯区',
    detail: `天府三街 ${index + 1} 号`,
    isDefault: index === 0,
  }))
}

describe('地址列表展示', () => {
  it('按创建顺序展示地址，默认地址带明确标记', async () => {
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(3)
    expect(rows[0]).toHaveTextContent('13800000001')
    expect(rows[0]).toHaveTextContent('四川省成都市武侯区天府三街 1 号')
    expect(rows[1]).toHaveTextContent('13800000002')
    expect(rows[2]).toHaveTextContent('13800000003')
    expect(within(rows[0]).getByText('默认')).toBeInTheDocument()
    expect(screen.getAllByText('默认')).toHaveLength(1)
    expect(screen.getByText('共 3 条')).toBeInTheDocument()
  })

  it('加载中展示加载态，数据返回后替换为列表', async () => {
    let openGate = () => {}
    const gate = new Promise<void>((resolve) => {
      openGate = resolve
    })
    server.use(
      http.get('/api/addresses', async () => {
        await gate
        return HttpResponse.json({ items: seedMany(3) })
      }),
    )
    renderPage()

    expect(screen.getByText('正在加载…')).toBeInTheDocument()
    openGate()
    expect(await screen.findByRole('list', { name: '收货地址列表' })).toBeInTheDocument()
  })

  it('加载失败展示错误态，重试成功后展示列表', async () => {
    let failing = true
    server.use(
      http.get('/api/addresses', () =>
        failing
          ? HttpResponse.json({ code: 'INTERNAL_ERROR', message: '服务出了点问题' }, { status: 500 })
          : HttpResponse.json({ items: seedMany(3) }),
      ),
    )
    renderPage()

    expect(await screen.findByText('服务出了点问题')).toBeInTheDocument()
    failing = false
    fireEvent.click(screen.getByRole('button', { name: '重试' }))
    expect(await screen.findByRole('list', { name: '收货地址列表' })).toBeInTheDocument()
  })

  it('没有地址时展示空态与新增入口', async () => {
    server.resetHandlers(...createHandlers(undefined, { addresses: [] }))
    renderPage()

    expect(await screen.findByText('还没有收货地址')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '新增收货地址' })).toBeInTheDocument()
  })
})

describe('新增地址', () => {
  it('空列表新增的第一条自动成为默认', async () => {
    server.resetHandlers(...createHandlers(undefined, { addresses: [] }))
    renderPage()

    await screen.findByText('还没有收货地址')
    fireEvent.click(screen.getByRole('button', { name: '新增收货地址' }))
    fillAddressForm({ receiver: '首条地址', phone: '13900000001' })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    expect(await screen.findByText('首条地址')).toBeInTheDocument()
    const rows = screen.getAllByRole('listitem')
    expect(rows).toHaveLength(1)
    expect(within(rows[0]).getByText('默认')).toBeInTheDocument()
  })

  it('已有 10 条地址时显示上限提示并禁用新增入口', async () => {
    server.resetHandlers(...createHandlers(undefined, { addresses: seedMany(10) }))
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    expect(screen.getByText(/最多保存 10 条收货地址/)).toBeInTheDocument()
    expect(screen.getByRole('button', { name: '新增收货地址' })).toBeDisabled()
  })

  it('表单校验失败时保留用户已输入内容', async () => {
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    fireEvent.click(screen.getByRole('button', { name: '新增收货地址' }))
    fireEvent.change(screen.getByLabelText('收货人'), { target: { value: '保留我' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    expect(screen.getByText('请填写 11 位手机号')).toBeInTheDocument()
    expect(screen.getByLabelText('收货人')).toHaveValue('保留我')
    expect(screen.getByRole('heading', { name: '新增收货地址' })).toBeInTheDocument()
  })

  it('后端以 ADDRESS_LIMIT_EXCEEDED 拒绝时展示可理解提示并保留输入', async () => {
    server.use(
      http.post('/api/addresses', () =>
        HttpResponse.json(
          { code: 'ADDRESS_LIMIT_EXCEEDED', message: '最多保存 10 条收货地址' },
          { status: 400 },
        ),
      ),
    )
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    fireEvent.click(screen.getByRole('button', { name: '新增收货地址' }))
    fillAddressForm({ receiver: '第十一条' })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('最多保存 10 条收货地址')
    expect(screen.getByLabelText('收货人')).toHaveValue('第十一条')
    expect(screen.getByRole('heading', { name: '新增收货地址' })).toBeInTheDocument()
  })
})

describe('编辑地址', () => {
  it('编辑只改收货信息，不改变默认归属', async () => {
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    fireEvent.click(within(rowByPhone('13800000002')).getByRole('button', { name: '编辑' }))

    expect(screen.getByRole('heading', { name: '编辑收货地址' })).toBeInTheDocument()
    expect(screen.getByLabelText('收货人')).toHaveValue('林晚')
    expect(screen.getByLabelText('手机号')).toHaveValue('13800000002')
    fireEvent.change(screen.getByLabelText('收货人'), { target: { value: '林晚改' } })
    fireEvent.click(screen.getByRole('button', { name: '保存' }))

    await waitFor(() => expect(rowByPhone('13800000002')).toHaveTextContent('林晚改'))
    expect(within(rowByPhone('13800000001')).getByText('默认')).toBeInTheDocument()
    expect(within(rowByPhone('13800000002')).queryByText('默认')).not.toBeInTheDocument()
    expect(screen.getAllByText('默认')).toHaveLength(1)
    await waitFor(() => expect(capturedPutBody).not.toBeNull())
    expect(capturedPutBody).not.toHaveProperty('isDefault')
  })
})

describe('默认地址与删除', () => {
  it('设为默认后原默认取消，列表始终至多一条默认', async () => {
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    fireEvent.click(within(rowByPhone('13800000002')).getByRole('button', { name: '设为默认' }))

    await waitFor(() =>
      expect(within(rowByPhone('13800000002')).getByText('默认')).toBeInTheDocument(),
    )
    expect(within(rowByPhone('13800000001')).queryByText('默认')).not.toBeInTheDocument()
    expect(screen.getAllByText('默认')).toHaveLength(1)
  })

  it('删除默认地址后，剩余最早创建的一条自动成为默认', async () => {
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    fireEvent.click(within(rowByPhone('13800000001')).getByRole('button', { name: '删除' }))

    await waitFor(() => expect(screen.getAllByRole('listitem')).toHaveLength(2))
    expect(within(rowByPhone('13800000002')).getByText('默认')).toBeInTheDocument()
    expect(screen.getAllByText('默认')).toHaveLength(1)
  })

  it('删除最后一条地址后回到空态', async () => {
    server.resetHandlers(...createHandlers(undefined, { addresses: seedMany(1) }))
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    fireEvent.click(screen.getByRole('button', { name: '删除' }))

    expect(await screen.findByText('还没有收货地址')).toBeInTheDocument()
    expect(screen.queryByRole('list', { name: '收货地址列表' })).not.toBeInTheDocument()
  })

  it('删除被未支付订单引用的地址时展示后端提示且不静默失败', async () => {
    renderPage()

    await screen.findByRole('list', { name: '收货地址列表' })
    fireEvent.click(within(rowByPhone('13800000003')).getByRole('button', { name: '删除' }))

    const alert = await screen.findByRole('alert')
    expect(alert).toHaveTextContent('这个地址还被未支付订单使用，先取消订单或换地址')
    expect(screen.getAllByRole('listitem')).toHaveLength(3)
  })
})
