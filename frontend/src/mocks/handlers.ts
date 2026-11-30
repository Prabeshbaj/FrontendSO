import { http, HttpResponse } from 'msw'
import type { Review } from '@/api/reviews'
import type { NewVendor } from '@/api/vendors'
import { actOnChange, comparison, comparisonCsv, createVendor, listReviews, listVendors, signOff } from './store'
import { uploadHandlers } from './uploads'

export const handlers = [
  // Specific /reports/{id}/... routes first, before the upload handlers' /reports/{id}.
  http.get('*/api/reports/:reportId/comparison', ({ params }) => {
    const c = comparison(String(params.reportId))
    return c ? HttpResponse.json(c) : HttpResponse.json({ message: 'Not found' }, { status: 404 })
  }),

  http.post('*/api/reports/:reportId/changes/:changeId/actions', async ({ params, request }) => {
    const body = (await request.json()) as Parameters<typeof actOnChange>[2]
    const res = actOnChange(String(params.reportId), String(params.changeId), body)
    if (typeof res === 'string') return HttpResponse.json({ message: res }, { status: res === 'Not found' ? 404 : 409 })
    return HttpResponse.json(res)
  }),

  http.post('*/api/reports/:reportId/sign-off', async ({ params, request }) => {
    const { conclusion } = (await request.json()) as { conclusion: string }
    const res = signOff(String(params.reportId), conclusion ?? '')
    return 'status' in res ? HttpResponse.json({ message: res.message }, { status: res.status }) : HttpResponse.json(res)
  }),

  http.post('*/api/reports/:reportId/excel', ({ params }) => {
    const id = String(params.reportId)
    const csv = comparisonCsv(id)
    if (csv == null) return HttpResponse.json({ message: 'Not found' }, { status: 404 })
    // Real API: openpyxl fills the template, saves comparison.xlsx to S3, returns a presigned GET.
    const downloadUrl = `data:text/csv;charset=utf-8,${encodeURIComponent('﻿' + csv)}`
    return HttpResponse.json({ downloadUrl, fileName: `${id}-comparison.csv` })
  }),

  ...uploadHandlers,

  http.get('*/api/vendors', () => HttpResponse.json({ items: listVendors() })),

  http.post('*/api/vendors', async ({ request }) => {
    const res = createVendor((await request.json()) as NewVendor)
    return typeof res === 'string' ? HttpResponse.json({ message: res }, { status: 400 }) : HttpResponse.json(res)
  }),

  http.get('*/api/reviews', ({ request }) => {
    const url = new URL(request.url)
    const q = (url.searchParams.get('q') ?? '').toLowerCase()
    const status = url.searchParams.get('status')
    const reportType = url.searchParams.get('reportType')
    const year = url.searchParams.get('year')
    const sort = (url.searchParams.get('sort') ?? 'updatedAt') as keyof Review
    const dir = url.searchParams.get('dir') === 'asc' ? 1 : -1
    const page = Number(url.searchParams.get('page') ?? 1)
    const pageSize = Number(url.searchParams.get('pageSize') ?? 20)

    const filtered = listReviews()
      .filter((r) => !q || r.vendorName.toLowerCase().includes(q) || r.system.toLowerCase().includes(q))
      .filter((r) => !status || r.status === status)
      .filter((r) => !reportType || r.reportType === reportType)
      .filter((r) => !year || r.periodEnd.startsWith(year))
      .sort((a, b) => String(a[sort]).localeCompare(String(b[sort])) * dir)

    return HttpResponse.json({
      items: filtered.slice((page - 1) * pageSize, page * pageSize),
      total: filtered.length,
      page,
      pageSize,
    })
  }),
]
