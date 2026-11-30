import { useState } from 'react'
import { Link, useNavigate, useParams } from 'react-router'
import {
  IMPACTS,
  useChangeAction,
  useComparison,
  useGenerateExcel,
  useSignOff,
  type ActionKind,
  type Change,
  type Impact,
  type ReportDetail,
  type Side,
} from '@/api/comparison'
import { ApiError } from '@/api/client'
import { Alert, Button, PageHeader, Select, StatusBadge, TextField, type BadgeTone } from '@/theme/components'
import styles from './ReviewPage.module.css'

const IMPACT_TONE: Record<Impact, BadgeTone> = { positive: 'success', negative: 'danger', neutral: 'neutral' }
const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1)
const impactOptions = IMPACTS.map((i) => ({ id: i, label: cap(i) }))
const ACTION_LABEL: Record<ActionKind, string> = { confirmed: 'Confirmed', edited: 'Edited', rejected: 'Rejected' }

const fmtDate = (d: string | null) =>
  d ? new Date(`${d}T00:00:00Z`).toLocaleDateString(undefined, { year: 'numeric', month: 'short', day: 'numeric', timeZone: 'UTC' }) : 'Not stated'
const fmtTime = (t: string) => new Date(t).toLocaleString(undefined, { dateStyle: 'medium', timeStyle: 'short' })

const PROCESSING: Record<string, string> = {
  UPLOADING: 'Waiting for the PDF upload',
  EXTRACTING: 'Textract is reading the PDF and Claude is extracting',
  EXTRACTED: 'Citations are being checked',
  COMPARING: 'Comparing with the prior report',
}

function ReportCard({ title, r }: { title: string; r: ReportDetail | null }) {
  return (
    <section className={styles.summaryCard} aria-label={title}>
      <h2 className={styles.cardTitle}>{title}</h2>
      {r ? (
        <dl className={styles.facts}>
          <dt>Report</dt><dd>{r.reportType} {r.reportKind} · {r.year}</dd>
          <dt>Period</dt><dd>{r.reportKind === 'Type I' ? `As of ${fmtDate(r.periodEnd)}` : `${fmtDate(r.periodStart)} to ${fmtDate(r.periodEnd)}`}</dd>
          <dt>Service auditor</dt><dd>{r.serviceAuditor ?? 'Not stated'}</dd>
          <dt>Opinion</dt><dd>{r.opinion ?? 'Not stated'}</dd>
          <dt>Exceptions</dt><dd>{r.exceptionCount ?? '–'}</dd>
          <dt>Subservice orgs</dt><dd>{r.subserviceOrgCount ?? '–'}</dd>
          <dt>CUECs</dt><dd>{r.cuecCount ?? '–'}</dd>
          <dt>Pages</dt><dd>{r.pageCount ?? '–'}</dd>
        </dl>
      ) : (
        <p className={styles.muted}>No earlier report for this vendor, system and report type.</p>
      )}
    </section>
  )
}

function Evidence({ label, side }: { label: string; side: Side | null }) {
  return (
    <div className={styles.side}>
      <p className={styles.sideLabel}>{label}</p>
      {side ? (
        <>
          <p className={styles.value}>{side.value}</p>
          <blockquote className={styles.excerpt}>
            <span className={styles.pageRef}>Page {side.page}</span> “{side.excerpt}”
          </blockquote>
        </>
      ) : (
        <p className={styles.muted}>Not in this report</p>
      )}
    </div>
  )
}

function ChangeCard({ change, reportId, locked }: { change: Change; reportId: string; locked: boolean }) {
  const act = useChangeAction(reportId)
  const [mode, setMode] = useState<'idle' | 'edit' | 'reject'>('idle')
  const [impact, setImpact] = useState<string | null>(change.suggestedImpact)
  const [comment, setComment] = useState('')
  const a = change.action

  const save = (action: ActionKind) =>
    act.mutate(
      { changeId: change.changeId, action, finalImpact: action === 'edited' ? (impact as Impact) : null, comment },
      { onSuccess: () => { setMode('idle'); setComment('') } },
    )

  return (
    <article className={`${styles.change} ${a ? styles.actioned : ''}`} aria-labelledby={`t-${change.changeId}`}>
      <header className={styles.changeHead}>
        <div className={styles.chips}>
          <span className={styles.category}>{change.category}</span>
          <StatusBadge tone="neutral">{cap(change.changeType)}</StatusBadge>
          {change.possibleRename && <StatusBadge tone="warning">Possible rename</StatusBadge>}
          {!change.citationVerified && <StatusBadge tone="danger">Citation not verified</StatusBadge>}
        </div>
        <h3 id={`t-${change.changeId}`} className={styles.changeTitle}>{change.title}</h3>
      </header>

      <div className={styles.evidence}>
        <Evidence label="Prior report" side={change.prior} />
        <Evidence label="This report" side={change.current} />
      </div>

      <div className={styles.suggestion}>
        <span className={styles.suggestLabel}>Claude, suggested:</span>
        <StatusBadge tone={IMPACT_TONE[change.suggestedImpact]}>{cap(change.suggestedImpact)} (suggested)</StatusBadge>
        <span className={styles.explain}>{change.explanation}</span>
      </div>

      <div className={styles.analyst}>
        {a && mode === 'idle' ? (
          <div className={styles.decided}>
            <p>
              <strong>{ACTION_LABEL[a.action]}</strong>
              {a.finalImpact && (
                <> · final impact <StatusBadge tone={IMPACT_TONE[a.finalImpact]}>{cap(a.finalImpact)}</StatusBadge></>
              )}
              <span className={styles.by}> by {a.by}, {fmtTime(a.at)}</span>
            </p>
            {a.comment && <p className={styles.comment}>“{a.comment}”</p>}
            {!locked && <Button size="sm" variant="text" onPress={() => setMode('edit')}>Change</Button>}
          </div>
        ) : mode === 'idle' ? (
          <div className={styles.buttons} role="group" aria-label={`Analyst action for: ${change.title}`}>
            <Button size="sm" onPress={() => save('confirmed')} isDisabled={act.isPending || locked}>Confirm suggestion</Button>
            <Button size="sm" variant="secondary" onPress={() => setMode('edit')} isDisabled={locked}>Edit</Button>
            <Button size="sm" variant="secondary" onPress={() => setMode('reject')} isDisabled={locked}>Reject</Button>
          </div>
        ) : (
          <div className={styles.editor}>
            {mode === 'edit' && <Select label="Final impact (your decision)" options={impactOptions} value={impact} onChange={setImpact} />}
            <TextField
              label={mode === 'reject' ? 'Why is this not a real change?' : 'Comment'}
              value={comment}
              onChange={setComment}
              multiline
            />
            <div className={styles.buttons}>
              <Button size="sm" onPress={() => save(mode === 'edit' ? 'edited' : 'rejected')} isDisabled={act.isPending}>
                {mode === 'edit' ? 'Save' : 'Reject change'}
              </Button>
              <Button size="sm" variant="text" onPress={() => setMode('idle')}>Cancel</Button>
            </div>
          </div>
        )}
        {act.isError && <Alert tone="danger" title="Could not save">{act.error.message}</Alert>}
      </div>
    </article>
  )
}

export function ReviewPage() {
  const { reportId = '' } = useParams()
  const navigate = useNavigate()
  const q = useComparison(reportId)
  const sign = useSignOff(reportId)
  const excel = useGenerateExcel(reportId)
  const [conclusion, setConclusion] = useState('')

  if (q.isPending) return <div className="container"><p className={styles.loading}>Loading review…</p></div>
  if (q.isError) {
    const notFound = q.error instanceof ApiError && q.error.status === 404
    return (
      <>
        <PageHeader title={notFound ? 'Review not found' : 'Could not load review'} />
        <div className="container"><Link to="/reviews">Back to reviews</Link></div>
      </>
    )
  }

  const { report, prior, changes, signOff } = q.data
  const done = changes.filter((c) => c.action).length
  const allDone = done === changes.length
  const signedOff = report.status === 'SIGNED_OFF'
  const processing = PROCESSING[report.status]

  async function downloadExcel() {
    const res = await excel.mutateAsync()
    const a = document.createElement('a')
    a.href = res.downloadUrl
    a.download = res.fileName
    a.click()
  }

  return (
    <>
      <PageHeader
        title={report.vendorName}
        lead={`${report.system} · ${report.reportType} ${report.reportKind} · ${report.year}. Uploaded by ${report.uploadedBy}.`}
        actions={<Button variant="secondary" onPress={() => navigate('/reviews')}>All reviews</Button>}
      />
      <div className={`container ${styles.page}`}>
        {processing && (
          <Alert title="Still processing">{processing}. This page updates by itself.</Alert>
        )}
        {report.status === 'FAILED' && (
          <Alert tone="danger" title="Processing failed">
            <p>{report.failureReason}</p>
            <div className={styles.inline}><Button size="sm" variant="secondary" onPress={() => navigate('/uploads')}>Upload again</Button></div>
          </Alert>
        )}

        {!processing && report.status !== 'FAILED' && (
          <div className={styles.summary}>
            <ReportCard title="This report" r={report} />
            <ReportCard title="Prior report" r={prior} />
          </div>
        )}

        {report.status === 'NO_PRIOR' && (
          <Alert title="No comparison for this report">
            There is no earlier {report.reportType} report for {report.vendorName} · {report.system}, so this is a single-report
            summary. It becomes the baseline for next year's comparison. Whether a baseline needs its own sign-off is not decided yet.
          </Alert>
        )}

        {changes.length > 0 && (
          <section aria-labelledby="changes-h" className={styles.changes}>
            <div className={styles.changesHead}>
              <h2 id="changes-h">What changed since the prior report</h2>
              <p className={styles.progress} aria-live="polite">
                <strong>{done} of {changes.length}</strong> changes actioned
              </p>
            </div>
            <div className={styles.bar} aria-hidden="true"><span style={{ width: `${(done / changes.length) * 100}%` }} /></div>
            <p className={styles.muted}>
              Claude compared the two extractions and suggested these changes. Code checked that every change points at items and pages in both reports.
              You make every decision.
            </p>
            {changes.map((c) => <ChangeCard key={c.changeId} change={c} reportId={report.reportId} locked={signedOff} />)}
          </section>
        )}

        {(report.status === 'READY_FOR_REVIEW' || signedOff) && (
          <section aria-labelledby="signoff-h" className={styles.signoff}>
            <h2 id="signoff-h" className={styles.cardTitle}>Conclusion and sign-off</h2>
            {signedOff && signOff ? (
              <Alert title={`Signed off by ${signOff.by}, ${fmtTime(signOff.at)}`}>
                <p>“{signOff.conclusion}”</p>
              </Alert>
            ) : (
              <>
                <TextField
                  label="Your conclusion"
                  description="Your own words. The tool records your sign-off; it never approves or rejects the vendor."
                  value={conclusion}
                  onChange={setConclusion}
                  multiline
                />
                {!allDone && (
                  <p className={styles.blocked} role="status">
                    Sign-off unlocks when every change has an action. {changes.length - done} still pending.
                  </p>
                )}
              </>
            )}
            <div className={styles.buttons}>
              <Button variant="secondary" onPress={() => void downloadExcel()} isDisabled={!allDone || excel.isPending}>
                {excel.isPending ? 'Generating…' : 'Generate Excel'}
              </Button>
              {!signedOff && (
                <Button
                  variant="accent"
                  onPress={() => sign.mutate(conclusion)}
                  isDisabled={!allDone || !conclusion.trim() || sign.isPending}
                >
                  Sign off review
                </Button>
              )}
            </div>
            <p className={styles.muted}>Excel uses your final values, not Claude's suggestions. Placeholder layout until the real template arrives (O-16).</p>
            {sign.isError && <Alert tone="danger" title="Could not sign off">{sign.error.message}</Alert>}
            {excel.isError && <Alert tone="danger" title="Could not generate Excel">{excel.error.message}</Alert>}
          </section>
        )}
      </div>
    </>
  )
}
