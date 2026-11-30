/*
 * In-memory mock backend for `npm run dev:mock` and tests. One store, so vendors, reviews,
 * uploads and comparisons always agree. SYNTHETIC data only (see ./data.ts).
 */
import type { Change, Comparison, Impact, ReportDetail } from '@/api/comparison'
import type { Review, ReviewStatus } from '@/api/reviews'
import { previewPrior, type ReportSummary } from '@/api/uploads'
import type { NewVendor, Vendor } from '@/api/vendors'
import { ANALYST, AUDITORS, SEED_VENDORS, SUBSERVICE, type SeedVendor } from './data'

type Kind = 'Type I' | 'Type II'
type RType = 'SOC 1' | 'SOC 2'

export interface StoredReport extends ReportDetail {
  priorReportId: string | null
  changes: Change[]
  signOff: Comparison['signOff']
  /** Set when the PDF lands in S3; drives the pretend pipeline. */
  uploadedAt: number | null
  updatedAt: string
}

interface State {
  vendors: SeedVendor[]
  reports: StoredReport[]
  seq: number
}

let state: State

/** Pretend pipeline: each stage takes STEP_MS after the PDF lands in S3. */
export const STEP_MS = 1500
const IN_FLIGHT: ReviewStatus[] = ['UPLOADING', 'EXTRACTING', 'EXTRACTED', 'COMPARING']

export function resetStore() {
  state = seed()
}

// ---------- seed ----------

const iso = (y: number, m: number, d: number) => new Date(Date.UTC(y, m - 1, d, 14)).toISOString()

function period(kind: Kind, year: number) {
  return kind === 'Type I'
    ? { periodStart: `${year}-09-30`, periodEnd: `${year}-09-30` }
    : { periodStart: `${year - 1}-10-01`, periodEnd: `${year}-09-30` }
}

function mk(
  reportId: string, vendorId: string, system: string, reportType: RType, reportKind: Kind, year: number,
  status: ReviewStatus, extra: Partial<StoredReport> = {},
): StoredReport {
  const vendor = SEED_VENDORS.find((v) => v.vendorId === vendorId)!
  const extracted = !['UPLOADING', 'EXTRACTING', 'FAILED'].includes(status)
  return {
    reportId, vendorId, vendorName: vendor.name, system, reportType, reportKind, year, status,
    ...(extracted ? period(reportKind, year) : { periodStart: null, periodEnd: null }),
    serviceAuditor: extracted ? AUDITORS[0] : null,
    opinion: extracted ? 'Unqualified' : null,
    pageCount: extracted ? 120 + ((year * 7 + reportId.length * 13) % 90) : null,
    exceptionCount: extracted ? 1 : null,
    subserviceOrgCount: extracted ? 2 : null,
    cuecCount: extracted ? 9 : null,
    failureReason: null,
    uploadedBy: ANALYST,
    priorReportId: null,
    changes: [],
    signOff: null,
    uploadedAt: null,
    updatedAt: iso(year, 11, 3 + (reportId.length % 20)),
    ...extra,
  }
}

const side = (value: string, page: number, excerpt: string) => ({ value, page, excerpt })

function ch(
  changeId: string, category: string, changeType: Change['changeType'], title: string,
  prior: Change['prior'], current: Change['current'], suggestedImpact: Impact, explanation: string,
  o: { possibleRename?: boolean; citationVerified?: boolean; action?: Change['action'] } = {},
): Change {
  return {
    changeId, category, changeType, title, prior, current, suggestedImpact, explanation,
    possibleRename: o.possibleRename ?? false, citationVerified: o.citationVerified ?? true, action: o.action ?? null,
  }
}

const done = (action: 'confirmed' | 'edited' | 'rejected', finalImpact: Impact | null, comment: string, at: string) => ({
  action, finalImpact, comment, by: ANALYST, at,
})

function seed(): State {
  const r: StoredReport[] = [
    // Nimbus Web Services: the main demo. Three years of SOC 2, plus a SOC 1 and a second system.
    mk('rpt-nws-24', 'ven-001', 'Compute and Storage', 'SOC 2', 'Type II', 2024, 'NO_PRIOR'),
    mk('rpt-nws-25', 'ven-001', 'Compute and Storage', 'SOC 2', 'Type II', 2025, 'SIGNED_OFF', {
      priorReportId: 'rpt-nws-24', exceptionCount: 1,
      changes: [
        ch('c1', 'Exceptions', 'added', 'New exception CC7.3: incident tickets missing root cause',
          null, side('CC7.3: 4 of 30 incident tickets had no root cause recorded', 51, 'For 4 of 30 incidents sampled, the root cause analysis field was not completed.'),
          'negative', 'A new exception in incident management that did not appear last year.',
          { action: done('confirmed', 'negative', 'Raised with vendor; remediation plan received.', iso(2025, 11, 20)) }),
      ],
      signOff: { by: ANALYST, at: iso(2025, 11, 21), conclusion: 'One new incident management exception; vendor remediation plan on file.' },
    }),
    mk('rpt-nws-26', 'ven-001', 'Compute and Storage', 'SOC 2', 'Type II', 2026, 'READY_FOR_REVIEW', {
      priorReportId: 'rpt-nws-25', serviceAuditor: AUDITORS[1], exceptionCount: 1, subserviceOrgCount: 3,
      periodStart: '2025-10-16',
      changes: [
        ch('c1', 'Exceptions', 'added', 'New exception CC6.2: access not removed for terminated users',
          null, side('CC6.2: 3 of 25 terminated users kept access beyond 24 hours', 48, 'For 3 of 25 terminated employees sampled, logical access was not removed within 24 hours of termination.'),
          'negative', 'A new access control exception. Terminated users keeping access is a common audit concern.'),
        ch('c2', 'Exceptions', 'removed', 'Prior exception CC7.3 no longer reported',
          side('CC7.3: 4 of 30 incident tickets had no root cause recorded', 51, 'For 4 of 30 incidents sampled, the root cause analysis field was not completed.'), null,
          'positive', 'Last year\'s incident management exception does not appear this year, which suggests it was remediated.'),
        ch('c3', 'Period', 'modified', 'Coverage gap of 15 days between reports',
          side('Period ended 2025-09-30', 3, 'for the period October 1, 2024 to September 30, 2025'),
          side('Period starts 2025-10-16', 3, 'for the period October 16, 2025 to September 30, 2026'),
          'negative', 'October 1 to 15, 2025 is not covered by either report. A bridge letter may be needed (bridge letters are open, O-10).'),
        ch('c4', 'Subservice orgs', 'added', `New subservice organisation: ${SUBSERVICE.colo}`,
          null, side(`${SUBSERVICE.colo}: data center hosting (carve-out)`, 22, `${SUBSERVICE.colo} provides data center colocation services. The carve-out method was used.`),
          'neutral', 'A new carved-out provider. Its own SOC report may need to be obtained.'),
        ch('c5', 'CUECs', 'modified', 'Access review CUEC reworded',
          side('Customers review user access quarterly', 30, 'Customers are responsible for reviewing user access to their accounts on a quarterly basis.'),
          side('User entities review platform access at least quarterly', 31, 'User entities should review access to the platform at least quarterly.'),
          'neutral', 'Claude matched these as the same item. The wording changed; the obligation looks the same.', { possibleRename: true }),
        ch('c6', 'Trust services categories', 'added', 'Confidentiality added to scope',
          null, side('Confidentiality', 8, 'the trust services criteria relevant to security, availability and confidentiality'),
          'positive', 'The report now covers an extra trust services category.'),
        ch('c7', 'Service auditor', 'modified', 'Service auditor changed',
          side(AUDITORS[0], 2, `${AUDITORS[0]}, Independent Service Auditor`), side(AUDITORS[1], 2, `${AUDITORS[1]}, Independent Service Auditor`),
          'neutral', 'A change of audit firm. Usually neutral, but worth noting.'),
        ch('c8', 'In-scope services', 'added', 'New in-scope service: Serverless Functions',
          null, side('Serverless Functions', 9, 'Serverless Functions, an event-driven compute service'),
          'neutral', 'A new service is in scope this year.', { citationVerified: false }),
      ],
    }),
    mk('rpt-nws-s1-26', 'ven-001', 'Compute and Storage', 'SOC 1', 'Type II', 2026, 'NO_PRIOR', { exceptionCount: 0 }),
    mk('rpt-nwsdb-25', 'ven-001', 'Managed Databases', 'SOC 2', 'Type II', 2025, 'NO_PRIOR'),
    mk('rpt-nwsdb-26', 'ven-001', 'Managed Databases', 'SOC 2', 'Type II', 2026, 'READY_FOR_REVIEW', {
      priorReportId: 'rpt-nwsdb-25', exceptionCount: 0,
      changes: [
        ch('c1', 'Exceptions', 'removed', 'Prior exception A1.2 no longer reported',
          side('A1.2: backup restore test not performed in Q2', 44, 'The quarterly backup restoration test was not performed for the second quarter.'), null,
          'positive', 'Last year\'s backup testing exception is gone.'),
        ch('c2', 'In-scope services', 'added', 'New in-scope service: Vector Search',
          null, side('Vector Search', 10, 'Vector Search, a managed similarity search service'), 'neutral', 'A new service is in scope.'),
      ],
    }),

    // Stratus Workplace Cloud: a qualified opinion this year.
    mk('rpt-swc-24', 'ven-002', 'Productivity Suite', 'SOC 2', 'Type II', 2024, 'NO_PRIOR'),
    mk('rpt-swc-25', 'ven-002', 'Productivity Suite', 'SOC 2', 'Type II', 2025, 'SIGNED_OFF', {
      priorReportId: 'rpt-swc-24', exceptionCount: 0,
      changes: [ch('c1', 'CUECs', 'added', 'New CUEC: customers configure retention policies', null,
        side('Customers configure data retention policies', 33, 'User entities are responsible for configuring retention policies that meet their requirements.'),
        'neutral', 'A new customer responsibility.', { action: done('confirmed', 'neutral', '', iso(2025, 11, 14)) })],
      signOff: { by: ANALYST, at: iso(2025, 11, 14), conclusion: 'No significant changes.' },
    }),
    mk('rpt-swc-26', 'ven-002', 'Productivity Suite', 'SOC 2', 'Type II', 2026, 'READY_FOR_REVIEW', {
      priorReportId: 'rpt-swc-25', opinion: 'Qualified', exceptionCount: 2,
      changes: [
        ch('c1', 'Opinion', 'modified', 'Opinion changed from unqualified to qualified',
          side('Unqualified', 4, 'In our opinion, in all material respects, the controls were suitably designed and operated effectively.'),
          side('Qualified', 4, 'Except for the matter described in the Basis for Qualified Opinion paragraph, the controls were suitably designed and operated effectively.'),
          'negative', 'The auditor qualified the opinion because of change management control failures.'),
        ch('c2', 'Exceptions', 'added', 'New exception CC8.1: changes deployed without approval',
          null, side('CC8.1: 6 of 40 production changes lacked approval', 57, 'For 6 of 40 changes sampled, there was no evidence of approval prior to deployment to production.'),
          'negative', 'Change management failures, and the basis for the qualified opinion.'),
        ch('c3', 'Exceptions', 'added', 'New exception CC8.1: emergency changes not reviewed after the fact',
          null, side('CC8.1: emergency changes not reviewed within 5 days', 58, 'Emergency changes were not reviewed within five business days as required by policy.'),
          'negative', 'A second change management exception.'),
        ch('c4', 'CUECs', 'removed', 'CUEC on retention policies removed',
          side('Customers configure data retention policies', 33, 'User entities are responsible for configuring retention policies that meet their requirements.'), null,
          'neutral', 'A customer responsibility no longer listed. Check whether the vendor now owns this control.'),
      ],
    }),
    mk('rpt-swcid-25', 'ven-002', 'Identity Directory', 'SOC 2', 'Type II', 2025, 'NO_PRIOR'),
    mk('rpt-swcid-26', 'ven-002', 'Identity Directory', 'SOC 2', 'Type II', 2026, 'FAILED', {
      failureReason: 'Textract could not read the PDF: the file is password protected. Upload an unprotected copy.',
    }),

    // Conversa AI: moved from Type I to Type II.
    mk('rpt-cai-25', 'ven-003', 'Virtual Assistant Platform', 'SOC 2', 'Type I', 2025, 'NO_PRIOR', { exceptionCount: 0 }),
    mk('rpt-cai-26', 'ven-003', 'Virtual Assistant Platform', 'SOC 2', 'Type II', 2026, 'READY_FOR_REVIEW', {
      priorReportId: 'rpt-cai-25', exceptionCount: 0, subserviceOrgCount: 1,
      changes: [
        ch('c1', 'Report kind', 'modified', 'Type I to Type II',
          side('Type I (as of 2025-09-30)', 1, 'Type 1 report on the suitability of the design of controls as of September 30, 2025'),
          side('Type II (2025-10-01 to 2026-09-30)', 1, 'Type 2 report on the suitability of design and operating effectiveness of controls'),
          'positive', 'Type II tests that controls worked over a period, not only that they were designed.'),
        ch('c2', 'Subservice orgs', 'removed', `Subservice organisation removed: ${SUBSERVICE.email}`,
          side(`${SUBSERVICE.email}: outbound email (carve-out)`, 19, `${SUBSERVICE.email} provides outbound email delivery.`), null,
          'neutral', 'A provider is no longer used, or is no longer listed.'),
        ch('c3', 'Subservice orgs', 'modified', `${SUBSERVICE.gpu}: method changed to inclusive`,
          side(`${SUBSERVICE.gpu}: carve-out`, 19, `${SUBSERVICE.gpu} provides GPU hosting. The carve-out method was used.`),
          side(`${SUBSERVICE.gpu}: inclusive`, 20, `${SUBSERVICE.gpu} provides GPU hosting. The inclusive method was used.`),
          'positive', 'The provider\'s controls are now tested inside this report.'),
      ],
    }),

    // Lumina AI Labs: already signed off, plus one report still in the pipeline.
    mk('rpt-lai-25', 'ven-004', 'Model API', 'SOC 2', 'Type II', 2025, 'NO_PRIOR'),
    mk('rpt-lai-26', 'ven-004', 'Model API', 'SOC 2', 'Type II', 2026, 'SIGNED_OFF', {
      priorReportId: 'rpt-lai-25', exceptionCount: 1,
      changes: [
        ch('c1', 'Exceptions', 'added', 'New exception CC6.1: MFA not enforced for 2 admin accounts', null,
          side('CC6.1: 2 of 15 admin accounts without MFA', 46, 'For 2 of 15 administrator accounts sampled, multi-factor authentication was not enforced.'),
          'negative', 'Missing MFA on privileged accounts.', { action: done('confirmed', 'negative', 'Vendor confirmed MFA enforced since 2026-10-05.', iso(2026, 11, 12)) }),
        ch('c2', 'Subservice orgs', 'added', `New subservice organisation: ${SUBSERVICE.gpu}`, null,
          side(`${SUBSERVICE.gpu}: GPU hosting (carve-out)`, 18, `${SUBSERVICE.gpu} provides GPU compute capacity. The carve-out method was used.`),
          'neutral', 'New carved-out provider.', { action: done('edited', 'negative', 'Critical dependency; request their SOC 2.', iso(2026, 11, 12)) }),
        ch('c3', 'In-scope services', 'added', 'New in-scope service: Fine-tuning', null,
          side('Fine-tuning', 9, 'Fine-tuning, a service to customise models'), 'neutral', 'New service.',
          { citationVerified: false, action: done('rejected', null, 'Service was already in scope; extraction error.', iso(2026, 11, 12)) }),
      ],
      signOff: { by: ANALYST, at: iso(2026, 11, 13), conclusion: 'One MFA exception, remediated per vendor. Requested subservice SOC 2.' },
    }),
    mk('rpt-laichat-25', 'ven-004', 'Enterprise Chat', 'SOC 2', 'Type II', 2025, 'NO_PRIOR', { exceptionCount: 0 }),
    mk('rpt-laichat-26', 'ven-004', 'Enterprise Chat', 'SOC 2', 'Type II', 2026, 'EXTRACTING', { uploadedAt: Date.now() }),

    // Helix DevOps: this year uploaded first, so it ran with no prior (wrong order).
    mk('rpt-hlx-26', 'ven-005', 'CI/CD Platform', 'SOC 2', 'Type II', 2026, 'NO_PRIOR', { exceptionCount: 0 }),

    // Vaultline Security: SOC 1 and SOC 2.
    mk('rpt-vls-24', 'ven-006', 'Endpoint Protection', 'SOC 2', 'Type II', 2024, 'NO_PRIOR'),
    mk('rpt-vls-25', 'ven-006', 'Endpoint Protection', 'SOC 2', 'Type II', 2025, 'SIGNED_OFF', {
      priorReportId: 'rpt-vls-24', exceptionCount: 0,
      changes: [ch('c1', 'Exceptions', 'removed', 'Prior exception CC7.2 no longer reported',
        side('CC7.2: alert triage SLA missed', 50, 'Alerts were not triaged within the defined SLA for 3 of 25 samples.'), null, 'positive', 'Remediated.',
        { action: done('confirmed', 'positive', '', iso(2025, 11, 9)) })],
      signOff: { by: ANALYST, at: iso(2025, 11, 9), conclusion: 'Improved; prior exception remediated.' },
    }),
    mk('rpt-vls-26', 'ven-006', 'Endpoint Protection', 'SOC 2', 'Type II', 2026, 'READY_FOR_REVIEW', {
      priorReportId: 'rpt-vls-25', exceptionCount: 0,
      changes: [
        ch('c1', 'CUECs', 'added', 'New CUEC: customers keep agents updated', null,
          side('Customers keep endpoint agents on a supported version', 29, 'User entities are responsible for keeping endpoint agents on a supported version.'),
          'neutral', 'A new customer responsibility that our desktop team would need to own.'),
        ch('c2', 'Subservice orgs', 'added', `New subservice organisation: ${SUBSERVICE.pay}`, null,
          side(`${SUBSERVICE.pay}: subscription billing (carve-out)`, 21, `${SUBSERVICE.pay} provides subscription billing services.`),
          'neutral', 'New carved-out provider; low relevance to security scope.'),
      ],
    }),
    mk('rpt-vls-s1-25', 'ven-006', 'Endpoint Protection', 'SOC 1', 'Type I', 2025, 'NO_PRIOR', { exceptionCount: 0 }),
    // Quasar Data Cloud: no reports yet (first-time vendor).
  ]
  return { vendors: SEED_VENDORS.map((v) => ({ ...v, systems: [...v.systems] })), reports: r, seq: 1 }
}

// ---------- pipeline ----------

function genericChanges(prior: StoredReport): Change[] {
  return [
    ch('c1', 'Exceptions', 'added', 'New exception CC6.3: role changes not approved', null,
      side('CC6.3: 2 of 20 role changes lacked approval', 47, 'For 2 of 20 role changes sampled, approval was not documented.'),
      'negative', 'A new access management exception.'),
    ch('c2', 'Service auditor', 'modified', 'Service auditor changed',
      side(prior.serviceAuditor ?? AUDITORS[0], 2, `${prior.serviceAuditor ?? AUDITORS[0]}, Independent Service Auditor`),
      side(AUDITORS[2], 2, `${AUDITORS[2]}, Independent Service Auditor`), 'neutral', 'A change of audit firm.'),
    ch('c3', 'CUECs', 'added', 'New CUEC: customers rotate API keys', null,
      side('Customers rotate API keys every 90 days', 31, 'User entities are responsible for rotating API keys at least every 90 days.'),
      'neutral', 'A new customer responsibility.'),
  ]
}

export function toSummary(r: StoredReport): ReportSummary {
  return {
    reportId: r.reportId, vendorId: r.vendorId, system: r.system, reportType: r.reportType, reportKind: r.reportKind,
    year: r.year, periodEnd: r.periodEnd, status: r.status, priorReportId: r.priorReportId, failureReason: r.failureReason,
  }
}

/** Move an in-flight report along, based on time since the PDF landed. */
function advance(r: StoredReport) {
  if (!IN_FLIGHT.includes(r.status) || r.uploadedAt == null) return
  const stage = Math.floor((Date.now() - r.uploadedAt) / STEP_MS)
  const p = period(r.reportKind, r.year)
  const extracted = { ...p, serviceAuditor: AUDITORS[2], opinion: 'Unqualified', pageCount: 142, exceptionCount: 1, subserviceOrgCount: 2, cuecCount: 10 }
  if (stage < 1) r.status = 'EXTRACTING'
  else if (stage < 2) Object.assign(r, extracted, { status: 'EXTRACTED' })
  else if (stage < 3) Object.assign(r, extracted, { status: 'COMPARING' })
  else {
    Object.assign(r, extracted)
    const { prior } = previewPrior(state.reports.filter((x) => x.reportId !== r.reportId).map(toSummary), r)
    const priorFull = prior ? state.reports.find((x) => x.reportId === prior.reportId)! : null
    r.priorReportId = priorFull?.reportId ?? null
    r.changes = priorFull ? genericChanges(priorFull) : []
    r.status = priorFull ? 'READY_FOR_REVIEW' : 'NO_PRIOR'
    r.updatedAt = new Date().toISOString()
  }
}

function tick() {
  state.reports.forEach(advance)
}

// ---------- queries and commands used by the handlers ----------

export function listVendors(): Vendor[] {
  tick()
  return state.vendors.map((v) => {
    const mine = state.reports.filter((r) => r.vendorId === v.vendorId)
    return { ...v, reportCount: mine.length, latestYear: mine.length ? Math.max(...mine.map((r) => r.year)) : null }
  })
}

export function createVendor(v: NewVendor): Vendor | string {
  if (!v.name.trim()) return 'Vendor name is required.'
  if (state.vendors.some((x) => x.name.toLowerCase() === v.name.trim().toLowerCase())) return 'A vendor with this name already exists.'
  const systems = [...new Set(v.systems.map((s) => s.trim()).filter(Boolean))]
  if (systems.length === 0) return 'Add at least one system.'
  const vendorId = `ven-${String(state.vendors.length + 1).padStart(3, '0')}`
  const created: SeedVendor = { ...v, name: v.name.trim(), systems, vendorId }
  state.vendors.push(created)
  return { ...created, reportCount: 0, latestYear: null }
}

export function vendorById(id: string) {
  return state.vendors.find((v) => v.vendorId === id)
}

export function reportsForVendor(vendorId: string): ReportSummary[] {
  tick()
  return state.reports.filter((r) => r.vendorId === vendorId).map(toSummary)
}

export function reportById(id: string) {
  tick()
  return state.reports.find((r) => r.reportId === id)
}

const effectiveImpact = (c: Change) => (c.action ? (c.action.action === 'rejected' ? null : c.action.finalImpact) : c.suggestedImpact)

export function listReviews(): Review[] {
  tick()
  return state.reports.map((r) => ({
    reportId: r.reportId, vendorId: r.vendorId, vendorName: r.vendorName, system: r.system,
    reportType: r.reportType, reportKind: r.reportKind,
    periodStart: r.periodStart ?? period(r.reportKind, r.year).periodStart,
    periodEnd: r.periodEnd ?? `${r.year}-09-30`,
    status: r.status,
    exceptionCount: r.exceptionCount ?? 0,
    negativeChangeCount: r.changes.filter((c) => effectiveImpact(c) === 'negative').length,
    updatedAt: r.updatedAt,
  }))
}

const detail = (r: StoredReport): ReportDetail => {
  const { priorReportId: _p, changes: _c, signOff: _s, uploadedAt: _u, updatedAt: _t, ...d } = r
  return d
}

export function comparison(id: string): Comparison | null {
  const r = reportById(id)
  if (!r) return null
  const prior = r.priorReportId ? state.reports.find((x) => x.reportId === r.priorReportId) ?? null : null
  return { report: detail(r), prior: prior ? detail(prior) : null, changes: r.changes, signOff: r.signOff }
}

export function createReport(input: {
  vendorId: string; system: string; reportType: RType; reportKind: Kind; year: number
}): StoredReport {
  const reportId = `rpt-new-${state.seq++}`
  const r = mk(reportId, input.vendorId, input.system, input.reportType, input.reportKind, input.year, 'UPLOADING', {
    updatedAt: new Date().toISOString(),
  })
  state.reports.push(r)
  return r
}

export function markUploaded(reportId: string) {
  const r = state.reports.find((x) => x.reportId === reportId && x.status === 'UPLOADING')
  if (!r) return false
  r.uploadedAt = Date.now()
  r.status = 'EXTRACTING'
  return true
}

export function actOnChange(
  reportId: string, changeId: string, body: { action: 'confirmed' | 'edited' | 'rejected'; finalImpact: Impact | null; comment: string },
): Change | string {
  const r = reportById(reportId)
  const c = r?.changes.find((x) => x.changeId === changeId)
  if (!r || !c) return 'Not found'
  if (r.status === 'SIGNED_OFF') return 'This review is signed off and can no longer change.'
  c.action = {
    action: body.action,
    finalImpact: body.action === 'rejected' ? null : body.action === 'confirmed' ? c.suggestedImpact : body.finalImpact,
    comment: body.comment,
    by: ANALYST,
    at: new Date().toISOString(),
  }
  r.updatedAt = c.action.at
  return c
}

export function signOff(reportId: string, conclusion: string): Comparison | { status: number; message: string } {
  const r = reportById(reportId)
  if (!r) return { status: 404, message: 'Not found' }
  if (r.status !== 'READY_FOR_REVIEW') return { status: 409, message: 'Only a report that is ready for review can be signed off.' }
  const pending = r.changes.filter((c) => !c.action).length
  if (pending > 0) return { status: 409, message: `${pending} change(s) still need an analyst action.` }
  if (!conclusion.trim()) return { status: 400, message: 'Write your conclusion before signing off.' }
  r.signOff = { by: ANALYST, at: new Date().toISOString(), conclusion: conclusion.trim() }
  r.status = 'SIGNED_OFF'
  r.updatedAt = r.signOff.at
  return comparison(reportId)!
}

/** Placeholder layout until the real template arrives (O-16). Uses analyst-final values only (D-26). */
export function comparisonCsv(reportId: string): string | null {
  const cmp = comparison(reportId)
  if (!cmp) return null
  const q = (v: unknown) => `"${String(v ?? '').replaceAll('"', '""')}"`
  const { report: r, prior } = cmp
  const lines = [
    ['Vendor', r.vendorName], ['System', r.system], ['Report', `${r.reportType} ${r.reportKind}`],
    ['Current period', `${r.periodStart} to ${r.periodEnd}`], ['Prior period', prior ? `${prior.periodStart} to ${prior.periodEnd}` : 'none'],
    ['Service auditor', r.serviceAuditor], [],
    ['Category', 'Change', 'Prior value', 'Prior page', 'Current value', 'Current page', 'Analyst action', 'Final impact (analyst)', 'Analyst comment'],
    ...cmp.changes.map((c) => [
      c.category, c.title, c.prior?.value, c.prior?.page, c.current?.value, c.current?.page,
      c.action?.action ?? 'pending', c.action?.finalImpact ?? '', c.action?.comment ?? '',
    ]),
    [], ['Analyst conclusion', cmp.signOff?.conclusion ?? ''], ['Signed off by', cmp.signOff?.by ?? ''], ['Signed off at', cmp.signOff?.at ?? ''],
  ]
  return lines.map((l) => l.map(q).join(',')).join('\r\n')
}

state = seed()

export { IN_FLIGHT }
