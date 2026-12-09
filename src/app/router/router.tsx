import { Suspense, lazy } from 'react'
import { Navigate, createBrowserRouter } from 'react-router-dom'
import { ROUTES } from '@/constants/routes.constant'
import { RootLayout } from '@/app/router/RootLayout'
import { DeepDiveLayout } from '@/features/deepdive/components/deepdive-layout'
import { HomeRoute } from '@/app/router/HomeRoute'

const ReaderPage = lazy(() =>
  import('@/features/deepdive/components/reader/ReaderPage').then((mod) => ({
    default: mod.ReaderPage,
  }))
)
const NotFoundPage = lazy(() => import('@/pages/NotFoundPage'))
const ProblemsPage = lazy(() =>
  import('@/features/deepdive/pages/ProblemsPage').then((mod) => ({ default: mod.ProblemsPage }))
)
const ProfilePage = lazy(() =>
  import('@/features/deepdive/pages/ProfilePage').then((mod) => ({ default: mod.ProfilePage }))
)
const QuizPage = lazy(() =>
  import('@/features/deepdive/pages/QuizPage').then((mod) => ({ default: mod.QuizPage }))
)
const ReviewSessionPage = lazy(() =>
  import('@/features/deepdive/pages/ReviewSessionPage').then((mod) => ({
    default: mod.ReviewSessionPage,
  }))
)
const SettingsPage = lazy(() =>
  import('@/features/deepdive/pages/SettingsPage').then((mod) => ({ default: mod.SettingsPage }))
)

const fallback = (label: string) => (
  <div
    className="flex min-h-[40vh] items-center justify-center text-sm text-muted-foreground"
    role="status"
    aria-live="polite"
  >
    Loading {label}…
  </div>
)

const router = createBrowserRouter([
  {
    element: <RootLayout />,
    children: [
      {
        path: ROUTES.READER,
        element: (
          <Suspense fallback={fallback('the reader')}>
            <ReaderPage />
          </Suspense>
        ),
      },
      {
        element: <DeepDiveLayout />,
        children: [
          { path: ROUTES.TODAY, element: <HomeRoute /> },
          {
            path: ROUTES.PROBLEMS,
            element: (
              <Suspense fallback={fallback('Problems')}>
                <ProblemsPage />
              </Suspense>
            ),
          },
          {
            path: ROUTES.PROFILE,
            element: (
              <Suspense fallback={fallback('Profile')}>
                <ProfilePage />
              </Suspense>
            ),
          },
          {
            path: ROUTES.QUIZ,
            element: (
              <Suspense fallback={fallback('Quiz')}>
                <QuizPage />
              </Suspense>
            ),
          },
          {
            path: ROUTES.REVIEW,
            element: (
              <Suspense fallback={fallback('Reviews')}>
                <ReviewSessionPage />
              </Suspense>
            ),
          },
          {
            path: ROUTES.SETTINGS,
            element: (
              <Suspense fallback={fallback('Settings')}>
                <SettingsPage />
              </Suspense>
            ),
          },
        ],
      },
      { path: ROUTES.DASHBOARD, element: <Navigate to={ROUTES.TODAY} replace /> },
      { path: ROUTES.PROGRESS, element: <Navigate to={ROUTES.PROFILE} replace /> },
      { path: ROUTES.STUDY, element: <Navigate to={ROUTES.READER} replace /> },
      { path: ROUTES.SYLLABUS, element: <Navigate to={ROUTES.READER} replace /> },
      { path: ROUTES.SYLLABUS_DETAIL, element: <Navigate to={ROUTES.READER} replace /> },
      {
        path: ROUTES.NOT_FOUND,
        element: (
          <Suspense fallback={fallback('page')}>
            <NotFoundPage />
          </Suspense>
        ),
      },
    ],
  },
])

export default router
