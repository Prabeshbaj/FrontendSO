# SOC Report Comparison Tool: v2 data flow

Companion to `soc-review-architecture-v2.png` / `.svg`. The numbers match the badges on the diagram.

Source: `architecture-v2.md` in BackendSo (draft v2.1, 2026-11-26). This describes the design from documentation; nothing has been run yet.

| # | Step | Who |
|---|---|---|
| 1 | Analyst signs in with Okta (OIDC + PKCE). | System |
| 2 | Browser loads the React app from CloudFront (S3 web bucket origin). | System |
| 3 | UI calls the API Gateway HTTP API with the Okta token; the built-in JWT authorizer validates it and routes to the API Lambda. | System |
| 4 | API Lambda creates the report item in DynamoDB (`status=UPLOADING`) and returns a presigned S3 upload URL. | System |
| 5 | Browser uploads the PDF straight to the S3 reports bucket. | System |
| 6 | The S3 `ObjectCreated` event, via EventBridge, starts the Step Functions workflow. | System |
| 7 | Workflow step 1: Textract reads every page (async job with TABLES + LAYOUT; Step Functions waits and checks, no Lambda). | System |
| 8 | Workflow step 2: `collect_text` Lambda saves page text and tables as `pages.json`. | System |
| 9 | Workflow step 3: `extract` Lambda sends page text to Claude on Bedrock, validates the JSON schema, verifies each citation in code, saves `extraction.json`. | System |
| 10 | Workflow step 4: `compare` Lambda finds the prior report of the same vendor, report type and system, sends both extractions to Claude, which returns the change list with a one-line explanation and a suggested tag per change (D-09). Code only parses the output into the diff schema; there is no code check of the changes. Saves `diff.json`. | System |
| 11 | Status set to `READY_FOR_REVIEW` in DynamoDB (or `NO_PRIOR` / `FAILED`). | System |
| 12 | Analyst confirms, edits or rejects each change. Edits are saved with user and time. | **Analyst** |
| 13 | On "Generate Excel", the API Lambda fills the template with openpyxl from the reviewed diff, saves `comparison.xlsx` to S3, and returns a download link. | System |
| 14 | Analyst records the conclusion and signs off. The tool never approves or rejects a vendor. | **Analyst** |

## Legend

- Dark numbered badge: system step. Steps 12 and 14 are analyst decisions.
- Green arrow: Bedrock (Claude) call.
- Grey arrow: request or data flow.
- Combined badges such as `3·12` or `4·12·14` mean that path carries several steps.

## Notes

- Workflow steps pass S3 keys only, never report text. Any failure sets `status=FAILED`; no partial result is shown as complete.
- Every resource is deployed with CloudFormation from the local AWS CLI.
- Deferred in v1: Aurora, SharePoint intake, S3 Object Lock audit bucket, CI/CD pipeline.
- Open: O-2 region and model, O-3 private API fit, O-4 vendor NDAs, O-16 Excel template.
- AWS icons come from the official AWS Architecture Icons set, via the MIT-licensed `aws-icons` package. Okta is shown as text only.
