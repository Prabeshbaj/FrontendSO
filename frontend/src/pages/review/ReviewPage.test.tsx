import { render, screen, waitFor, within } from '@testing-library/react'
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

describe('ReviewPage', () => {
  it('D-08: every impact tag from Claude is labelled suggested', async () => {
    renderAt('/reviews/rpt-swc-26')
    expect(await screen.findByRole('heading', { name: 'Stratus Workplace Cloud' })).toBeInTheDocument()
    const articles = await screen.findAllByRole('article')
    expect(articles).toHaveLength(4)
    articles.forEach((a) => expect(within(a).getByText(/\(suggested\)/)).toBeInTheDocument())
  })

  it('FR-16: sign-off stays disabled until every change is actioned', async () => {
    const user = userEvent.setup()
    renderAt('/reviews/rpt-cai-26')
    const signOff = await screen.findByRole('button', { name: 'Sign off review' })
    expect(signOff).toBeDisabled()

    for (const group of await screen.findAllByRole('group', { name: /Analyst action for/ })) {
      await user.click(within(group).getByRole('button', { name: 'Confirm suggestion' }))
    }
    await waitFor(() => expect(screen.getByText(/3 of 3/)).toBeInTheDocument())
    expect(signOff).toBeDisabled() // conclusion still empty
    await user.type(screen.getByRole('textbox', { name: 'Your conclusion' }), 'Moved to Type II, no exceptions.')
    expect(signOff).toBeEnabled()
    await user.click(signOff)
    expect(await screen.findByText(/Signed off by Test Analyst/)).toBeInTheDocument()
  })

  it('lets the analyst override the suggested impact with a comment', async () => {
    const user = userEvent.setup()
    renderAt('/reviews/rpt-vls-26')
    const first = (await screen.findAllByRole('article'))[0]
    await user.click(within(first).getByRole('button', { name: 'Edit' }))
    await user.click(within(first).getByRole('button', { name: /Final impact/ }))
    await user.click(await screen.findByRole('option', { name: 'Negative' }))
    await user.type(within(first).getByRole('textbox', { name: 'Comment' }), 'Desktop team cannot meet this.')
    await user.click(within(first).getByRole('button', { name: 'Save' }))
    expect(await within(first).findByText('Edited')).toBeInTheDocument()
    expect(within(first).getByText('“Desktop team cannot meet this.”')).toBeInTheDocument()
  })

  it('shows the failure reason for a failed report', async () => {
    renderAt('/reviews/rpt-swcid-26')
    expect(await screen.findByRole('alert')).toHaveTextContent('password protected')
  })

  it('shows a single-report summary when there is no prior report', async () => {
    renderAt('/reviews/rpt-hlx-26')
    expect(await screen.findByText('No comparison for this report')).toBeInTheDocument()
    expect(screen.queryByRole('button', { name: 'Sign off review' })).not.toBeInTheDocument()
  })
})
