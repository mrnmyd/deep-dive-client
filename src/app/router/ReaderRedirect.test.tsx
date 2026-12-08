import { render, screen } from '@testing-library/react'
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom'
import { expect, test } from 'vitest'
import { ReaderRedirect } from './ReaderRedirect'

function Where() {
  const { pathname, search, hash } = useLocation()
  return <p>{`${pathname}${search}${hash}`}</p>
}

test('old reader links keep their topic and section', () => {
  render(
    <MemoryRouter initialEntries={['/?topic=topic_jvm#heap']}>
      <Routes>
        <Route path="/" element={<ReaderRedirect />} />
        <Route path="/read" element={<Where />} />
      </Routes>
    </MemoryRouter>
  )
  expect(screen.getByText('/read?topic=topic_jvm#heap')).toBeTruthy()
})
