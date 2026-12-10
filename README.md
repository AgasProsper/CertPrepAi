# CertPrep AI

A privacy-first certification practice application built with React, TypeScript, Vite, Tailwind CSS, and React Router. It supports AI-103, AB-100, and GH-300 learning flows with deterministic grading and browser-local progress.

## Requirements

- Node.js 22 LTS and npm
- A GitHub repository for automated Azure Static Web Apps deployment (optional)
- An existing, published Copilot Studio agent for the optional tutor handoff

## Run locally

1. Run `npm install`.
2. Run `npm run dev` and open the local Vite URL.
3. Run `npm test` and `npm run build` to validate changes.

The supplied certification PDFs are authorized by the owner for internal practice use. `scripts/convert_pdfs.py` extracts text questions only when both the options and an explicit answer key are present; image-only/ambiguous items are listed in `src/data/pdf-conversion-report.json` and omitted rather than guessed. The source does not label difficulty, so converted questions receive the neutral `Medium` default. Run `python -m pip install -r requirements-pdf.txt`, review a `--dry-run`, then run the converter to write the three bundled JSON banks. Imported browser-only banks can still be exported and committed separately.

Because the bank content is licensed for internal use, keep the GitHub repository, CI artifacts, Azure Static Web App, and Teams distribution restricted to the authorized organization. Do not publish this content publicly.

Conversion report at `src/data/pdf-conversion-report.json` records skipped question IDs and reasons. The bank files are generated from the source PDFs by the CI workflow; review report/source attribution before internal distribution.

### Question structure

A validated JSON question includes `id`, `certification` (`AI-103`, `AB-100`, `GH-300`), `topic`, `difficulty` (`Easy`, `Medium`, `Hard`), `type` (`single-choice`, `multiple-choice`, `case-study`, `scenario`), `question`, `options` (`[{"id":"A","text":"..."}]`), `correctAnswers` (option IDs), `explanation`, `source`, and `validationStatus: "validated"`. Multiple-choice scoring is exact-set grading. CSV/XLSX imports expect corresponding columns; `options` and `correctAnswers` may be JSON-encoded cells.

## Features

- Responsive dashboard, Practice, Mock Exams, AI Tutor, My Performance, Question Bank, and Settings routes.
- Local answer history, practice sessions, exam history, bookmarks, imported question banks, export/import/reset.
- Validated-only exam pool, unique randomized question ordering, timer with automatic submit, saved answer navigation and review flags.
- Charts and deterministic topic recommendations based on local answers. No employee monitoring or central results store.
- Teams SDK initialization and standalone browser detection. Progress is device/browser/client-local and does not synchronize.
- Optional Copilot handoff. No token, Direct Line secret, or credentials are bundled. For secure agent interaction, configure the existing agent's supported authenticated Teams publishing experience. An unauthenticated direct endpoint is not implemented.

## Azure Static Web Apps

`public/staticwebapp.config.json` configures React history routing, safe headers, and Teams frame ancestors. `.github/workflows/azure-static-web-apps.yml` builds Vite (`app_location: /`, empty API location, `output_location: dist`) and deploys using the `AZURE_STATIC_WEB_APPS_API_TOKEN` GitHub Actions secret.

To deploy, first create/authorize a Free-tier Static Web App in the intended Azure subscription and resource group, then add its deployment token as the repository secret. This repository does not provision Azure resources, select a subscription, or deploy automatically. Free tier is subject to Azure limits and terms; review current pricing before authorizing. No additional services are required.

For Copilot, set `VITE_COPILOT_STUDIO_URL` at build time only if using a public/published link that is safe to expose; never put secrets in Vite environment variables. User-editable agent URL is also available in Settings.

## Microsoft Teams package

After deploying the Static Web App, set `CERTPREP_APP_URL` to its real HTTPS URL and optionally set `CERTPREP_TEAMS_APP_ID` to an organization-provided Teams app GUID, then run `npm run teams:package`. The script uses the app URL as the tab URL/domain, points privacy/terms links at the app's built-in pages, generates icons, and creates `certprep-ai-teams.zip`. It refuses to package without a deployed HTTPS URL. Validate with the Microsoft Teams Developer Portal or Agents Toolkit before organizational upload. The package is not published by this project.

The basic tab does not require an Entra app registration or SSO to use local quiz features. Add `webApplicationInfo` only if a real Entra application and supported authentication flow are configured.

## Limitations and safeguards

- No verified question data was provided as machine-readable, rights-cleared content. Source PDFs are not automatically ingested, and the exam dump PDFs must not be treated as validated/copyright-cleared question banks.
- Static hosting cannot securely proxy authenticated Copilot Studio conversations. The Tutor provides a clear copy-and-open fallback and does not expose secrets.
- No account registration or cross-device progress sync exists; localStorage is per browser origin and may differ between Teams clients.
- Practice scores are not official Microsoft scores and do not guarantee exam outcomes.
- This project has not been deployed to Azure or published to an organization. Tenant, subscription, resource group, and deployment-secret authorization are required for those steps.

## Tests

Vitest service tests cover validation, single/multiple answer grading, randomization and uniqueness, timer arithmetic, local progress persistence/import/export, topic accuracy, and recommendation ranking.

Vite app configuration is in `vite.config.ts`; test-only settings live separately in `vitest.config.ts` to keep production build types isolated from Vitest's nested Vite version.

The PDF converter has focused parser tests: run `python scripts/test_convert_pdfs.py` with the configured Python environment.
