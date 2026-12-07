import { describe, expect, it } from 'vitest'
import { DEFAULT_SCENARIO_ID, MOCK_SCENARIO_HEADER, scenarios } from '../scenarios'
import { failureResponse, resolveScenario } from './scenario'

function requestWithScenario(scenarioId?: string): Request {
  const headers = new Headers()
  if (scenarioId !== undefined) headers.set(MOCK_SCENARIO_HEADER, scenarioId)
  return new Request('http://localhost/api/test', { headers })
}

describe('resolveScenario', () => {
  it('没有场景头时回落到默认场景', () => {
    const resolved = resolveScenario(requestWithScenario(), scenarios)
    expect(resolved instanceof Response).toBe(false)
    expect((resolved as { id: string }).id).toBe(DEFAULT_SCENARIO_ID)
  })

  it('场景头为空字符串时同样回落到默认场景', () => {
    const resolved = resolveScenario(requestWithScenario('  '), scenarios)
    expect((resolved as { id: string }).id).toBe(DEFAULT_SCENARIO_ID)
  })

  it('按场景头返回注册表中的场景', () => {
    const resolved = resolveScenario(requestWithScenario('order-unauthorized'), scenarios)
    expect((resolved as { id: string }).id).toBe('order-unauthorized')
  })

  it('未知场景返回 400 BAD_REQUEST', async () => {
    const resolved = resolveScenario(requestWithScenario('no-such-scenario'), scenarios)
    expect(resolved instanceof Response).toBe(true)
    const response = resolved as Response
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      code: 'BAD_REQUEST',
      message: '未知的 mock 场景「no-such-scenario」',
    })
  })
})

describe('failureResponse', () => {
  it('场景未声明对应失败时不产出响应', () => {
    const scenario = scenarios.find((item) => item.id === DEFAULT_SCENARIO_ID)
    if (!scenario) throw new Error('缺少默认场景')
    expect(failureResponse(scenario, 'orderFailure')).toBeNull()
  })

  it('把场景失败转成对应状态码与错误体', async () => {
    const scenario = scenarios.find((item) => item.id === 'order-bad-request')
    if (!scenario) throw new Error('缺少 order-bad-request 场景')
    const response = failureResponse(scenario, 'orderFailure')
    expect(response).not.toBeNull()
    if (response === null) return
    expect(response.status).toBe(400)
    await expect(response.json()).resolves.toEqual({
      code: 'BAD_REQUEST',
      message: '参数不合法',
    })
  })
})
