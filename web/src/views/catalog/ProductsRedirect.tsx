import { Navigate, useSearchParams } from 'react-router-dom'

export default function ProductsRedirect() {
  const [searchParams] = useSearchParams()
  const target = searchParams.get('kind') === 'PHYSICAL' ? '/merch' : '/virtual'
  const next = new URLSearchParams(searchParams)
  next.delete('kind')
  const search = next.toString()
  return <Navigate to={search === '' ? target : `${target}?${search}`} replace />
}
