# Demo script: SOC Report Review (mock data)

Run from `frontend/`: `npm run dev:mock`, then open the URL Vite prints.
Everything is invented, synthetic data. Refreshing the browser resets the demo.

1. **Vendors**: seven made-up IT vendors (cloud, productivity, conversational AI, generative AI,
   DevOps, security, data). Point out the systems column: a vendor can have several systems,
   and comparison is per vendor + system + report type. Optionally add a vendor live.
2. **Reviews**: every report with its status. Filter by status "Ready for review".
3. **Nimbus Web Services, Compute and Storage, 2026** (`/reviews/rpt-nws-26`): the main story.
   - This report and the prior report side by side.
   - 8 changes suggested by Claude and checked in code: a new exception, a remediated exception, a 15-day coverage gap,
     a new subservice org, a reworded CUEC flagged "Possible rename", a new trust services
     category, a new auditor, and one flagged "Citation not verified".
   - Every Claude tag says "(suggested)". Confirm a few, Edit one (change the impact, add a
     comment), Reject the unverified one.
   - Sign-off and Generate Excel stay locked until every change has an action. Then write a
     conclusion and sign off. The tool records the sign-off, never a vendor decision.
4. **Stratus Workplace Cloud, Productivity Suite, 2026**: qualified opinion plus two change
   management exceptions.
5. **Conversa AI, 2026**: Type I to Type II.
6. **Lumina AI Labs, Model API, 2026**: an already signed-off review showing confirmed, edited
   and rejected actions.
7. **Upload report**: pick Quasar Data Cloud (first-time vendor). The preview says there is no
   earlier report. Upload 2025 (any PDF) and watch the pipeline finish as "No prior report",
   then switch to 2026: the preview now picks the 2025 report.
8. **Failed report**: Stratus Workplace Cloud, Identity Directory, 2026 shows a clear failure
   reason (password-protected PDF).

Not real yet: no AWS calls, no Okta (mock sign-in), and Excel is a CSV placeholder until the
template arrives (O-16).
