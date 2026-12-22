# Rated

A rates receipt for every New Zealand council. Plain HTML, CSS and JavaScript, no dependencies. Companion to Taxed.

## Set up (once)

1. Push everything in this folder, including the hidden `.github` folder, to a GitHub repository whose main branch is `main`. It can be private.
2. In Cloudflare, create a **Pages** project connected to that repository, with:
   - Framework preset: **None**
   - Build command: `node build.js`
   - Build output directory: `dist`
3. Add environment variables for Production: `RATED_SITE` (the full address, such as `https://rated.pages.dev` or your own domain) and `RATED_CONTACT_EMAIL`. After changing one, redeploy.
4. In GitHub, **Actions → Check for new figures → Run workflow** to test that the download works.

Leave Cloudflare Web Analytics off, or update the privacy page, which says there are no analytics.

## What happens by itself

- Every Monday it checks the Stats NZ download page. When a new year appears it downloads it, checks it and commits it. Cloudflare then rebuilds every page and publishes.
- It refuses new figures if a council's activities don't add up, the councils don't match the national total, total rates move by an unlikely amount, or a council has been created or merged. The live site stays as it was and the run shows as failed.
- In the first week of July it opens an issue listing the two things to check by hand: rebate amounts, and councils moving water off the rates bill.
- About once a month it saves the date of its last check. That shows on the methodology page, and also counts as activity: GitHub switches off scheduled jobs in public repositories after 60 days without any.

## If the download fails

Download the "Local authority financial statistics" zip from Stats NZ's "CSV files for download" page, put it in `data/` and commit it. The site updates and removes the file.

## Build on your own computer

    RATED_SITE=https://your-domain.co.nz node build.js

Then upload the contents of `dist/`.
