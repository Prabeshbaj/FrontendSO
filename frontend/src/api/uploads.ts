import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { z } from 'zod'
import { useAuth } from '@/auth/AuthProvider'
import { apiGet, apiSend } from './client'
import { REPORT_TYPES, REVIEW_STATUSES } from './reviews'

/*
 * ASSUMED CONTRACT, mocked only. Follows docs/api-contract.md (T-21, T-22, T-23):
 *   GET  /vendors                     vendor list, each with its systems
 *   GET  /reports?vendorId=           NOT in the contract yet: the vendor's report history
 *   POST /reports                     create report item, returns presigned PUT URL (PDF only)
 *   GET  /reports/{reportId}          status and metadata
 * Change docs/api-contract.md in both repos before building these for real.
 */

export const REPORT_KINDS = ['Type I', 'Type II'] as const

export { useVendors, type Vendor } from './vendors'

export const ReportSummarySchema = z.object({
  reportId: z.string(),
  vendorId: z.string(),
  system: z.string(),
  reportType: z.enum(REPORT_TYPES),
  reportKind: z.enum(REPORT_KINDS),
  year: z.number().int(),
  /** Filled by the extract step from the report itself. Null until extraction succeeds. */
  periodEnd: z.iso.date().nullable(),
  status: z.enum(REVIEW_STATUSES),
  priorReportId: z.string().nullable(),
  failureReason: z.string().nullable(),
})
export type ReportSummary = z.infer<typeof ReportSummarySchema>

const ListOf = <T extends z.ZodType>(item: T) => z.object({ items: z.array(item) })

export const CreateReportResponseSchema = z.object({ reportId: z.string(), uploadUrl: z.string() })

export interface CreateReportInput {
  vendorId: string
  system: string
  reportType: (typeof REPORT_TYPES)[number]
  reportKind: (typeof REPORT_KINDS)[number]
  year: number
  fileName: string
  contentType: string
}

/** Statuses that mean extraction finished, so the report can be a "prior" for a later one. */
const HAS_EXTRACTION = new Set(['EXTRACTED', 'COMPARING', 'NO_PRIOR', 'READY_FOR_REVIEW', 'SIGNED_OFF'])

/** The partition key of the prior-report index (GSI2). Same vendor, report type and system only (D-24). */
export function lookupKey(vendorId: string, reportType: string, system: string) {
  return `VENDOR#${vendorId}#${reportType}#${system}`
}

export type CandidateVerdict = 'compared' | 'older' | 'newer-or-same' | 'no-extraction' | 'other-group'

export interface PriorPreview {
  key: string
  prior: ReportSummary | null
  /** Every report of this vendor, with why it is or is not the one compared. */
  candidates: { report: ReportSummary; verdict: CandidateVerdict }[]
  /** Newer reports in the same group that already ran with no prior. */
  newerWithNoPrior: ReportSummary[]
}

/**
 * Mirrors the backend lookup (T-09): newest report in the same group whose period ended
 * before this one. The real lookup uses the period end Claude extracts; at upload time we
 * only know the year the analyst picked, so the preview compares by year.
 */
export function previewPrior(
  history: readonly ReportSummary[],
  sel: { vendorId: string; system: string; reportType: string; year: number },
): PriorPreview {
  const key = lookupKey(sel.vendorId, sel.reportType, sel.system)
  const inGroup = (r: ReportSummary) => lookupKey(r.vendorId, r.reportType, r.system) === key
  const eligible = history
    .filter((r) => inGroup(r) && HAS_EXTRACTION.has(r.status) && r.year < sel.year)
    .sort((a, b) => b.year - a.year)
  const prior = eligible[0] ?? null

  const candidates = history
    .map((report) => {
      let verdict: CandidateVerdict
      if (!inGroup(report)) verdict = 'other-group'
      else if (report.year >= sel.year) verdict = 'newer-or-same'
      else if (!HAS_EXTRACTION.has(report.status)) verdict = 'no-extraction'
      else if (report.reportId === prior?.reportId) verdict = 'compared'
      else verdict = 'older'
      return { report, verdict }
    })
    .sort((a, b) => b.report.year - a.report.year)

  const newerWithNoPrior = history.filter((r) => inGroup(r) && r.year > sel.year && r.status === 'NO_PRIOR')
  return { key, prior, candidates, newerWithNoPrior }
}

export function useVendorReports(vendorId: string | null) {
  const { getAccessToken } = useAuth()
  return useQuery({
    queryKey: ['vendor-reports', vendorId],
    queryFn: ({ signal }) =>
      apiGet(`/reports?vendorId=${encodeURIComponent(vendorId!)}`, ListOf(ReportSummarySchema), getAccessToken, { signal }),
    enabled: vendorId != null,
  })
}

/** Create the report item, then PUT the PDF straight to S3 with the presigned URL. */
export function useUploadReport() {
  const { getAccessToken } = useAuth()
  return useMutation({
    mutationFn: async ({ input, file }: { input: CreateReportInput; file: File }) => {
      const created = await apiSend('POST', '/reports', input, CreateReportResponseSchema, getAccessToken)
      // No Authorization header: the presigned URL itself carries the permission.
      const put = await fetch(created.uploadUrl, { method: 'PUT', headers: { 'Content-Type': 'application/pdf' }, body: file })
      if (!put.ok) throw new Error(`Upload to S3 failed (${put.status})`)
      return created
    },
  })
}

const DONE = new Set(['NO_PRIOR', 'READY_FOR_REVIEW', 'SIGNED_OFF', 'FAILED'])

/** Poll the report status until the pipeline finishes. */
export function useReportStatus(reportId: string | null) {
  const { getAccessToken } = useAuth()
  const qc = useQueryClient()
  return useQuery({
    queryKey: ['report', reportId],
    queryFn: async ({ signal }) => {
      const r = await apiGet(`/reports/${reportId}`, ReportSummarySchema, getAccessToken, { signal })
      if (DONE.has(r.status)) {
        void qc.invalidateQueries({ queryKey: ['vendor-reports', r.vendorId] })
        void qc.invalidateQueries({ queryKey: ['reviews'] })
        void qc.invalidateQueries({ queryKey: ['vendors'] })
      }
      return r
    },
    enabled: reportId != null,
    refetchInterval: (q) => (q.state.data && DONE.has(q.state.data.status) ? false : 1000),
  })
}
