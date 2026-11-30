import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { useAuth } from '@/auth/AuthProvider'
import { apiGet, apiSend } from './client'

/* ASSUMED CONTRACT, mocked. docs/api-contract.md, T-21. */

export const CRITICALITIES = ['High', 'Medium', 'Low'] as const

export const VendorSchema = z.object({
  vendorId: z.string(),
  name: z.string(),
  category: z.string(),
  systems: z.array(z.string()),
  criticality: z.enum(CRITICALITIES),
  owner: z.string(),
  reportCount: z.number().int().nonnegative(),
  latestYear: z.number().int().nullable(),
})
export type Vendor = z.infer<typeof VendorSchema>

export interface NewVendor {
  name: string
  category: string
  systems: string[]
  criticality: (typeof CRITICALITIES)[number]
  owner: string
}

export function useVendors() {
  const { getAccessToken } = useAuth()
  return useQuery({
    queryKey: ['vendors'],
    queryFn: ({ signal }) => apiGet('/vendors', z.object({ items: z.array(VendorSchema) }), getAccessToken, { signal }),
    staleTime: 10_000,
  })
}

export function useCreateVendor() {
  const { getAccessToken } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: NewVendor) => apiSend('POST', '/vendors', v, VendorSchema, getAccessToken),
    onSuccess: () => void qc.invalidateQueries({ queryKey: ['vendors'] }),
  })
}
