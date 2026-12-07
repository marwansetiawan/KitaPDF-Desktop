# KitaPDF web draft

The web draft reuses `src/js/tools/`: each PDF tool remains a separate module.
The desktop app and web draft share the same source, so changes affect both.

Run `npm run build:web` to generate `dist/web`. Serve that entire directory
with a static HTTP server and open `/src/`; opening the HTML file directly
does not support JavaScript modules. The `node_modules` directory inside the
output contains only the browser libraries used by the app. Do not upload
the repository's full development `node_modules` directory.

GitHub Pages is currently configured to serve the root of the `gh-pages`
branch. The published application is at `/KitaPDF-Desktop/src/`; updating
the source branch alone does not update that site. Deploy the contents of
`dist/web` to `gh-pages` to publish an update. The generated `.nojekyll`
file lets GitHub Pages serve the `node_modules` assets.

The **Deploy web to GitHub Pages** workflow is an alternative manual
deployment method. It requires changing the Pages source to GitHub Actions
and making the workflow available on the default branch. Blogger and its
custom domain can be configured separately. Test all required tools on the
chosen host before publishing.

PDF processing runs in the browser. OCR downloads engine and language data,
and optional AI features send extracted text to the provider after consent.
Sponsors and opt-in analytics may contact external services. The existing
No Ads purchase is a development simulation, not a live payment system.
