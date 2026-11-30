# Patient preview — local Chromium verification

Result: 78 of 78 checks passed after fixing narrow-screen attachment overflow.
Browser: Chromium 144.0.7559.96. Viewports: 1440, 390 and 320 CSS pixels, 900px tall.
Source files were copied locally and their Git blob SHA values verified against this branch:
- index.html: 514319e261fe5f77bca5a9ced885fbe11343569e
- preview.mjs: 32bf1a3cad85fc2e5deb85e5b74e0c96e1678ddf
- intake-model.mjs: 844a093468d0353e3a02e4edaea6d8394444a7b4
- preview.css after fix: e318020337e7e29b9610b380ac23f7db87867763

First run: 77/78. Attachment layout overflowed at 320px. The CSS fix constrained the file input and allowed attachment rows/text to wrap. The repeated run passed 78/78; the committed CSS blob matches the tested blob.

## Scenario coverage (26 checks per viewport)
- Safety step and urgent/uncertain answer blocking.
- 17 route choices and required route validation.
- Required complaint and pregnancy branch; possible pregnancy, postpartum, fertility regardless of marital status.
- Preserve common answers and clear obsolete conditional answers.
- Add/remove synthetic attachment metadata, five-item limit, reject SVG, accept a synthetic PDF without retaining its original filename.
- Consent required, receipt creation, clearing receipt when reinitializing.
- Horizontal fit checks at safety, route choice, questionnaire, attachments, review, and tracking.
- No runtime JavaScript errors or observed outgoing network requests/writes during these synthetic interactions.

## Scope and limitations
The Chromium process ran locally, but navigation to a loopback server was blocked by the environment's browser policy. For the UI-only test, Playwright set an in-memory document from the verified HTML/CSS and evaluated the same two JS files with module imports/exports adapted. The CSP meta tag and external resource loads were excluded from this fixture, and the real logo was replaced with a placeholder. This therefore does not verify native module loading, actual CSP enforcement, production assets, browser storage policy, or deployed HTTP behavior. Reinitialization was simulated by remounting the document. No real patient data or files were used. No production deploy was performed. This result is not a release acceptance for MedLife Care. The database, auth, actual file uploads, backend API and clinical review still require their own tests.
