import { render, screen, waitFor, within } from '@testing-library/react'
import userEvent from '@testing-library/user-event'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { createMemoryRouter, RouterProvider } from 'react-router'
import { afterEach, describe, expect, it } from 'vitest'
import { AuthProvider } from '@/auth/AuthProvider'
import { routes } from '@/app/router'
import { resetUploadMocks, STEP_MS } from '@/mocks/uploads'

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

async function pick(user: ReturnType<typeof userEvent.setup>, label: string, option: string) {
  await user.click(await screen.findByRole('button', { name: new RegExp(label) }))
  await user.click(await screen.findByRole('option', { name: option }))
}

afterEach(() => {
  resetUploadMocks()
})

describe('UploadPage', () => {
  it('previews the prior report: same vendor, system and report type only (D-24)', async () => {
    const user = userEvent.setup()
    renderAt('/uploads')
    await pick(user, 'Vendor', 'Nimbus Web Services')
    await pick(user, 'System', 'Compute and Storage')
    await pick(user, 'Report type', 'SOC 2')
    await pick(user, 'Report year', String(new Date().getFullYear()))

    expect(await screen.findByText('VENDOR#ven-001#SOC 2#Compute and Storage')).toBeInTheDocument()
    const match = await screen.findByText('Compared with')
    expect(match.parentElement).toHaveTextContent('2025')
    expect(screen.getAllByText('Different system or type').length).toBe(3)
  })

  it('warns when there is no earlier report for a first-time vendor', async () => {
    const user = userEvent.setup()
    renderAt('/uploads')
    await pick(user, 'Vendor', 'Quasar Data Cloud')
    await pick(user, 'System', 'Data Warehouse')
    await pick(user, 'Report type', 'SOC 2')
    await pick(user, 'Report year', String(new Date().getFullYear()))
    expect(await screen.findByText('No earlier report in this group')).toBeInTheDocument()
    expect(screen.getByRole('button', { name: `Switch to ${new Date().getFullYear() - 1}` })).toBeInTheDocument()
  })

  it('rejects a non-PDF file', async () => {
    const user = userEvent.setup({ applyAccept: false })
    renderAt('/uploads')
    const input = await screen.findByLabelText('PDF file')
    await user.upload(input, new File(['x'], 'notes.txt', { type: 'text/plain' }))
    expect(screen.getByRole('alert')).toHaveTextContent('Only PDF files are accepted.')
  })

  it('uploads a synthetic PDF and follows the pipeline to Ready for review', async () => {
    const user = userEvent.setup()
    renderAt('/uploads')
    await pick(user, 'Vendor', 'Nimbus Web Services')
    await pick(user, 'System', 'Compute and Storage')
    await pick(user, 'Report type', 'SOC 2')
    await pick(user, 'Report year', String(new Date().getFullYear()))
    await user.upload(screen.getByLabelText('PDF file'), new File(['%PDF-1.7'], 'synthetic.pdf', { type: 'application/pdf' }))
    await user.click(screen.getByRole('button', { name: 'Upload and start' }))

    const progress = await screen.findByRole('region', { name: '3. Pipeline progress' })
    await waitFor(() => expect(within(progress).getByText('Ready for review')).toBeInTheDocument(), {
      timeout: STEP_MS * 5,
    })
    expect(within(progress).getByText(/Compared with report rpt-nws-25/)).toBeInTheDocument()
  }, 15_000)
})
