import { Suspense, lazy, useState, type ComponentProps } from 'react'
import { Moon, Sun } from 'lucide-react'
import { Button } from '@/components/ui/button'

// The dropdown (Radix menu and its positioning) loads on first use, which
// keeps it out of the main bundle.
const ThemeMenu = lazy(() => import('@/components/shared/theme-menu'))

/** The sun/moon button. Forwards props so it can be the menu's trigger. */
export function ThemeButton(props: ComponentProps<typeof Button>) {
  return (
    <Button variant="outline" size="icon" {...props}>
      <Sun className="h-[1.2rem] w-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
      <Moon className="absolute h-[1.2rem] w-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
      <span className="sr-only">Toggle theme</span>
    </Button>
  )
}

export function ThemeToggle() {
  const [wanted, setWanted] = useState(false)
  if (!wanted) return <ThemeButton aria-haspopup="menu" onClick={() => setWanted(true)} />
  return (
    <Suspense fallback={<ThemeButton aria-haspopup="menu" aria-busy />}>
      <ThemeMenu />
    </Suspense>
  )
}
