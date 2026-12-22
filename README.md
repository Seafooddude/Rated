# Rated

A rates receipt for every New Zealand council. Plain HTML, CSS and JavaScript, no dependencies. Companion to Taxed.

## Set up on GitHub (once)

1. Create a **public** repository whose main branch is called `main` and push everything in this folder, including the hidden `.github` folder. (Pages on a private repository needs a paid plan.)
2. **Settings → Pages → Source:** choose **GitHub Actions**.
3. **Settings → Secrets and variables → Actions → Variables:** add `RATED_CONTACT_EMAIL` to show a contact address on the About and Privacy pages. It isn't stored in the code.
4. **Actions tab → Update and publish → Run workflow.** The site address appears when it finishes. The very first push may show a failed run if Pages wasn't switched on yet; that's harmless.
5. For your own domain, set it under **Settings → Pages**, then run the workflow again so links and the sitemap use it.

## What happens by itself

- Every Monday it checks the Stats NZ download page. When a new year appears it downloads it, checks it, rebuilds every page and publishes.
- It refuses new figures if a council's activities don't add up, the councils don't match the national total, total rates move by an unlikely amount, or a council has been created or merged. The live site stays as it was and the run shows as failed.
- In the first week of July it opens an issue listing the two things to check by hand: rebate amounts, and councils moving water off the rates bill.
- About once a month it saves the date of its last check. That shows on the methodology page, and also counts as activity: GitHub switches off scheduled jobs in public repositories after 60 days without any.

## If the download fails

Download the "Local authority financial statistics" zip from Stats NZ's "CSV files for download" page, put it in `data/` and commit it. The site updates and removes the file.

## Build on your own computer

    RATED_SITE=https://your-domain.co.nz node build.js

Then upload the contents of `dist/`.
