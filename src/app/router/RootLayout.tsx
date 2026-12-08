import { useEffect } from 'react'
import { Outlet } from 'react-router-dom'
import { toast } from 'sonner'
import { AppShortcuts } from '@/features/deepdive/components/reader/AppShortcuts'
import { OnboardingModal } from '@/features/deepdive/components/reader/OnboardingModal'
import { ErrorBoundary } from '@/features/deepdive/components/shared/ErrorBoundary'
import { SessionIdleWatch } from '@/features/deepdive/components/session/SessionIdleWatch'
import { useDayOpener } from '@/features/deepdive/hooks/useDayOpener'

export function RootLayout() {
  useDayOpener()

  useEffect(() => {
    let warned = false
    const handler = (event: Event) => {
      if (warned) return
      warned = true
      const detail = (event as CustomEvent<{ key?: string; error?: unknown }>).detail
      const message =
        detail?.error instanceof Error ? detail.error.message : 'Browser storage write failed.'
      toast.warning('Progress will not persist', {
        description: `${message} (key: ${detail?.key ?? 'unknown'})`,
        duration: Infinity,
      })
    }
    window.addEventListener('deepdive-storage-error', handler)
    return () => window.removeEventListener('deepdive-storage-error', handler)
  }, [])

  return (
    <ErrorBoundary>
      <AppShortcuts />
      <SessionIdleWatch />
      <OnboardingModal />
      <Outlet />
    </ErrorBoundary>
  )
}
