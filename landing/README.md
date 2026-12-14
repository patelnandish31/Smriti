# Smriti landing page

Download buttons open a launch countdown and an email-only waitlist. The shared
deadline is October 14, 2026 at 6 PM IST, defined in `src/launch.ts`; update the
matching date text in `src/components/DownloadModal.tsx` if the launch moves.
After the deadline the popup shows a release-pending message, not a download.

Waitlist submissions POST to FormSubmit and are delivered to
`mrprathamesh085@gmail.com`. On the first submission, the inbox owner must confirm
FormSubmit's activation email. Complete that activation on the deployed site
before inviting visitors. FormSubmit handles CAPTCHA and the confirmation page;
the landing page does not store email addresses or send launch announcements.
See https://formsubmit.co/ for service setup details.

Run `npm ci`, then `npm run dev` for development or `npm run build` for production.

## Vite template notes

This template provides a minimal setup to get React working in Vite with HMR and some Oxlint rules.

Currently, two official plugins are available:

- [@vitejs/plugin-react](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react) uses [Oxc](https://oxc.rs)
- [@vitejs/plugin-react-swc](https://github.com/vitejs/vite-plugin-react/blob/main/packages/plugin-react-swc) uses [SWC](https://swc.rs/)

## React Compiler

The React Compiler is not enabled on this template because of its impact on dev & build performances. To add it, see [this documentation](https://react.dev/learn/react-compiler/installation).

## Expanding the Oxlint configuration

If you are developing a production application, we recommend enabling type-aware lint rules by installing `oxlint-tsgolint` and editing `.oxlintrc.json`:

```json
{
  "$schema": "./node_modules/oxlint/configuration_schema.json",
  "plugins": ["react", "typescript", "oxc"],
  "options": {
    "typeAware": true
  },
  "rules": {
    "react/rules-of-hooks": "error",
    "react/only-export-components": ["warn", { "allowConstantExport": true }]
  }
}
```

See the [Oxlint rules documentation](https://oxc.rs/docs/guide/usage/linter/rules) for the full list of rules and categories.
