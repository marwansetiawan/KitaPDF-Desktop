# KitaPDF web draft

The web draft reuses `src/js/tools/`: each PDF tool remains a separate module.
The desktop app and web draft share the same source, so changes affect both.

Run `npm run build:web` to generate `dist/web`. Serve that entire directory
with a static HTTP server and open `/src/`; opening the HTML file directly
does not support JavaScript modules. The `node_modules` directory inside the
output contains only the browser libraries used by the app. Do not upload
the repository's full development `node_modules` directory.

For GitHub Pages, configure the repository's Pages source as GitHub Actions,
then run the **Deploy web to GitHub Pages** workflow manually from Actions.
It builds the current selected branch and publishes `dist/web`. Publishing
is intentionally manual, so desktop updates do not automatically change the
website. Link the hosted `/src/` URL from a Blogger page. The generated
`.nojekyll` file lets GitHub Pages serve the `node_modules` assets. Blogger
and its custom domain can be configured separately. Test all required tools
on the chosen host before publishing.

PDF processing runs in the browser. OCR downloads engine and language data,
and optional AI features send extracted text to the provider after consent.
Sponsors and opt-in analytics may contact external services. The existing
No Ads purchase is a development simulation, not a live payment system.
