# Going live on aptechlearningodisha.com

This guide moves the new website to the institute's own accounts and puts it on
`aptechlearningodisha.com`. The current website stays online at
`legacy.aptechlearningodisha.com`.

Do the three parts **in this order**: Neon (database and files) → Vercel (the website) →
Hostinger (the domain). Each part only needs the previous one to be finished. Plan about two
hours, plus up to a day for the domain change to reach everyone.

Nothing here touches the institute's email. Email runs on Google Workspace, and its DNS
records (MX and TXT) must stay exactly as they are.

---

## What you need before starting

- A **GitHub** account with access to the website repository.
- A **Neon** account (neon.tech) for the database and uploaded files.
- A **Vercel** account (vercel.com). Use the **Pro** plan: the free Hobby plan is for
  non-commercial use only.
- The **Hostinger** login (hpanel.hostinger.com) for `aptechlearningodisha.com`.
- A **Google Workspace** mailbox for sending the site's emails, for example
  `noreply@aptechlearningodisha.com`.
- Optional: a **Google Cloud** project, if visitors should be able to sign in with Google.

Keep every password, key and connection string in a password manager. Never paste them into
the code, a document or a chat.

---

## Part 1 — Neon (database and uploaded files)

### 1.1 Create the project

1. In Neon, click **New project**.
2. Name: `aptech-website`. Postgres version: **17**. Region: **AWS Asia Pacific (Singapore)**.
3. Open the project's **Dashboard → Connect** and note two connection strings:
   - **Pooled** (the host contains `-pooler`): this becomes `DATABASE_URL`.
   - **Direct** (switch "Connection pooling" off): this becomes `DATABASE_URL_UNPOOLED`.

### 1.2 Create the file storage

1. In the project, open **Object Storage** and create a bucket named `aptech-media`.
   Keep it **private**.
2. Create an access key for it. Note:
   - the endpoint URL,
   - the region,
   - the access key ID,
   - the secret key.

### 1.3 Data: copy the existing site, or start clean

Choose **one** of these.

**A. Copy the existing test site** (its courses, pages, leads, accounts and uploaded files).
The developer provides a temporary connection string for the old database and read access to
the old file bucket.

1. Database: on Neon's **Projects** page, open the **Import Data Assistant**. Paste the old
   database's connection string, click **Run checks**, then **Start import**, and pick the
   `aptech-website` project as the destination. The data arrives on a new branch. Make that
   branch the **default** branch (Branches → ⋯ → Set as default), then take the two
   connection strings in 1.1 from it.
2. Files: copy every file from the old bucket to `aptech-media`. Any S3 tool works. With the
   AWS command-line tool, on a computer:

   ```
   aws s3 sync s3://<old-bucket> ./site-files --endpoint-url <old-endpoint>
   aws s3 sync ./site-files s3://aptech-media --endpoint-url <new-endpoint>
   ```

   Run the first line with the old access key, and the second with the new one.
3. Ask the developer to change the old database's password afterwards.

**B. Start clean.** Do nothing now. The first deployment in Part 2 creates the empty tables.
Step 2.5 adds the starting content.

---

## Part 2 — Vercel (the website)

### 2.1 Create the project

1. In Vercel, click **Add New → Project** and import the GitHub repository.
2. Framework: **Next.js** (detected). Leave the build command alone: the repository sets it,
   and the database update runs on every deployment.
3. Before the first deploy, open **Environment Variables** and add the values below for
   **Production**. Then deploy.

### 2.2 Environment variables

| Name | Value |
|---|---|
| `DATABASE_URL` | Neon **pooled** connection string (1.1) |
| `DATABASE_URL_UNPOOLED` | Neon **direct** connection string (1.1) |
| `PAYLOAD_SECRET` | A long random value. Create one with `openssl rand -hex 32`, or any 64-character random string. Never change it afterwards. |
| `NEXT_PUBLIC_SERVER_URL` | `https://aptechlearningodisha.com` |
| `S3_ENDPOINT` | Neon storage endpoint (1.2) |
| `S3_REGION` | Neon storage region (1.2) |
| `S3_BUCKET` | `aptech-media` |
| `S3_ACCESS_KEY_ID` | Neon storage access key ID (1.2) |
| `S3_SECRET_ACCESS_KEY` | Neon storage secret key (1.2) |
| `S3_FORCE_PATH_STYLE` | `true` |
| `SMTP_HOST` | `smtp.gmail.com` |
| `SMTP_PORT` | `465` |
| `SMTP_SECURE` | `true` |
| `SMTP_USER` | The sending mailbox, e.g. `noreply@aptechlearningodisha.com` |
| `SMTP_PASS` | That mailbox's **app password** (Google account → Security → 2-Step Verification → App passwords) |
| `EMAIL_FROM_ADDRESS` | The same mailbox |
| `EMAIL_FROM_NAME` | The institute's name |
| `JOBS_AUTORUN` | `false` |
| `CRON_SECRET` | Another long random value, used by the scheduler in 2.4 |
| `OAUTH_MOCK` | `false` |
| `GOOGLE_CLIENT_ID`, `GOOGLE_CLIENT_SECRET` | Only for "Continue with Google" (2.6). Leave them out to hide the button. |

### 2.3 Check the deployment

1. Open the deployment's address (`<project>.vercel.app`). The home page should load.
2. Open `<address>/admin`.
   - **Copied data (1.3 A):** sign in with an existing admin account.
   - **Clean start (1.3 B):** the first visit asks you to create the first admin account. Do it
     straight away.

### 2.4 Turn on the scheduler (reminders and clean-up)

Class reminders, instalment reminders, expired seat holds and closing old help requests run
as background jobs. On Vercel they need an outside trigger every 5 minutes.

1. Sign up at **cron-job.org** (free) and create a cron job.
2. URL: `https://aptechlearningodisha.com/api/payload-jobs/run?allQueues=true&limit=50`.
   Use the `vercel.app` address until Part 3 is done.
3. Schedule: every 5 minutes. Method: GET.
4. **Advanced → Headers:** add `Authorization` with the value `Bearer <CRON_SECRET>`.
5. Save, then run it once by hand. The run history should show status **200**.

Emails about a person's own action (sign-up, seat requests, receipts) go out immediately and
don't depend on this step.

### 2.5 First settings in the admin

Sign in to `/admin` as the admin. The admin manual (`ADMIN-MANUAL.md`) explains each screen.

1. **System → Site settings:**
   - institute name and logo;
   - contact email, staff alert email, phone and WhatsApp number;
   - address and support hours;
   - header and footer links;
   - **Old addresses** (see 3.6).
2. **Content → Page content:** home page and About page text.
3. **Catalog:** courses, batches and mentors.
4. **Content → Pages:** publish the privacy policy and terms with the institute's approved
   wording.
5. **Clean start only:** to begin with the sample content, run this once from a computer
   with the repository and Node.js 22 or later:

   ```
   pnpm install
   DATABASE_URL="<Neon direct connection string>" pnpm seed
   ```

   It adds sample courses and pages, never logins, and never changes anything that already
   exists. Replace the samples with real content before launch.

### 2.6 Optional: Continue with Google

1. In Google Cloud Console, open **APIs & Services → Credentials** and create an OAuth client
   of type **Web application**.
2. Authorised redirect URIs:
   - `https://aptechlearningodisha.com/auth/google/callback`
   - `https://<project>.vercel.app/auth/google/callback` (for testing before Part 3)
3. Put its client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel,
   then redeploy.
4. On the **OAuth consent screen**, add the logo and privacy policy link, then **Publish
   app**. Until it's published, only listed test users can sign in.

---

## Part 3 — Hostinger (the domain)

The current PHP website moves to `legacy.aptechlearningodisha.com`. The new site takes the
main domain and `www`.

### 3.1 Lower the waiting time first (a day before, if possible)

In hPanel, open **Domains → aptechlearningodisha.com → DNS / Nameservers → DNS records**.
Set the TTL of the `@` and `www` records to **300**, so the switch reaches visitors quickly.

### 3.2 Move the current site to `legacy.`

1. hPanel → **Websites → aptechlearningodisha.com → Domains → Subdomains**. Create the
   subdomain `legacy`. Note the folder Hostinger creates for it, usually
   `public_html/legacy`.
2. Open **File Manager**. Select everything in `public_html` **except** the new `legacy`
   folder, then copy it into `public_html/legacy`.
3. In `public_html/legacy`, create (or open) the file `.htaccess` and add this line at the
   top:

   ```
   Header set X-Robots-Tag "noindex, nofollow"
   ```

   This keeps the old site out of Google, so it doesn't compete with the new one.
4. Open `https://legacy.aptechlearningodisha.com` and check that the old site works. If some
   links still open `aptechlearningodisha.com`, that's expected: they will reach the new
   site, which forwards old addresses (3.6).

### 3.3 Add the domain in Vercel

1. Vercel → Project → **Settings → Domains**.
2. Add `aptechlearningodisha.com`.
3. Add `www.aptechlearningodisha.com`, set to redirect to `aptechlearningodisha.com`.
4. Vercel lists the DNS records each domain needs: usually an **A** record for `@` and a
   **CNAME** for `www`. Keep that page open.

### 3.4 Point the domain at Vercel

In Hostinger's **DNS records**:

1. **Change only these:**
   - The **A** record(s) for `@`: replace their value with Vercel's.
   - Any **AAAA** record for `@`: delete it.
   - The record for `www`: replace it with Vercel's CNAME.
2. **Do not touch:**
   - **MX** records (Google Workspace email).
   - **TXT** records: SPF (`v=spf1 …`), DKIM (`google._domainkey`) and the Google site
     verification.
   - The `legacy` record.
   - Anything else not listed above.
3. Save. Back in Vercel, each domain shows **Valid Configuration** within minutes to a few
   hours. Vercel issues the HTTPS certificate on its own.

Before going on, send an email to and from an institute mailbox to confirm email still works.

### 3.5 Final checks

1. `https://aptechlearningodisha.com` shows the new site. `http://` and `www.` both end up
   there.
2. Reserve a seat with a test name and phone number. The request appears under
   **Leads → Inquiries**, and the staff alert email arrives.
3. Sign up with a test address. The confirmation email arrives.
4. If `NEXT_PUBLIC_SERVER_URL` was the `vercel.app` address, change it to
   `https://aptechlearningodisha.com` and redeploy.
5. Update the cron job URL (2.4) to the real domain.

### 3.6 Search engines (SEO)

The old site's pages already appear in Google, so they should forward to the new pages
instead of showing "not found".

1. **Old addresses:** Site settings already lists the old site's 14 page addresses and where
   each one now leads (for example `/ai-and-machine-learning-program.php` → the AI & ML
   course, `/contact-us.php` → the contact page). Check this list after any course is
   renamed or removed. A course that isn't published sends visitors to the list of
   programmes.
2. **Google Search Console** (search.google.com/search-console):
   1. Add the property `aptechlearningodisha.com` as a **Domain** property.
   2. Verify it with the TXT record Google gives. Adding a TXT record is safe: it doesn't
      touch email. Leave the existing TXT records alone.
   3. Open **Sitemaps** and submit `https://aptechlearningodisha.com/sitemap.xml`.
   4. For the next 2–3 weeks, check **Pages** for errors. A "not found" for an old address
      means it's missing from Old addresses.
3. **Google Business Profile:** if the institute has one, change its website link to the new
   site.
4. Put the institute's real name and city in **Site settings → Institute name / Tagline**,
   and in the course and page texts. Searches like "IT training institute in Bhubaneswar"
   depend on those words appearing on the site.

---

## If something goes wrong

- **The site shows an error after a deployment:** in Vercel, open **Deployments**, choose the
  previous working deployment and **Promote to Production**. The database isn't rolled back,
  but every update only adds to it.
- **Email stopped working after the DNS change:** compare the MX and TXT records with the
  ones from before. They must not change.
- **Put the old site back on the main domain:** in Hostinger, set the `@` and `www` records
  back to the old values. The old files are untouched in `public_html`.
