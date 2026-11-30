import { http, HttpResponse } from 'msw'
import { createReport, markUploaded, reportById, reportsForVendor, toSummary, vendorById } from './store'

export { resetStore as resetUploadMocks, STEP_MS } from './store'

/* Upload flow: POST /reports, PUT to the presigned URL, then poll GET /reports/{id}. */
export const uploadHandlers = [
  http.get('*/api/reports', ({ request }) => {
    const vendorId = new URL(request.url).searchParams.get('vendorId') ?? ''
    return HttpResponse.json({ items: reportsForVendor(vendorId) })
  }),

  http.post('*/api/reports', async ({ request }) => {
    const body = (await request.json()) as {
      vendorId: string; system: string; reportType: 'SOC 1' | 'SOC 2'; reportKind: 'Type I' | 'Type II'
      year: number; fileName: string; contentType: string
    }
    if (body.contentType !== 'application/pdf' || !body.fileName.toLowerCase().endsWith('.pdf')) {
      return HttpResponse.json({ message: 'Only PDF files are accepted.' }, { status: 400 })
    }
    const vendor = vendorById(body.vendorId)
    if (!vendor || !vendor.systems.includes(body.system)) {
      return HttpResponse.json({ message: 'Unknown vendor or system.' }, { status: 400 })
    }
    const r = createReport(body)
    // Real API: presigned S3 PUT for vendors/<vendorId>/<year>/<reportId>/report.pdf
    return HttpResponse.json({
      reportId: r.reportId,
      uploadUrl: `https://mock-s3.local/vendors/${body.vendorId}/${body.year}/${r.reportId}/report.pdf`,
    })
  }),

  // Stands in for S3. In the real app the browser PUTs straight to the reports bucket,
  // and the S3 ObjectCreated event starts Step Functions.
  http.put('https://mock-s3.local/*', ({ request }) => {
    const reportId = new URL(request.url).pathname.split('/')[4]
    return markUploaded(reportId) ? new HttpResponse(null, { status: 200 }) : new HttpResponse(null, { status: 403 })
  }),

  http.get('*/api/reports/:reportId', ({ params }) => {
    const r = reportById(String(params.reportId))
    return r ? HttpResponse.json(toSummary(r)) : HttpResponse.json({ message: 'Not found' }, { status: 404 })
  }),
]
