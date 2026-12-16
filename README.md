# BP Monitor | متابعة ضغط الدم

Bilingual home blood pressure monitoring — development/staging only. Do not enter real patient information.

## Source
`index.html` is the verified standalone illustrated demo, including application source, styles, bilingual articles and measurement guide. It uses in-memory fictional data by default. `build.mjs` extracts the application and CSS, bundles the pinned Supabase client, and creates a Cloudflare Pages-compatible `dist/` directory. The original modular source archive is retained separately by the owner. No patient data or private credentials belong in this repository.

## Local build
```sh
npm install
npm run build
```

## Cloudflare Pages (free-tier staging)
Connect this repository, select main, use build command `npm run build`, output directory `dist`. Add the following build environment variables only for an approved test project:
- SUPABASE_URL (project API HTTPS URL)
- SUPABASE_ANON_KEY (publishable or legacy anon key; never service role or secret)
- AUTH_EMAIL=true only when email login is configured
- AUTH_MAGIC=true only when passwordless login is configured
- AUTH_PROVIDERS=google,apple,azure,facebook (only configured providers)
- PRIVACY_CONTROLLER, PRIVACY_CONTACT, PRIVACY_RETENTION (verified details)

The build deliberately keeps clinical mode disabled. Set authentication Site URL and permitted redirect URLs in Supabase to the actual staging URL, and verify email delivery and MFA. For staging, restrict access to authorized testers using hosting access controls; never use actual patient data. Supabase backend migrations must be applied to the selected test database before connecting the app.

## Before clinical use
Verify authentication and MFA, registration, unique IDs, reading persistence and synchronization, negative authorization tests, first-reading DASH prompt, severe BP warnings, privacy, export accuracy, backup and restore, and Saudi PDPL and healthcare hosting/transfer arrangements. Web push reminders are not yet implemented. Free hosting availability and backup retention are not guaranteed. No clinical deployment is approved.

Do not commit credentials, data dumps, environment files, or medical information. The repository is currently public; private visibility is recommended.
