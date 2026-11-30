# SOC Report Review Tool: frontend

Internal app for third-party risk analysts to review vendor SOC reports. The analyst makes every decision.

The React SPA lives in [`frontend/`](frontend/).

Use synthetic data only. Do not commit real SOC reports, vendor details, font files or secrets.

## Architecture

![SOC Report Review Tool AWS architecture (v2)](docs/architecture/soc-review-architecture-v2.png)

Numbered steps are explained in [the v2 data flow](docs/architecture/soc-review-architecture-v2-data-flow.md). An [SVG version](docs/architecture/soc-review-architecture-v2.svg) is also available. The tech lead deck is [docs/presentations/soc-review-architecture-tech-lead.pptx](docs/presentations/soc-review-architecture-tech-lead.pptx). The full design lives in BackendSo `docs/architecture.md`.
