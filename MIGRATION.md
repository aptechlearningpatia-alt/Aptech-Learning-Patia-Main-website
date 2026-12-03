# Going live on aptechlearningodisha.com

The new website already runs on the institute's own accounts. This guide lists what is left
to finish it and to put it on `aptechlearningodisha.com`. The current website stays online
at `legacy.aptechlearningodisha.com`.

**Already done, so no longer described here:**

- The database and the uploaded files are on Neon (file storage `aptech-media`), with the
  test site's content copied in.
- The website is on Vercel. Every push to the `main` branch of the GitHub repository deploys
  it, and the database update runs on every deployment.
- The website's settings on Vercel (its environment variables) are in place, except the ones
  named in the steps below.

**Left to do, in this order:** Part 1 (finish the set-up on Vercel) → Part 2 (the domain, on
Hostinger). Plan about an hour, plus up to a day for the domain change to reach everyone.

Nothing here touches the institute's email. Email runs on Google Workspace, and its DNS
records (MX and TXT) must stay exactly as they are.

---

## What you need

- The **Vercel** login (vercel.com). Before launch, move the team to the **Pro** plan: the
  free Hobby plan is for non-commercial use only.
- The **Hostinger** login (hpanel.hostinger.com) for `aptechlearningodisha.com`.
- The Google login of the mailbox that sends the site's emails.
- Optional: a **Google Cloud** project, if visitors should be able to sign in with Google.

Keep every password, key and connection string in a password manager. Never paste them into
the code, a document or a chat.

---

## Part 1 — Finish the set-up on Vercel

The settings are under Vercel → Project → **Settings → Environment Variables**. After
changing one, open **Deployments**, choose the latest deployment and **Redeploy**, so the
site picks it up.

### 1.1 Give the site its email password

The site sends its emails (sign-up confirmations, receipts, staff alerts) through the
institute's Google mailbox. Everything is set except the password, so no email goes out
until this is done.

1. Sign in to the Google account of the sending mailbox (the address in `SMTP_USER`).
2. Open **Google account → Security** and turn on **2-Step Verification**, if it is off.
3. Open **2-Step Verification → App passwords** and create an app password. Google shows it
   only once.
4. In Vercel, set `SMTP_PASS` to that app password for **Production** (mark it
   **Sensitive**), then redeploy.
5. Check: sign up on the site with a test address. The confirmation email arrives.

### 1.2 Turn on the scheduler (reminders and clean-up)

Class reminders, instalment reminders, expired seat holds and closing old help requests run
as background jobs. On Vercel they need an outside trigger every 5 minutes.

1. Sign up at **cron-job.org** (free) and create a cron job.
2. URL: `https://aptechlearningodisha.com/api/payload-jobs/run?allQueues=true&limit=50`.
   Use the `vercel.app` address until Part 2 is done.
3. Schedule: every 5 minutes. Method: GET.
4. **Advanced → Headers:** add `Authorization` with the value `Bearer <CRON_SECRET>`.
   `CRON_SECRET` is already set in Vercel. If its value can't be shown there any more, set a
   new long random value (32 characters or more), redeploy, and use that one.
5. Save, then run it once by hand. The run history should show status **200**.

Emails about a person's own action (sign-up, seat requests, receipts) go out immediately and
don't depend on this step.

### 1.3 Check the settings and the content in the admin

The content came across from the test site. Sign in to `/admin` with an existing admin
account and replace what was only there for testing. The admin manual (`ADMIN-MANUAL.md`)
explains each screen.

1. **System → Site settings:**
   - institute name and logo;
   - contact email, staff alert email, phone and WhatsApp number;
   - address and support hours;
   - header and footer links;
   - **Old addresses** (see 2.6).
2. **Content → Page content:** home page and About page text.
3. **Catalog:** courses, batches and mentors. Delete test courses and test images.
4. **Content → Pages:** publish the privacy policy and terms with the institute's approved
   wording.
5. **Leads** and **Users:** delete the entries and accounts that were created while testing.

### 1.4 Optional: Continue with Google

1. In Google Cloud Console, open **APIs & Services → Credentials** and create an OAuth client
   of type **Web application**.
2. Authorised redirect URIs:
   - `https://aptechlearningodisha.com/auth/google/callback`
   - `https://<project>.vercel.app/auth/google/callback` (for testing before Part 2)
3. Put its client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel,
   then redeploy. Without them the button stays hidden.
4. On the **OAuth consent screen**, add the logo and privacy policy link, then **Publish
   app**. Until it's published, only listed test users can sign in.

---

## Part 2 — Hostinger (the domain)

The current PHP website moves to `legacy.aptechlearningodisha.com`. The new site takes the
main domain and `www`.

### 2.1 Lower the waiting time first (a day before, if possible)

In hPanel, open **Domains → aptechlearningodisha.com → DNS / Nameservers → DNS records**.
Set the TTL of the `@` and `www` records to **300**, so the switch reaches visitors quickly.

### 2.2 Move the current site to `legacy.`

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
   site, which forwards old addresses (2.6).

### 2.3 Add the domain in Vercel

1. Vercel → Project → **Settings → Domains**.
2. Add `aptechlearningodisha.com`.
3. Add `www.aptechlearningodisha.com`, set to redirect to `aptechlearningodisha.com`.
4. Vercel lists the DNS records each domain needs: usually an **A** record for `@` and a
   **CNAME** for `www`. Keep that page open.

### 2.4 Point the domain at Vercel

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

### 2.5 Final checks

1. `https://aptechlearningodisha.com` shows the new site. `http://` and `www.` both end up
   there.
2. Reserve a seat with a test name and phone number. The request appears under
   **Leads → Inquiries**, and the staff alert email arrives.
3. Sign up with a test address. The confirmation email arrives.
4. If `NEXT_PUBLIC_SERVER_URL` is still the `vercel.app` address, change it to
   `https://aptechlearningodisha.com` and redeploy.
5. Update the cron job URL (1.2) to the real domain.

### 2.6 Search engines (SEO)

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
