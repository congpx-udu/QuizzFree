import { render } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { MemoryRouter } from 'react-router'
import App from '../../src/App'
import { backend } from '../../src/data/backend'

export function renderApp(path = '/') {
  const user = userEvent.setup({ applyAccept: false })
  const r = render(<MemoryRouter initialEntries={[path]}><App /></MemoryRouter>)
  return { user, ...r }
}

export async function loggedIn(onboarded = true) {
  const u = await backend().register({ username: 'tester', displayName: 'Tester', password: 'matkhau1' })
  return onboarded ? backend().markOnboarded() : u
}
