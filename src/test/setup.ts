import { cleanup } from '@testing-library/react'
import { afterEach } from 'vitest'

// Pin the time zone so day-boundary and DST tests behave the same on every
// machine. New York has both a spring-forward and a fall-back change.
process.env.TZ = 'America/New_York'

// Vitest globals are off, so Testing Library can't register this itself.
afterEach(() => cleanup())
