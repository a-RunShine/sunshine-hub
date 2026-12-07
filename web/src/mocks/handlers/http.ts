import { HttpResponse } from 'msw'

export function jsonError(status: number, code: string, message: string): Response {
  return HttpResponse.json({ code, message }, { status })
}
