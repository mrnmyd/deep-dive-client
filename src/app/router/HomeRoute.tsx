import { Suspense, lazy } from 'react'
import { useLocation } from 'react-router-dom'
import { ReaderRedirect } from '@/app/router/ReaderRedirect'

const TodayPage = lazy(() =>
  import('@/features/deepdive/pages/TodayPage').then((mod) => ({ default: mod.TodayPage }))
)

/** `/` is Today; old reader links (`/?topic=…`) still open the reader. */
export function HomeRoute() {
  const { search } = useLocation()
  if (new URLSearchParams(search).has('topic')) return <ReaderRedirect />
  return (
    <Suspense
      fallback={
        <div
          className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground"
          role="status"
        >
          Loading Today…
        </div>
      }
    >
      <TodayPage />
    </Suspense>
  )
}
