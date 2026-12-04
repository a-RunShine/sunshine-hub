import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/api/client'
import { errorMessage } from '@/api/errors'

export type ResourceState<T> =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T }

interface UseResourceOptions {
  readonly notFoundCode?: string
}

export function useResource<T>(
  fetcher: (signal?: AbortSignal) => Promise<T>,
  deps: ReadonlyArray<unknown> = [],
  options: UseResourceOptions = {},
) {
  const { notFoundCode } = options
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const [state, setState] = useState<ResourceState<T>>({ status: 'loading' })
  const seq = useRef(0)

  const load = useCallback(
    async (signal?: AbortSignal) => {
      const current = ++seq.current
      try {
        const data = await fetcherRef.current(signal)
        if (current !== seq.current) return
        setState({ status: 'ready', data })
      } catch (error) {
        if (current !== seq.current || signal?.aborted) return
        if (notFoundCode !== undefined && error instanceof ApiError && error.code === notFoundCode) {
          setState({ status: 'not-found' })
          return
        }
        setState({ status: 'error', message: errorMessage(error) })
      }
    },
    [notFoundCode],
  )

  const reload = useCallback(() => load(), [load])

  useEffect(() => {
    const controller = new AbortController()
    setState({ status: 'loading' })
    void load(controller.signal)
    return () => controller.abort()
    // 依赖由调用方按区块传入；fetcher 经 ref 读最新闭包，不进依赖数组。
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [load, ...deps])

  return { state, reload }
}
