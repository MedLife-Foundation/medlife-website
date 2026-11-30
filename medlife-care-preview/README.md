# MedLife Care patient experience — isolated synthetic preview

Branch: feature/medlife-care-patient. No production homepage link, DNS change, API, or deployment.
Open medlife-care-preview/index.html with a local static HTTP server (not file:// for modules).
The 17 route drafts mirror the currently represented catalog in the management-platform integration branch; reserved routes are excluded. This is not live provider availability.
The five-step flow is synthetic; no patient authentication, actual upload, real physician response, or secure case tracking exists. File metadata only; no names, contents, object URLs or remote uploads. Receipt is fixed and not an authentication token. State is in memory only. Do not use patient data.
Clinical review required for all draft questions, consent, emergency instructions and route branching before launch. Marital status is optional and does not determine access or pregnancy possibility.
Run node --test medlife-care-preview/tests/intake.test.mjs and node --check medlife-care-preview/preview.mjs in local checkout. Browser e2e tests, accessibility, mobile and CSP verification required.
Production integration: replace synthetic route list with a safe public availability endpoint, add verified patient sessions, transactional routing, scoped private attachments and patient-owned tracking. Do not add an external link to this preview before explicit staging review. No production submission should be enabled before privacy/security and clinical acceptance.
