import { http, HttpResponse } from 'msw'
import type { HttpHandler } from 'msw'
import {
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  USERNAME_MAX_LENGTH,
  USERNAME_MIN_LENGTH,
  USERNAME_PATTERN,
} from '@/lib/authValidation'
import type { MockContext } from './context'
import { jsonError } from './http'
import { toMe } from './identity'
import { failureResponse, resolveScenario } from './scenario'
import type {
  ChangePasswordInput,
  LoginInput,
  RealNameInput,
  RegisterInput,
  SeedAccount,
} from './types'

export function accountHandlers(ctx: MockContext): HttpHandler[] {
  return [
    http.post('/api/auth/register', async ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'registerFailure')
      if (failure) return failure
      const body = (await request.json().catch(() => null)) as Partial<RegisterInput> | null
      const username = typeof body?.username === 'string' ? body.username : ''
      const password = typeof body?.password === 'string' ? body.password : ''
      if (
        username.length < USERNAME_MIN_LENGTH ||
        username.length > USERNAME_MAX_LENGTH ||
        !USERNAME_PATTERN.test(username) ||
        password.length < PASSWORD_MIN_LENGTH ||
        password.length > PASSWORD_MAX_LENGTH
      ) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }
      if (ctx.identityState.accounts.some((account) => account.username === username)) {
        return jsonError(409, 'USERNAME_TAKEN', '这个用户名已经被占用')
      }
      const nextId =
        ctx.identityState.accounts.length === 0
          ? 1
          : Math.max(...ctx.identityState.accounts.map((account) => account.id)) + 1
      const created: SeedAccount = {
        id: nextId,
        username,
        password,
        realNameVerified: false,
      }
      ctx.identityState.accounts.push(created)
      ctx.identityState.activeUsername = created.username
      ctx.persistIdentity()
      return HttpResponse.json(toMe(created), { status: 201 })
    }),

    http.post('/api/auth/login', async ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'loginFailure')
      if (failure) return failure
      const body = (await request.json().catch(() => null)) as Partial<LoginInput> | null
      const username = typeof body?.username === 'string' ? body.username : ''
      const password = typeof body?.password === 'string' ? body.password : ''
      if (username.trim() === '' || password === '') {
        return jsonError(401, 'BAD_CREDENTIALS', '用户名或密码不对')
      }
      const account = ctx.identityState.accounts.find((item) => item.username === username)
      if (!account || account.password !== password) {
        return jsonError(401, 'BAD_CREDENTIALS', '用户名或密码不对')
      }
      ctx.identityState.activeUsername = account.username
      ctx.persistIdentity()
      return HttpResponse.json(toMe(account), { status: 200 })
    }),

    http.post('/api/auth/logout', ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'logoutFailure')
      if (failure) return failure
      if (!ctx.getActiveAccount()) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      ctx.identityState.activeUsername = null
      ctx.persistIdentity()
      return new HttpResponse(null, { status: 204 })
    }),

    http.put('/api/me/real-name', async ({ request }) => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const body = (await request.json().catch(() => null)) as Partial<RealNameInput> | null
      const realName = typeof body?.realName === 'string' ? body.realName.trim() : ''
      const idNumber = typeof body?.idNumber === 'string' ? body.idNumber.trim() : ''
      if (realName === '' || idNumber === '') {
        return jsonError(400, 'BAD_REQUEST', '姓名与证件号不能为空')
      }
      if (active.realNameVerified) {
        return jsonError(409, 'REAL_NAME_ALREADY_SET', '实名信息已提交，不能修改')
      }
      active.realNameVerified = true
      active.realName = realName
      active.idNumberTail = idNumber.slice(-4)
      ctx.persistIdentity()
      return HttpResponse.json(toMe(active), { status: 200 })
    }),

    http.put('/api/me/password', async ({ request }) => {
      const resolved = resolveScenario(request, ctx.registry)
      if (resolved instanceof Response) return resolved
      const failure = failureResponse(resolved, 'passwordFailure')
      if (failure) return failure
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      const body = (await request.json().catch(() => null)) as Partial<ChangePasswordInput> | null
      const currentPassword = typeof body?.currentPassword === 'string' ? body.currentPassword : ''
      const newPassword = typeof body?.newPassword === 'string' ? body.newPassword : ''
      if (
        currentPassword.length < 1 ||
        currentPassword.length > PASSWORD_MAX_LENGTH ||
        newPassword.length < PASSWORD_MIN_LENGTH ||
        newPassword.length > PASSWORD_MAX_LENGTH ||
        newPassword === currentPassword
      ) {
        return jsonError(400, 'BAD_REQUEST', '参数不合法')
      }
      if (currentPassword !== active.password) {
        return jsonError(400, 'INVALID_CURRENT_PASSWORD', '当前密码不正确')
      }
      active.password = newPassword
      ctx.identityState.activeUsername = null
      ctx.persistIdentity()
      return new HttpResponse(null, { status: 204 })
    }),

    http.get('/api/me', () => {
      const active = ctx.getActiveAccount()
      if (!active) {
        return jsonError(401, 'UNAUTHORIZED', '请先登录')
      }
      return HttpResponse.json(toMe(active), { status: 200 })
    }),
  ]
}
