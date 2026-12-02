# wesleymaraire.com — static site

Plain HTML/CSS with a few lines of vanilla JS. No build step, no dependencies.

## Deploy to Netlify
- **Quickest:** drag this folder onto app.netlify.com/drop
- **From Git:** push this folder to a repo, then in Netlify choose "Import from Git". Leave the build command empty. The publish directory is `.` (already set in `netlify.toml`).
- Point the `wesleymaraire.com` domain at the site under Domain settings.

## Forms (Netlify Forms)
- `contact`: the Contact page form (topic, name, email, organisation, message)
- `updates`: newsletter signup on the homepage and News page
Both redirect to `/thank-you` and have a honeypot spam field. After the first deploy, turn on form detection and email notifications under Site configuration → Forms.

## Pages
`/` · `/about` · `/research` · `/pluricarb` · `/publications` · `/news` · `/news/clima-fellowship` · `/contact` · `/thank-you` · `404`

## Still to fill in before launch
- Placeholders in [square brackets] (positions, education, talks, teaching, PluriCarb dates and outputs, extra news items, Natural Resources description)
- Social links pointing to `#linkedin`, `#orcid`, `#scholar`, and the `#cv` download
- EU emblem and Horizon Europe funding statement with the grant number (required for MSCA-funded projects)
