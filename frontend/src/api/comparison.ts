import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { useAuth } from '@/auth/AuthProvider'
import { apiGet, apiSend } from './client'
import { REPORT_TYPES, REVIEW_STATUSES } from './reviews'

/*
 * ASSUMED CONTRACT, mocked. docs/api-contract.md, T-23 to T-26:
 *   GET  /reports/{id}/comparison
 *   POST /reports/{id}/changes/{changeId}/actions
 *   POST /reports/{id}/sign-off      409 until every change has an analyst action (D-28)
 *   POST /reports/{id}/excel         returns a download URL
 * Claude's impact is always "suggested". The analyst sets the final value (D-08).
 */

export const IMPACTS = ['positive', 'negative', 'neutral'] as const
export type Impact = (typeof IMPACTS)[number]
export const ACTIONS = ['confirmed', 'edited', 'rejected'] as const
export type ActionKind = (typeof ACTIONS)[number]

const SideSchema = z.object({ value: z.string(), page: z.number().int().positive(), excerpt: z.string() })
export type Side = z.infer<typeof SideSchema>

export const AnalystActionSchema = z.object({
  action: z.enum(ACTIONS),
  finalImpact: z.enum(IMPACTS).nullable(),
  comment: z.string(),
  by: z.string(),
  at: z.iso.datetime(),
})
export type AnalystAction = z.infer<typeof AnalystActionSchema>

export const ChangeSchema = z.object({
  changeId: z.string(),
  category: z.string(),
  changeType: z.enum(['added', 'removed', 'modified']),
  title: z.string(),
  prior: SideSchema.nullable(),
  current: SideSchema.nullable(),
  suggestedImpact: z.enum(IMPACTS),
  explanation: z.string(),
  possibleRename: z.boolean(),
  citationVerified: z.boolean(),
  action: AnalystActionSchema.nullable(),
})
export type Change = z.infer<typeof ChangeSchema>

export const ReportDetailSchema = z.object({
  reportId: z.string(),
  vendorId: z.string(),
  vendorName: z.string(),
  system: z.string(),
  reportType: z.enum(REPORT_TYPES),
  reportKind: z.enum(['Type I', 'Type II']),
  year: z.number().int(),
  periodStart: z.iso.date().nullable(),
  periodEnd: z.iso.date().nullable(),
  serviceAuditor: z.string().nullable(),
  opinion: z.string().nullable(),
  pageCount: z.number().int().nullable(),
  exceptionCount: z.number().int().nullable(),
  subserviceOrgCount: z.number().int().nullable(),
  cuecCount: z.number().int().nullable(),
  status: z.enum(REVIEW_STATUSES),
  failureReason: z.string().nullable(),
  uploadedBy: z.string(),
})
export type ReportDetail = z.infer<typeof ReportDetailSchema>

export const SignOffSchema = z.object({ by: z.string(), at: z.iso.datetime(), conclusion: z.string() })

export const ComparisonSchema = z.object({
  report: ReportDetailSchema,
  prior: ReportDetailSchema.nullable(),
  changes: z.array(ChangeSchema),
  signOff: SignOffSchema.nullable(),
})
export type Comparison = z.infer<typeof ComparisonSchema>

export function useComparison(reportId: string) {
  const { getAccessToken } = useAuth()
  return useQuery({
    queryKey: ['comparison', reportId],
    queryFn: ({ signal }) => apiGet(`/reports/${reportId}/comparison`, ComparisonSchema, getAccessToken, { signal }),
    refetchInterval: (q) =>
      q.state.data && ['UPLOADING', 'EXTRACTING', 'EXTRACTED', 'COMPARING'].includes(q.state.data.report.status) ? 1000 : false,
  })
}

export function useChangeAction(reportId: string) {
  const { getAccessToken } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (v: { changeId: string; action: ActionKind; finalImpact: Impact | null; comment: string }) =>
      apiSend('POST', `/reports/${reportId}/changes/${v.changeId}/actions`, v, ChangeSchema, getAccessToken),
    onSuccess: (change) => {
      qc.setQueryData<Comparison>(['comparison', reportId], (old) =>
        old ? { ...old, changes: old.changes.map((c) => (c.changeId === change.changeId ? change : c)) } : old,
      )
      void qc.invalidateQueries({ queryKey: ['reviews'] })
    },
  })
}

export function useSignOff(reportId: string) {
  const { getAccessToken } = useAuth()
  const qc = useQueryClient()
  return useMutation({
    mutationFn: (conclusion: string) => apiSend('POST', `/reports/${reportId}/sign-off`, { conclusion }, ComparisonSchema, getAccessToken),
    onSuccess: (data) => {
      qc.setQueryData(['comparison', reportId], data)
      void qc.invalidateQueries({ queryKey: ['reviews'] })
    },
  })
}

export function useGenerateExcel(reportId: string) {
  const { getAccessToken } = useAuth()
  return useMutation({
    mutationFn: () =>
      apiSend('POST', `/reports/${reportId}/excel`, {}, z.object({ downloadUrl: z.string(), fileName: z.string() }), getAccessToken),
  })
}
