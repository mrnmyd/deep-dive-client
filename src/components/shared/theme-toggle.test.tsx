import { fireEvent, render, screen } from '@testing-library/react'
import { describe, expect, test } from 'vitest'
import { useThemeStore } from '@/stores/theme.store'
import { ThemeToggle } from './theme-toggle'

describe('ThemeToggle', () => {
  test('the first click loads the menu already open, and picking an option sets the theme', async () => {
    render(<ThemeToggle />)
    fireEvent.click(screen.getByRole('button', { name: 'Toggle theme' }))
    fireEvent.click(await screen.findByRole('menuitem', { name: /Light/ }, { timeout: 5000 }))
    expect(useThemeStore.getState().theme).toBe('light')
  })
})
