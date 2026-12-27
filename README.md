# Rates Mate

A rates receipt for every New Zealand council. Plain HTML, CSS and JavaScript, no dependencies. Companion to Taxed.

## Set up (once)

1. Push everything in this folder, including the hidden `.github` folder, to a GitHub repository whose main branch is `main`. It can be private.
2. In Cloudflare, go to **Workers & Pages**, create an application from that repository and name it `rated`, the project's original name (it must match `name` in `wrangler.jsonc`), with:
   - Build command: `node build.js`
   - Deploy command: `npx wrangler deploy`
3. Add a build variable, `RATED_CONTACT_EMAIL`, to show a contact address on the About and Privacy pages, then redeploy. It isn't stored in the code.
   The site's address is `HOME` near the top of `build.js`. Change it there if you connect your own domain.
4. In GitHub, **Actions → Check for new figures → Run workflow** to test that the download works.

Leave Cloudflare Web Analytics off, or update the privacy page, which says there are no analytics.

## What happens by itself

- Every Monday it checks the Stats NZ download page. When a new year appears it downloads it, checks it and commits it. Cloudflare then rebuilds every page and publishes.
- It refuses new figures if a council's activities don't add up, the councils don't match the national total, total rates move by an unlikely amount, or a council has been created or merged. The live site stays as it was and the run shows as failed.
- In the first week of July it opens an issue listing the two things to check by hand: rebate amounts, and councils moving water off the rates bill.
- About once a month it saves the date of its last check. That shows on the methodology page, and also counts as activity: GitHub switches off scheduled jobs in public repositories after 60 days without any.

## Design

`src/assets/style.css` is Taxed's stylesheet with two ids renamed. When Taxed's design changes, copy its file over and rename `#income` to `#rates` and `#total-tax` to `#total-rates`. Anything Rates Mate adds is in `extra.css`, including the blue that replaces Taxed's red.

## After a new year of figures

`NOTES` in `src/assets/rates.js` explains odd figures for Hamilton and Hastings. Each note hides itself once the year changes, so check whether it still applies and update it.

## If the download fails

Download the "Local authority financial statistics" zip from Stats NZ's "CSV files for download" page, put it in `data/` and commit it. The site updates and removes the file.

## Build on your own computer

    node build.js

Then upload the contents of `dist/`.
