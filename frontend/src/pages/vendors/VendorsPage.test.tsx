import { render, screen, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { AuthProvider } from '@/auth/AuthProvider'
import { routes } from '@/app/router'
import { resetStore } from '@/mocks/store'

function renderAt(url: string) {
  const router = createMemoryRouter(routes, { initialEntries: [url] })
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } })
  render(
    <AuthProvider>
      <QueryClientProvider client={client}>
        <RouterProvider router={router} />
      </QueryClientProvider>
    </AuthProvider>,
  )
}

afterEach(() => resetStore())

describe('VendorsPage', () => {
  it('lists vendors and filters by search', async () => {
    const user = userEvent.setup()
    renderAt('/vendors')
    const table = await screen.findByRole('table', { name: 'Vendors' })
    expect(await within(table).findByText('Nimbus Web Services')).toBeInTheDocument()
    await user.type(screen.getByRole('searchbox'), 'conversational')
    expect(within(table).getAllByRole('link')).toHaveLength(1)
    expect(within(table).getByText('Conversa AI')).toBeInTheDocument()
  })

  it('adds a vendor with its systems', async () => {
    const user = userEvent.setup()
    renderAt('/vendors')
    await user.click(await screen.findByRole('button', { name: 'Add vendor' }))
    await user.type(screen.getByRole('textbox', { name: /Vendor name/ }), 'Orbit Analytics')
    await user.type(screen.getByRole('textbox', { name: /Systems/ }), 'Reporting Portal, Data API')
    await user.click(screen.getByRole('button', { name: 'Save vendor' }))
    const table = screen.getByRole('table', { name: 'Vendors' })
    expect(await within(table).findByText('Orbit Analytics')).toBeInTheDocument()
    expect(within(table).getByText('Reporting Portal, Data API')).toBeInTheDocument()
  })
})
