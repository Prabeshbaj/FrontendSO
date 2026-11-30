import { describe, expect, it } from 'vitest'
import { lookupKey, previewPrior, type ReportSummary } from './uploads'

const rep = (over: Partial<ReportSummary>): ReportSummary => ({
  reportId: 'r', vendorId: 'ven-001', system: 'Core Platform', reportType: 'SOC 2', reportKind: 'Type II',
  year: 2025, periodEnd: '2025-09-30', status: 'SIGNED_OFF', priorReportId: null, failureReason: null, ...over,
})
const sel = { vendorId: 'ven-001', system: 'Core Platform', reportType: 'SOC 2', year: 2026 }

describe('previewPrior (mirrors T-09 prior lookup, D-24)', () => {
  it('builds the GSI2 key from vendor, report type and system', () => {
    expect(lookupKey('ven-001', 'SOC 2', 'Core Platform')).toBe('VENDOR#ven-001#SOC 2#Core Platform')
  })

  it('picks the newest earlier report in the same group', () => {
    const history = [rep({ reportId: 'a24', year: 2024 }), rep({ reportId: 'a25', year: 2025 })]
    expect(previewPrior(history, sel).prior?.reportId).toBe('a25')
  })

  it('never picks another system, report type or vendor', () => {
    const history = [
      rep({ reportId: 'sys', system: 'Managed Hosting' }),
      rep({ reportId: 'type', reportType: 'SOC 1' }),
      rep({ reportId: 'ven', vendorId: 'ven-002' }),
    ]
    const p = previewPrior(history, sel)
    expect(p.prior).toBeNull()
    expect(p.candidates.every((c) => c.verdict === 'other-group')).toBe(true)
  })

  it('skips reports whose extraction failed', () => {
    const history = [rep({ reportId: 'ok', year: 2024 }), rep({ reportId: 'bad', year: 2025, status: 'FAILED', periodEnd: null })]
    const p = previewPrior(history, sel)
    expect(p.prior?.reportId).toBe('ok')
    expect(p.candidates.find((c) => c.report.reportId === 'bad')?.verdict).toBe('no-extraction')
  })

  it('ignores same-year and newer reports, and flags a newer one that ran with no prior', () => {
    const history = [rep({ reportId: 'n', year: 2027, status: 'NO_PRIOR' })]
    const p = previewPrior(history, sel)
    expect(p.prior).toBeNull()
    expect(p.newerWithNoPrior.map((r) => r.reportId)).toEqual(['n'])
  })
})
