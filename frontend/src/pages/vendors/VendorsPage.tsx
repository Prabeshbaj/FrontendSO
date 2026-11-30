import { useMemo, useState } from 'react'
import { Link } from 'react-router'
import { createColumnHelper } from '@tanstack/react-table'
import { CRITICALITIES, useCreateVendor, useVendors, type Vendor } from '@/api/vendors'
import {
  Alert,
  Button,
  DataTable,
  PageHeader,
  SearchField,
  Select,
  StatusBadge,
  TextField,
  type BadgeTone,
  type CoreFeatures,
} from '@/theme/components'
import styles from './VendorsPage.module.css'

const CRIT_TONE: Record<Vendor['criticality'], BadgeTone> = { High: 'danger', Medium: 'warning', Low: 'neutral' }

const col = createColumnHelper<CoreFeatures, Vendor>()
const columns = col.columns([
  col.accessor('name', {
    header: 'Vendor',
    cell: (info) => (
      <span className={styles.vendorCell}>
        <Link to={`/reviews?q=${encodeURIComponent(info.getValue())}`} className={styles.vendor}>{info.getValue()}</Link>
        <span className={styles.sub}>{info.row.original.category}</span>
      </span>
    ),
  }),
  col.accessor('systems', { header: 'Systems', cell: (info) => info.getValue().join(', ') }),
  col.accessor('criticality', {
    header: 'Criticality',
    cell: (info) => <StatusBadge tone={CRIT_TONE[info.getValue()]}>{info.getValue()}</StatusBadge>,
  }),
  col.accessor('owner', { header: 'Business owner' }),
  col.accessor('reportCount', { header: 'Reports' }),
  col.accessor('latestYear', { header: 'Latest report', cell: (info) => info.getValue() ?? 'None yet' }),
])

const critOptions = CRITICALITIES.map((c) => ({ id: c, label: c }))

function AddVendorForm({ onDone }: { onDone: () => void }) {
  const create = useCreateVendor()
  const [name, setName] = useState('')
  const [category, setCategory] = useState('')
  const [systems, setSystems] = useState('')
  const [owner, setOwner] = useState('')
  const [criticality, setCriticality] = useState<string | null>('Medium')

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    await create.mutateAsync({
      name, category, owner,
      systems: systems.split(',').map((s) => s.trim()).filter(Boolean),
      criticality: (criticality ?? 'Medium') as Vendor['criticality'],
    })
    onDone()
  }

  return (
    <form className={styles.form} onSubmit={(e) => void submit(e)} aria-labelledby="add-h">
      <h2 id="add-h" className={styles.formTitle}>Add vendor</h2>
      <div className={styles.formGrid}>
        <TextField label="Vendor name" value={name} onChange={setName} isRequired placeholder="e.g. Orbit Analytics" />
        <TextField label="Category" value={category} onChange={setCategory} placeholder="e.g. Analytics SaaS" />
        <TextField
          label="Systems"
          value={systems}
          onChange={setSystems}
          isRequired
          placeholder="e.g. Reporting Portal, Data API"
          description="Comma separated. Each system gets its own report history."
        />
        <TextField label="Business owner" value={owner} onChange={setOwner} placeholder="e.g. Finance Systems" />
        <Select label="Criticality" options={critOptions} value={criticality} onChange={setCriticality} />
      </div>
      {create.isError && <Alert tone="danger" title="Could not add vendor">{create.error.message}</Alert>}
      <div className={styles.formActions}>
        <Button type="submit" isDisabled={create.isPending}>Save vendor</Button>
        <Button variant="text" onPress={onDone}>Cancel</Button>
      </div>
    </form>
  )
}

export function VendorsPage() {
  const vendors = useVendors()
  const [q, setQ] = useState('')
  const [adding, setAdding] = useState(false)
  const rows = useMemo(() => {
    const s = q.trim().toLowerCase()
    return (vendors.data?.items ?? []).filter(
      (v) => !s || v.name.toLowerCase().includes(s) || v.systems.some((x) => x.toLowerCase().includes(s)) || v.category.toLowerCase().includes(s),
    )
  }, [vendors.data, q])

  return (
    <>
      <PageHeader
        title="Vendors"
        lead="Third-party vendors and the systems they report on. A report is only ever compared with an earlier report for the same vendor, system and report type."
        actions={!adding && <Button variant="accent" onPress={() => setAdding(true)}>Add vendor</Button>}
      />
      <div className={`container ${styles.page}`}>
        {adding && <AddVendorForm onDone={() => setAdding(false)} />}
        <div className={styles.filters}>
          <SearchField label="Search vendor, category or system" value={q} onChange={setQ} placeholder="e.g. AI" />
        </div>
        {vendors.isError ? (
          <Alert tone="danger" title="Could not load vendors" />
        ) : (
          <DataTable
            caption="Vendors"
            columns={columns}
            data={rows}
            getRowId={(v) => v.vendorId}
            isLoading={vendors.isFetching}
            emptyMessage={q ? 'No vendors match this search.' : 'No vendors yet.'}
          />
        )}
      </div>
    </>
  )
}
