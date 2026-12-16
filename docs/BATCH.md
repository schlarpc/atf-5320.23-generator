# Spreadsheet batch preparation

The optional **Spreadsheet batch** section downloads a blank XLSX template, validates a completed copy, and generates one combined unsigned PDF per Requests row in a single ZIP, or separate ATF and CLEO copies after optional signing. All processing runs in the browser. There is no ATF integration, login, upload, or submission.

## Use

1. Run `npm ci --package-lock-only=false`, `npm run build`, then `npm run preview -- --host 127.0.0.1`. Open the displayed local address. The repository's `.npmrc` defaults to lockfile-only installs, so the explicit flag matters.
2. Download the blank XLSX template. Keep the header names and column order intact.
3. Enter reusable applicants (destination trusts or legal entities), people, and items. Give each record a stable ID. Do not enter the source/transferor trust in Q2. Requests links `applicant_id`, `person_id`, and `item_id`; each row creates one PDF. Add separate requests for additional responsible persons.
4. Enter Q1, CLEO details and an explicit certification date on each request. Answer personal questions explicitly; no YES/NO answers are preset. Use the actual questionnaire wording in the single-form UI when answering. See [field mapping](FIELD-MAP.md).
5. Import the workbook. Fix every reported error before generating. Errors identify worksheet, row and field without echoing private values.
6. Download and extract the ZIP. Review every page, answer, address, signature requirement and photograph before manually using the PDFs. Photographs are not supplied. For signing, enable the optional batch signature step, draw once, choose the certification date, preview both copies, and explicitly confirm before generating. Signed output contains separate ATF and CLEO PDFs for each request.
7. Clear batch or reload to discard imported state. Save private files outside the source checkout, or under the ignored `private/` directory.

## Workbook contract, version 1

| Worksheet    | Purpose                                                                  |
| ------------ | ------------------------------------------------------------------------ |
| Instructions | Input format and handling notes; ignored by parser                       |
| Applicants   | `id`, Q2 applicant/transferee name and address                           |
| People       | `id`, Q3 identity/contact details, Q6–9 personal answers                 |
| Items        | `id`, Q4 firearm type, maker/address, model, caliber and serial          |
| Requests     | `id`, three references, Q1 application type, Q5 CLEO, certification date |

All entries are plain text, including dates (`YYYY-MM-DD`) and identifiers. Text formatting protects leading zeros; imported numeric cells are rejected rather than guessing what Excel removed. Newlines are supported inside address cells. Dropdown values must match exactly; citizenship supports `USA`, `OTHER`, or `USA;OTHER`. Race retains upstream's single-choice support. Signature strokes and the single-form “same as Q2” shortcut are excluded; People always contains an explicit home address.

Optional fields: other names, SSN, alien number, and inapplicable conditional fields. Birth state is required for USA birth. OTHER selections require matching details. UPIN YES requires an eight-character value; NO requires blank. Q6m2 must be N/A when Q6m1 is NO, otherwise YES/NO. Addresses and other multiline fields respect the original UI line limits. Validation checks structure and data consistency; it does not determine eligibility or legal sufficiency.

IDs are case-sensitive, unique within each sheet, and restricted to 1–40 ASCII letters/digits/underscores/hyphens. Request IDs must also be unique ignoring case to avoid collisions on ZIP extraction. Unknown links, duplicate requests for the same applicant/person/item/form, missing sheets/headers, formulas, numeric cells, hyperlinks and unsupported cell objects block generation. Limit: 250 data rows per sheet; 10 MB compressed XLSX, 50 MB expanded ZIP and 1,000 entries. Macros and external workbook links are rejected. Use trusted workbooks; spreadsheet parsing and PDF generation can still consume significant memory on slower devices.

Output names are `5320.23-<request-id>.pdf`. Use non-sensitive IDs if filenames matter. The ZIP manifest records schema version, generation time, a review reminder, and each request ID, source row, output filename (or signed copy filenames), unsigned/signature-applied review status, and certification date. No names, SSNs or serials are copied into the manifest. Generation aborts without downloading a partial archive when rendering fails.

## Architecture and privacy

Upstream baseline: `9e4c97eeb91fb1d4a10199fc8c7bbef2b94df83b`.

- `src/form.ts` retains single-form controls, signature capture, readonly prefill handling, and URL hash autosave. `src/index.ts` calls its existing `window.serializeForm()` wrapper before downloading a PDF.
- `src/pdf.ts` extracts the original mapper/renderer into `renderPDF(data, template?)`. Both paths share mappings, alignment adjustments, signature support, ATF/CLEO copies and removal of original instruction pages 3–4. The CLEO template deliberately has no SSN or serial widgets. Missing expected widgets or rejected text abort generation. PDF documents and saved buffers are released in finally blocks.
- `src/batch-schema.ts` defines worksheet fields and exact UI choice values.
- `src/batch.ts` creates the blank template with ExcelJS, validates linked records and builds the ZIP using fflate. There is no persistence or network code in this module.
- `src/batch-signing.ts` validates same-person signing and prepares signed batch data; `src/pdf-preview.ts` previews the signature and date.
- `src/batch-ui.ts` owns transient batch state. It never calls the single-form serializer, changes the hash, writes browser storage, or merges imported values into the single-form controls. It fetches the bundled PDF once per batch, then renders sequentially from fresh documents.

Content Security Policy remains unchanged. The batch path uses only local file input, bundled JavaScript/WASM/PDF assets, and browser downloads. It does not transmit workbook content. The existing single-form URL autosave still contains that form's sensitive data and must be handled accordingly. Runtime PDF value logging was removed from the shared renderer.

ExcelJS adds about 1 MB of minified JavaScript to the bundle (approximately 320 KB gzip for the complete JS entry). The UUID dependency override selects a compatible CommonJS release with security fixes; template, parser and browser tests exercise this combination. The lockfile also records tooling dependency updates made during implementation; this is not a current dependency security assessment. No server or remote spreadsheet CDN is used.

## Verification and contribution notes

Run `npm test`, `npm run type-check`, `npm run build`, and `npm run test:browser` (install Playwright Chromium, or set `PLAYWRIGHT_CHANNEL=chrome` for an installed Chrome).

Tests use fictional data only. Coverage includes actual PDF reopen/field checks on ATF/CLEO copies, leading-zero serials, record isolation, validation failures, conditional answers, duplicate IDs/requests, malformed inputs and archive abort. The production browser test downloads the template and ZIP, checks unchanged batch URL state and same-origin requests, clears data, and exercises single-form generation. Google Sheets XLSX exports with formatting-only rows beyond the input range are supported and covered by regression tests. A 21-request Google Sheets export was validated and rendered locally. Nix build and manual Excel/LibreOffice roundtrips have not been tested. The bundled PDF version is inherited from upstream; no automatic current-version or regulatory verification is claimed.

Private inventory must never be included in a contribution. Spreadsheet exports, ZIPs, generated PDFs, test artifacts, local environment files, logs, and `private/` and `outputs/` directories are ignored. Only the exact bundled blank template is exempt from the PDF rule. Do not place private assets in `static/`, which Vite copies into builds regardless of Git ignore rules. Already tracked files are unaffected by ignore rules. The local `docs/PR-DRAFT.md` review draft is excluded from version control. Keep generic fixtures and code separate from private inputs when reviewing a future PR. No upstream branch, fork, PR, or push is part of this implementation.

## Optional batch signature

Signing requires every request to identify the same responsible person. Draw once, review or change the local certification date, and preview the signature and date on both ATF and CLEO certification areas. Explicit confirmation unlocks generation. Changing the drawing, date or workbook invalidates confirmation. The selected date replaces request dates only in generated signed PDFs; the workbook is unchanged.

A signed ZIP contains `ATF/` and `CLEO/` folders with one two-page PDF per request in each. The signature is baked into page content as a visual signature, not a cryptographic certificate. Review all PDFs before manual use. Unsigned batch generation and the existing single-form workflow remain available.

Signature strokes are held only in browser memory, excluded from URL autosave, browser storage, workbook and ZIP manifest. Clear batch, importing another workbook, or reloading discards them. The generated PDFs themselves contain the applied signature. No signature or inventory is transmitted.
