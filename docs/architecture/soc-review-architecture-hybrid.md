# SOC Report Comparison Tool: hybrid option (Amazon Quick front end + v2 pipeline)

Companion to `soc-review-architecture-hybrid.png` / `.svg`. The numbers match the badges on the diagram.
This was drafted from AWS documentation read between 2026-11-30 and 2026-12-03. Nothing here has been built or tested. It is an option and is not decided; decisions.md is unchanged.

**Idea:** Quick owns the analyst experience: intake, case, review tasks, sign-off and the workflow audit trail.
Our v2 pipeline owns everything that must be pinned, tested and deployed from CloudFormation: Textract, extraction with code-checked citations, the code diff, and the evaluation gate.
DynamoDB stays the system of record.

## Flow

| # | Step | Where | Who |
|---|---|---|---|
| 1 | Analyst signs in. Okta federates to Quick through IAM Identity Center. | Okta → Quick | System |
| 2 | Analyst opens the Quick App and enters vendor, system, report type and period. | Quick App | **Analyst** |
| 3 | The App uploads the PDF to the S3 reports bucket and creates a case. **Upload path unverified.** | Quick App, S3 | System |
| 4 | Automate registers the report: `POST /reports` through the REST or OpenAPI connector, using an OAuth 2.0 client-credentials token from Okta. **Private API reach unverified (O-3).** | Automate → API Gateway | System |
| 5 | API Lambda writes the report to DynamoDB and calls `StartExecution`. | API Lambda | System |
| 6–9 | The v2 Step Functions pipeline runs unchanged: Textract → `collect_text` → extract (Claude on Bedrock, citations checked in code) → compare (diff in code per D-09; Claude explains each change and gives a suggested tag). | Step Functions | System |
| 10 | Status is set to `READY_FOR_REVIEW` in DynamoDB. | DynamoDB | System |
| 11 | Automate polls `GET /reports/{id}`, fetches `diff.json` with its citations, and creates a review task. **Polling behaviour undocumented.** | Automate | System |
| 12 | Analyst confirms, edits or rejects each change. **Cited PDF page view in the App unverified (FR-14).** | Quick App / Task Center | **Analyst** |
| 13 | Automate writes the decisions to `PUT /reports/{id}/review` and asks the API to build `comparison.xlsx`. | Automate → API | System |
| 14 | Analyst records the conclusion and signs off. Sign-off is stored in DynamoDB, and the Quick case closes with its history. The tool never approves or rejects a vendor. | Quick + API | **Analyst** |

Optional: a Quick Flow can start a review from chat through an MCP connector. It is a convenience and is not part of the record.

## Component split

| Component | Hybrid | Change from v2 |
|---|---|---|
| React SPA + CloudFront (FrontendSO) | Quick App | Replaced; keep a small evidence viewer if the App cannot show PDF pages |
| Okta OIDC + PKCE in the SPA | Okta → IAM Identity Center → Quick; Okta client credentials for Quick → API | Changed |
| API Gateway + API Lambda | Same, now called by Automate | Unchanged code; new machine client |
| EventBridge trigger | Not needed; API starts the run | Removed |
| Step Functions, Textract, extract and compare Lambdas, Bedrock | Same | Unchanged |
| DynamoDB `soc-registry`, S3, KMS | Same | Unchanged |
| Review and sign-off records | DynamoDB (record) + Quick case history (workflow audit) | Added Quick audit |
| CloudFormation | API, pipeline, data, IAM, KMS | Quick App and Automate sit outside it |

## decisions.md lines that would change if adopted (not edited)

- **New D-xx:** adopt Amazon Quick (Automate + Apps) for intake, review and sign-off. Required by CLAUDE.md rule 10.
- **D-05a:** analysts sign in to Quick through IAM Identity Center federated from Okta, and Quick calls the API with an Okta client-credentials token.
- **D-07:** the UI is a Quick App instead of a custom React UI, with a possible small evidence viewer.
- **D-11:** becomes "Hybrid: Quick front end and workflow; custom Bedrock pipeline". Moves to Decided once the sponsor confirms.
- **D-15:** the JWT authorizer must accept Okta client-credentials tokens (O-12).
- **D-16:** add an exception for Quick App and Automate projects, which are configured in Quick, and decide how they are versioned and reviewed.
- **D-27:** the FrontendSO repo is reduced or retired.
- **D-28:** sign-off is recorded in DynamoDB and in the Quick case history.
- **O-2:** the region must have Quick agentic features (not us-east-2).
- **O-3:** confirm that Quick can reach the API (public with OAuth, or private).
- **O-15:** answered. The team has Quick Automate and Apps access.
- **Unchanged:** D-02, D-05, D-09, D-10, D-12, D-13, D-14, D-18, D-19, D-23, D-24, D-25, D-26.
