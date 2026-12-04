import { useCallback, useEffect, useRef, useState } from 'react'
import { ApiError } from '@/api/client'
import { errorMessage } from '@/api/errors'

export type ContentDetailState<T> =
  | { status: 'loading' }
  | { status: 'not-found' }
  | { status: 'error'; message: string }
  | { status: 'ready'; data: T }

export function useContentDetail<T>(
  fetcher: () => Promise<T>,
  notFoundCode: string,
  deps: ReadonlyArray<unknown> = [],
) {
  const fetcherRef = useRef(fetcher)
  fetcherRef.current = fetcher
  const [state, setState] = useState<ContentDetailState<T>>({ status: 'loading' })
  const seq = useRef(0)

  const reload = useCallback(async () => {
    const current = ++seq.current
    try {
      const data = await fetcherRef.current()
      if (current !== seq.current) return
      setState({ status: 'ready', data })
    } catch (error) {
      if (current !== seq.current) return
      if (error instanceof ApiError && error.code === notFoundCode) {
        setState({ status: 'not-found' })
        return
      }
      setState({ status: 'error', message: errorMessage(error) })
    }
  }, [notFoundCode])

  useEffect(() => {
    setState({ status: 'loading' })
    void reload()
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [reload, ...deps])

  return { state, reload }
}
