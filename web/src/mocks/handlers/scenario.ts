import { DEFAULT_SCENARIO_ID, MOCK_SCENARIO_HEADER } from '../scenarios'
import type { MockScenario } from '../scenarios'
import { jsonError } from './http'

type ScenarioFailureKey =
  | 'claimFailure'
  | 'orderFailure'
  | 'categoryFailure'
  | 'addressCreateFailure'
  | 'addressUpdateFailure'
  | 'addressDeleteFailure'
  | 'addressDefaultFailure'
  | 'signFailure'
  | 'refundFailure'
  | 'registerFailure'
  | 'loginFailure'
  | 'logoutFailure'
  | 'passwordFailure'

export function resolveScenario(
  request: Request,
  registry: readonly MockScenario[],
): MockScenario | Response {
  const rawId = request.headers.get(MOCK_SCENARIO_HEADER)?.trim() ?? ''
  const scenarioId = rawId === '' ? DEFAULT_SCENARIO_ID : rawId
  const scenario = registry.find((item) => item.id === scenarioId)
  return scenario ?? jsonError(400, 'BAD_REQUEST', `未知的 mock 场景「${scenarioId}」`)
}

export function failureResponse(
  scenario: MockScenario,
  key: ScenarioFailureKey,
): Response | null {
  const failure = scenario[key]
  return failure ? jsonError(failure.status, failure.code, failure.message) : null
}
