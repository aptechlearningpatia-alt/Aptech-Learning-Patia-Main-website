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
- The scheduler runs. Class reminders, instalment reminders, expired seat holds and closing
  old help requests are background jobs, and a job at cron-job.org (called "Aptech Learning")
  starts them every 5 minutes.

**Where things stand (5 December 2026).** Work through the open steps from top to bottom.
When a step is finished, change its state here, so the next person sees where to continue.

| Step | State |
|---|---|
| Database and file storage on Neon | Done |
| Website on Vercel, at `https://aptech-learning-patia.vercel.app` | Done |
| Scheduler for reminders and clean-up | Done |
| 1.1 Email password | Done (5 December): a password-reset email arrived |
| 1.2 Sign in to the admin | Done (5 December): an admin account's password was reset |
| 1.3 Check the settings and the content | Done (5 December): settings, contact details, footer and social links are set and the test content is removed. Staff add mentors, learner stories and the final privacy and terms wording in the admin |
| 1.4 Continue with Google | **Open: do this next** (optional). Waiting for the Google client ID and secret |
| 1.5 Vercel Pro plan | Open, before Part 2 |
| Part 2: the domain (2.1 to 2.6) | Open. 2.3 is done (5 December): both domains are added in Vercel. The domain still shows the old website until 2.4 |
| Part 3: after the launch | Open |

Plan about an hour for Part 1 and an hour for Part 2, plus up to a day for the domain change
to reach everyone.

Nothing here touches the institute's email. Email runs on Google Workspace, and its DNS
records (MX and TXT) must stay exactly as they are.

---

## What you need

- The **Vercel** login (vercel.com). The project is called `aptech-learning-patia`.
- The **Hostinger** login (hpanel.hostinger.com) for `aptechlearningodisha.com`.
- The Google login of the mailbox that sends the site's emails, and the phone that receives
  its sign-in codes.
- The **cron-job.org** login, for one change after the domain move (2.5).
- Optional: a **Google Cloud** project, if visitors should be able to sign in with Google.

Keep every password, key and connection string in a password manager. Never paste them into
the code, a document or a chat. Passwords, app passwords and one-time codes are typed by the
account's holder, nobody else.

---

## Part 1 — Finish the set-up on Vercel

The settings are under Vercel → Project → **Settings → Environment Variables**. After
changing one, open **Deployments**, choose the latest deployment and **Redeploy**, so the
site picks it up.

### 1.1 Give the site its email password

The site sends its emails (sign-up confirmations, password resets, receipts, staff alerts)
through the institute's Google mailbox. Everything is set except the password, so **no email
goes out until this is done**. Google asks for the mailbox's second sign-in step, so only the
person who holds that mailbox and its phone can do it. 2-Step Verification is already on.

1. Sign in to Google as the sending mailbox. Its address is the value of `SMTP_USER` in
   Vercel.
2. Open `https://myaccount.google.com/apppasswords`. Google asks for the password and the
   code again. If it says app passwords aren't available, check under **Google account →
   Security** that 2-Step Verification is on for this account.
3. Type the name `Aptech website` and choose **Create**. Google shows a 16-character
   password, only once. Copy it without the spaces.
4. In Vercel, open the project → **Settings → Environment Variables**. Add `SMTP_PASS` (or
   edit it, if it is listed). Paste the password as its value, choose **Production**, mark it
   **Sensitive** and save. Vercel may first ask for a code it sends by email.
5. Open **Deployments**, choose the latest one, then **⋯ → Redeploy**. Wait until it shows
   **Ready** (about 3 minutes).
6. Check: on the site, choose **Log in → Sign up** and create an account with a test
   address. The confirmation email arrives within a few minutes. Look in Spam too.

Changing the mailbox's Google password removes every app password. If that happens, repeat
this step.

### 1.2 Sign in to the admin

The admin panel is at `/admin`. The accounts came across from the test site, with their
passwords. If the password of the admin account isn't at hand:

1. Finish 1.1 first: the reset link comes by email.
2. Open `https://aptech-learning-patia.vercel.app/forgot-password` and enter the admin
   account's email address. The page says an email was sent either way; the link arrives
   only if the address belongs to an account.
3. Not sure which address is the admin's? In Vercel, open **Storage**, choose the database
   and open it in Neon. In Neon's **SQL Editor**, run this (it only reads):

   ```sql
   SELECT email, role FROM users WHERE role IN ('admin', 'staff');
   ```

4. Once signed in, give each person who will run the site their own admin account (admin
   manual, section 1): they sign up on the website, then an admin opens **Users** and
   changes their **Role** to Admin.

### 1.3 Check the settings and the content in the admin

The content came across from the test site. In `/admin`, replace what was only there for
testing. The admin manual (`ADMIN-MANUAL.md`) explains each screen.

1. **System → Site settings:**
   - institute name and logo;
   - contact email, staff alert email, phone and WhatsApp number;
   - address and support hours;
   - header and footer links;
   - **Old addresses** (see 2.6).
2. **Content → Page content:** home page and About page text.
3. **Catalog:** courses, batches and mentors. Delete test courses and test images. Known
   leftovers at hand-over: a course called "test" and a photo of a car under Media.
4. **Content → Pages:** publish the privacy policy and terms with the institute's approved
   wording.
5. **Leads** and **Users:** delete the entries and accounts that were created while testing.
   Keep at least one admin account.

### 1.4 Optional: Continue with Google

1. In Google Cloud Console, open **APIs & Services → Credentials** and create an OAuth client
   of type **Web application**.
2. Authorised redirect URIs:
   - `https://aptechlearningodisha.com/auth/google/callback`
   - `https://aptech-learning-patia.vercel.app/auth/google/callback` (for testing before
     Part 2)
3. Put its client ID and secret into `GOOGLE_CLIENT_ID` and `GOOGLE_CLIENT_SECRET` in Vercel,
   then redeploy. Without them the button stays hidden.
4. On the **OAuth consent screen**, add the logo and privacy policy link, then **Publish
   app**. Until it's published, only listed test users can sign in.

### 1.5 Move to the Vercel Pro plan

The website is on Vercel's free Hobby plan, which is for non-commercial use only. Before the
domain points at the new site, open the team's **Settings → Billing** in Vercel and upgrade
to **Pro**. It needs a payment card. Nothing on the website changes.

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
5. In cron-job.org, open the job "Aptech Learning" and change its URL to
   `https://aptechlearningodisha.com/api/payload-jobs/run?allQueues=true&limit=50`. After its
   next run, the job's **History** shows **200 OK**.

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

## Part 3 — After the launch

1. **Failure alerts:** in cron-job.org, open the job "Aptech Learning" → **Notifications**
   and switch on the alert for failed runs. An email then tells you when the website can't
   be reached.
2. **Backups:** in Neon, check how far back the current plan can restore the database, and
   decide whether that is enough for the institute.
3. **The old website:** keep `legacy.aptechlearningodisha.com` for a few weeks. Remove it
   once nobody needs anything from it.
4. **Not part of this go-live:** paying online. The website takes seat requests, and staff
   record payments in the admin (admin manual, section 5). An online payment service is
   separate work.

---

## If something goes wrong

- **The site shows an error after a deployment:** in Vercel, open **Deployments**, choose the
  previous working deployment and **Promote to Production**. The database isn't rolled back,
  but every update only adds to it.
- **No email arrives after 1.1:** look in Spam first. Then check in Vercel that `SMTP_PASS`
  is saved for **Production**, that the site was redeployed after saving, and that the app
  password was created in the same mailbox as `SMTP_USER`. If unsure, create a new app
  password and repeat 1.1 from step 3.
- **Email stopped working after the DNS change:** compare the MX and TXT records with the
  ones from before. They must not change.
- **Class or instalment reminders stopped arriving:** in cron-job.org, open the job's
  **History**. A **401** means the key in the job's `Authorization` header no longer matches
  `CRON_SECRET` in Vercel: put the same long random value in both places (in the header as
  `Bearer <value>`), then redeploy.
- **Put the old site back on the main domain:** in Hostinger, set the `@` and `www` records
  back to the old values. The old files are untouched in `public_html`.
