# SOC Report Review Tool: frontend

Internal app for third-party risk analysts to review vendor SOC reports. The analyst makes every decision.

The React SPA lives in [`frontend/`](frontend/).

Use synthetic data only. Do not commit real SOC reports, vendor details, font files or secrets.

## Architecture

![SOC Report Review Tool AWS architecture (v2)](docs/architecture/soc-review-architecture-v2.png)

Numbered steps are explained in [the v2 data flow](docs/architecture/soc-review-architecture-v2-data-flow.md). An [SVG version](docs/architecture/soc-review-architecture-v2.svg) is also available. The tech lead deck is [docs/presentations/soc-review-architecture-tech-lead.pptx](docs/presentations/soc-review-architecture-tech-lead.pptx). The full design lives in BackendSo `docs/architecture.md`.

### Hybrid option (proposal, not decided)

![Hybrid option: Amazon Quick front end with the v2 Step Functions pipeline](docs/architecture/soc-review-architecture-hybrid.png)

An alternative where Amazon Quick (Apps and Automate) owns intake, review tasks and sign-off, and calls the unchanged v2 pipeline through the API. Steps are explained in [the hybrid data flow](docs/architecture/soc-review-architecture-hybrid.md), with an [SVG version](docs/architecture/soc-review-architecture-hybrid.svg). This is a proposal only and is not reflected in BackendSo `docs/decisions.md`.

### Amazon Quick vs custom build

Design comparisons drafted from AWS documentation; Quick was not tested hands-on.

| Document | Formats |
|---|---|
| One-page summary: build in Quick or custom | [PDF](docs/quick-comparison/quick-vs-custom-one-page.pdf), [Word](docs/quick-comparison/quick-vs-custom-one-page.docx) |
| Full comparison | [PDF](docs/quick-comparison/quick-vs-custom-comparison.pdf) |
| Pros and cons by requirement | [PDF](docs/quick-comparison/quick-vs-custom-pros-cons.pdf), [Excel](docs/quick-comparison/quick-vs-custom-pros-cons.xlsx) |
| Quick knowledge base vs custom Bedrock brief (24 Nov 2026) | [PDF](docs/quick-comparison/quick-kb-vs-custom-brief.pdf) |
