import { useSearchParams } from 'react-router-dom'

export function usePageParam() {
  const [searchParams, setSearchParams] = useSearchParams()
  const parsed = Number(searchParams.get('page'))
  const page = Number.isInteger(parsed) && parsed >= 1 ? parsed : 1

  function goToPage(nextPage: number) {
    const next = new URLSearchParams(searchParams)
    if (nextPage <= 1) next.delete('page')
    else next.set('page', String(nextPage))
    setSearchParams(next)
  }

  return { page, goToPage }
}
