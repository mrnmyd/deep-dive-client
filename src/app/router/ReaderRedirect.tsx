import { Navigate, useLocation } from 'react-router-dom'
import { ROUTES } from '@/constants/routes.constant'

/**
 * The reader moved from `/` to `/read` (Technical_Design §8). Old links such
 * as `/?topic=topic_jvm#heap` keep their topic and section.
 */
export function ReaderRedirect() {
  const { search, hash } = useLocation()
  return <Navigate to={`${ROUTES.READER}${search}${hash}`} replace />
}
