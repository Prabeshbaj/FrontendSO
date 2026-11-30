import { useMemo, useRef, useState } from 'react'
import { Link } from 'react-router'
import { REPORT_TYPES, type ReviewStatus } from '@/api/reviews'
import {
  REPORT_KINDS,
  previewPrior,
  useReportStatus,
  useUploadReport,
  useVendorReports,
  useVendors,
  type CandidateVerdict,
  type ReportSummary,
} from '@/api/uploads'
import { Alert, Button, PageHeader, Select, StatusBadge, type BadgeTone } from '@/theme/components'
import styles from './UploadPage.module.css'

type ReportType = (typeof REPORT_TYPES)[number]
type ReportKind = (typeof REPORT_KINDS)[number]

const thisYear = new Date().getFullYear()
const yearOptions = Array.from({ length: 5 }, (_, i) => String(thisYear - i)).map((y) => ({ id: y, label: y }))
const typeOptions = REPORT_TYPES.map((t) => ({ id: t, label: t }))
const kindOptions = REPORT_KINDS.map((k) => ({ id: k, label: k }))

const STATUS: Record<ReviewStatus, { label: string; tone: BadgeTone }> = {
  UPLOADING: { label: 'Uploading', tone: 'neutral' },
  EXTRACTING: { label: 'Extracting', tone: 'info' },
  EXTRACTED: { label: 'Extracted', tone: 'info' },
  COMPARING: { label: 'Comparing', tone: 'info' },
  NO_PRIOR: { label: 'No prior report', tone: 'warning' },
  READY_FOR_REVIEW: { label: 'Ready for review', tone: 'info' },
  SIGNED_OFF: { label: 'Signed off', tone: 'success' },
  FAILED: { label: 'Failed', tone: 'danger' },
}

const VERDICT: Record<CandidateVerdict, { label: string; tone: BadgeTone }> = {
  compared: { label: 'Will be compared', tone: 'success' },
  older: { label: 'Older, not the latest', tone: 'neutral' },
  'newer-or-same': { label: 'Same year or newer', tone: 'neutral' },
  'no-extraction': { label: 'Skipped: no extraction', tone: 'danger' },
  'other-group': { label: 'Different system or type', tone: 'neutral' },
}

/** Pipeline stages shown after upload, in order. Matches the Step Functions workflow. */
const STAGES: { status: ReviewStatus; label: string; detail: string }[] = [
  { status: 'UPLOADING', label: 'Upload to S3', detail: 'Browser PUTs the PDF to the presigned URL' },
  { status: 'EXTRACTING', label: 'Read and extract', detail: 'Textract reads every page, then Claude fills the schema' },
  { status: 'EXTRACTED', label: 'Citations checked', detail: 'Code checks each excerpt is on its cited page' },
  { status: 'COMPARING', label: 'Compare', detail: 'Code finds the prior report and diffs the two' },
]
const ORDER: ReviewStatus[] = ['UPLOADING', 'EXTRACTING', 'EXTRACTED', 'COMPARING']

function ReportLine({ report }: { report: ReportSummary }) {
  return (
    <span>
      <strong>{report.year}</strong> · {report.reportType} {report.reportKind} · {report.system}
    </span>
  )
}

export function UploadPage() {
  const vendors = useVendors()
  const [vendorId, setVendorId] = useState<string | null>(null)
  const [system, setSystem] = useState<string | null>(null)
  const [reportType, setReportType] = useState<ReportType | null>(null)
  const [reportKind, setReportKind] = useState<ReportKind | null>('Type II')
  const [year, setYear] = useState<string | null>(null)
  const [file, setFile] = useState<File | null>(null)
  const fileInput = useRef<HTMLInputElement>(null)
  const [reportId, setReportId] = useState<string | null>(null)

  const history = useVendorReports(vendorId)
  const upload = useUploadReport()
  const status = useReportStatus(reportId)

  const vendor = vendors.data?.items.find((v) => v.vendorId === vendorId) ?? null
  const ready = vendor && system && reportType && reportKind && year
  const preview = useMemo(
    () =>
      ready && history.data
        ? previewPrior(history.data.items, { vendorId: vendor.vendorId, system, reportType, year: Number(year) })
        : null,
    [ready, history.data, vendor, system, reportType, year],
  )
  const fileError = file && file.type !== 'application/pdf' ? 'Only PDF files are accepted.' : null
  const canUpload = Boolean(ready && file && !fileError && !upload.isPending && reportId == null)

  function startOver() {
    setReportId(null)
    setFile(null)
    upload.reset()
    if (fileInput.current) fileInput.current.value = ''
  }

  async function onUpload() {
    if (!ready || !file) return
    const res = await upload.mutateAsync({
      input: { vendorId: vendor.vendorId, system, reportType, reportKind, year: Number(year), fileName: file.name, contentType: file.type },
      file,
    })
    setReportId(res.reportId)
  }

  const current = status.data
  const busy = reportId != null && (!current || ORDER.includes(current.status))

  return (
    <>
      <PageHeader
        title="Upload report"
        lead="Pick the vendor, system and report type, then upload the PDF. The preview shows which earlier report it will be compared with."
      />
      <div className={`container ${styles.page}`}>
        <Alert title="Synthetic PDFs only">
          Do not upload real SOC reports until InfoSec and Legal approve (O-4). In mock mode the file never leaves your browser.
        </Alert>

        <div className={styles.grid}>
          <section className={styles.card} aria-labelledby="details-h">
            <h2 id="details-h" className={styles.cardTitle}>1. Report details</h2>
            {vendors.isError && <Alert tone="danger" title="Could not load vendors" />}
            <div className={styles.fields}>
              <Select
                label="Vendor"
                placeholder="Choose a vendor"
                options={(vendors.data?.items ?? []).map((v) => ({ id: v.vendorId, label: v.name }))}
                value={vendorId}
                onChange={(v) => {
                  setVendorId(v)
                  setSystem(null)
                  startOver()
                }}
              />
              <Select
                label="System"
                placeholder={vendor ? 'Choose a system' : 'Choose a vendor first'}
                options={(vendor?.systems ?? []).map((s) => ({ id: s, label: s }))}
                value={system}
                onChange={(v) => { setSystem(v); startOver() }}
              />
              <Select
                label="Report type"
                placeholder="SOC 1 or SOC 2"
                options={typeOptions}
                value={reportType}
                onChange={(v) => { setReportType(v as ReportType | null); startOver() }}
              />
              <Select
                label="Type I or Type II"
                placeholder="Choose"
                options={kindOptions}
                value={reportKind}
                onChange={(v) => setReportKind(v as ReportKind | null)}
              />
              <Select
                label="Report year (period end)"
                placeholder="Choose a year"
                options={yearOptions}
                value={year}
                onChange={(v) => { setYear(v); startOver() }}
              />
            </div>
            <p className={styles.hint}>
              System is a list, not free text. "Payroll Cloud" and "payroll-cloud" would never match each other.
            </p>

            <div className={styles.file}>
              <label htmlFor="pdf" className={styles.fileLabel}>PDF file</label>
              <input
                id="pdf"
                ref={fileInput}
                type="file"
                accept="application/pdf,.pdf"
                onChange={(e) => setFile(e.target.files?.[0] ?? null)}
                disabled={reportId != null}
              />
              {fileError && <p className={styles.error} role="alert">{fileError}</p>}
            </div>

            <div className={styles.actions}>
              <Button onPress={() => void onUpload()} isDisabled={!canUpload}>
                {upload.isPending ? 'Uploading…' : 'Upload and start'}
              </Button>
              {reportId && !busy && <Button variant="secondary" onPress={startOver}>Upload another</Button>}
            </div>
            {upload.isError && <Alert tone="danger" title="Upload failed">{upload.error.message}</Alert>}
          </section>

          <section className={styles.card} aria-labelledby="preview-h">
            <h2 id="preview-h" className={styles.cardTitle}>2. Which report will it be compared with?</h2>
            {!ready && (
              <p className={styles.muted}>
                Choose vendor, system, report type and year. Only reports with the <strong>same vendor, same system and same
                report type</strong> are ever compared (D-24).
              </p>
            )}
            {ready && history.isPending && <p className={styles.muted}>Loading this vendor's reports…</p>}
            {preview && (
              <div className={styles.preview}>
                <div>
                  <p className={styles.small}>Lookup group (DynamoDB GSI2 key)</p>
                  <code className={styles.key}>{preview.key}</code>
                </div>

                {preview.prior ? (
                  <div className={styles.match} role="status">
                    <p className={styles.small}>Compared with</p>
                    <ReportLine report={preview.prior} />
                    <p className={styles.small}>The newest report in this group from before {year}.</p>
                  </div>
                ) : (
                  <Alert title="No earlier report in this group">
                    <p>
                      This report will finish as <strong>No prior report</strong> and show a single-report summary. If this is
                      the vendor's first time, upload last year's report first.
                    </p>
                    <div className={styles.inlineAction}>
                      <Button size="sm" variant="secondary" onPress={() => setYear(String(Number(year) - 1))}>
                        Switch to {Number(year) - 1}
                      </Button>
                    </div>
                  </Alert>
                )}

                {preview.newerWithNoPrior.length > 0 && (
                  <Alert title="A newer report already ran with nothing to compare">
                    The {preview.newerWithNoPrior.map((r) => r.year).join(', ')} report finished as "No prior report". Nothing
                    re-runs its comparison automatically yet. How to handle this is not decided.
                  </Alert>
                )}

                <div>
                  <p className={styles.small}>All reports for {vendor?.name}</p>
                  {preview.candidates.length === 0 ? (
                    <p className={styles.muted}>None yet. This vendor has no uploaded reports.</p>
                  ) : (
                    <ul className={styles.list}>
                      {preview.candidates.map(({ report, verdict }) => (
                        <li key={report.reportId} className={verdict === 'other-group' ? styles.dim : undefined}>
                          <ReportLine report={report} />
                          <span className={styles.badges}>
                            <StatusBadge tone={STATUS[report.status].tone}>{STATUS[report.status].label}</StatusBadge>
                            <StatusBadge tone={VERDICT[verdict].tone}>{VERDICT[verdict].label}</StatusBadge>
                          </span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
                <p className={styles.small}>
                  Preview uses the year you picked. The real lookup uses the period end date Claude extracts from the PDF.
                </p>
              </div>
            )}
          </section>
        </div>

        {reportId && (
          <section className={styles.card} aria-labelledby="progress-h" aria-live="polite">
            <h2 id="progress-h" className={styles.cardTitle}>3. Pipeline progress</h2>
            <ol className={styles.stages}>
              {STAGES.map((s, i) => {
                const at = current ? ORDER.indexOf(current.status) : 0
                const finished = current && !ORDER.includes(current.status)
                const state = finished || i < at ? 'done' : i === at ? 'active' : 'todo'
                return (
                  <li key={s.status} className={styles[state]}>
                    <span className={styles.dot} aria-hidden="true">{state === 'done' ? '✓' : i + 1}</span>
                    <span>
                      <strong>{s.label}</strong>
                      <span className={styles.small}> {s.detail}</span>
                      <span className="visually-hidden"> ({state})</span>
                    </span>
                  </li>
                )
              })}
            </ol>
            {current?.status === 'READY_FOR_REVIEW' && (
              <Alert title="Ready for review">
                Compared with report {current.priorReportId}. The analyst now confirms, edits or rejects every change.{' '}
                <Link to={`/reviews/${current.reportId}`}>Open the review</Link>
              </Alert>
            )}
            {current?.status === 'NO_PRIOR' && (
              <Alert title="No prior report">
                Nothing earlier in this group, so there is no comparison. This report is now the baseline for next year's.
              </Alert>
            )}
            {current?.status === 'FAILED' && (
              <Alert tone="danger" title="Processing failed">{current.failureReason ?? 'Unknown error'}</Alert>
            )}
          </section>
        )}
      </div>
    </>
  )
}
