# Admin manual

How to run the website from the admin panel: leads, enrolments, payments, courses and
every word on the site. No coding or redeploying is needed for anything in this manual.

The admin panel is at **`/admin`** on the website, for example
`https://aptechlearningodisha.com/admin`.

---

## 1. Who can do what

Each person signs in with their own email and password. A person's **role** decides what
they see.

| Role | Can do |
|---|---|
| **Owner / Admin** | Everything, including Site settings, user roles, the audit log and system screens. |
| **Staff** | Leads, enrolments, payments, refunds, courses, batches, mentors, website content and help requests. Can't change Site settings or anyone's role. |
| **Instructor** | Their own batches, in the teaching area at `/teach`: class sessions, notes, assignments, doubts and announcements. |
| **Student** | The learner area only (`/dashboard`). Never the admin panel. |

**Add a staff member or instructor:**

1. They create an account on the website (**Log in → Sign up**) and confirm their email.
2. An admin opens **Users**, finds them and changes **Role**.
3. For an instructor, also add them to **Catalog → Instructors** and to their batches (see 4.3).

Every change to payments, enrolments, roles, settings and lead stages is recorded in
**System → Audit logs**: who did what and when.

---

## 2. Finding your way

The left-hand menu is grouped:

| Group | What's in it |
|---|---|
| **Catalog** | Courses, Batches, Instructors (mentors), Subjects, Categories |
| **Leads** | Inquiries (every form on the site), Demo slots, Demo bookings |
| **Payments** | Enrollments, Payments, Instalments, Refunds, Discount codes, Seat holds |
| **Learning** | Lessons, Materials, Class units (assignments), Doubts, Announcements, progress records |
| **Content** | Page content, Pages, Articles, Blog topics, Stories, Opportunities, Banners |
| **Support** | Help requests from learners |
| **System** | Site settings, Audit logs, Analytics events, Documents, Jobs |

Every list can be searched, filtered (**Filters**) and sorted (click a column heading).
**Columns** chooses what the list shows.

**Drafts.** Courses, pages, articles and stories have **Save draft** and **Publish
changes**. Visitors only see the published version. Use **Save draft** to prepare a change,
and **Publish changes** when it's ready.

---

## 3. Daily work: leads

Everything a visitor sends from the website arrives in **Leads → Inquiries**, newest first.
Staff also get an email for each one (Site settings → staff notification email).

### 3.1 Kinds of inquiry

| Type | Comes from |
|---|---|
| **Seat request** | "Reserve a seat": the course and batch type they want, with their name and phone. |
| **Call back** | "Talk to Advisor": name, phone, optional email, course. |
| **Question** | "Ask a question", the contact page. |
| **Mock interview / Resume review** | "Book a slot" on the career service cards: the day and time picked. |
| **Finder plan** | The programme finder's "Send this plan to me": their answers and the suggested course, level and batch. |
| **Roadmap** | A free roadmap PDF download. |
| **Offline payment** | A learner asking to pay at the office. |

### 3.2 Working a lead

1. Open the inquiry and call the person.
2. Set **Stage**: New → Contacted → Interested → Enrolled, or **Closed** if they aren't
   going ahead.
3. Set **Assignee** to the person following it up.
4. Add a **Note** after each call. Notes keep their author and time.
5. Save.

Tip: filter the list by **Stage = New** each morning, and by **Assignee = you**.

---

## 4. Courses, batches and mentors

### 4.1 Add or change a course

**Catalog → Courses → Create new** (or open an existing course).

| Field | What it does |
|---|---|
| **Title** | The course name everywhere on the site. |
| **Short name** | For tight spaces, e.g. "AI & ML". |
| **Full name** | The formal name, e.g. on the certificate. |
| **Tagline** | One line under the name on cards. |
| **Headline / Overview** | The top of the course page. |
| **Colour** | Accent colour family (all courses use the brand colours). |
| **Drawing** | The picture on cards and at the top of the course page: network, bar chart, code, cloud, or **stacked layers** for any other subject. |
| **Programme finder answer / line** | How the course appears in the finder's "I want to…" question, e.g. "Work with AI" and "Build models and LLM-powered tools". Empty fields use the short name and tagline. |
| **Phases** | The curriculum, in order. Each phase has a title, what you learn, topics, skills, a project and **weeks per level** (Internship: one month on a live project; Intermediate: three months from the basics; Advanced: the full six months). A level is offered when at least one phase has weeks for it. A phase with weeks only under Internship is an internship week and is not listed as part of the course. |
| **Labs, career paths, FAQs** | Shown on the course page. The FAQs also feed the "Ask a question" assistant on that page. |
| **Slug** | The address: `/programmes/<slug>`. Changing it changes the page's address, so avoid that once a course is live. |

Then click **Publish changes**. The course appears on /programmes, in the footer, in every
course picker, in the finder and in the sitemap straight away.

- **Remove a course from the site:** open it, use the status menu next to the Publish button
  and choose **Unpublish**. Its page disappears, but its batches, learners and history stay.
- **Home page courses:** the home page shows up to four courses. Choose which, and in what
  order, in **Site settings → Home page courses**. Empty: the first four published courses.

The public site never shows prices (the advisor explains fees on the call). Fees are kept on
batches for enrolment and receipts.

### 4.2 Batches

**Catalog → Batches → Create new.** A batch is one group of learners on one course:

- the course, level and batch type (Weekday, Weekend or Fast-track);
- the code (e.g. `AIML-BEG-WKD-JAN`);
- the start date, the days of the week and the class time, with the time zone;
- the capacity (seats) and the fee;
- the instructors;
- the class link (private: only enrolled learners see it).

Class sessions are created from the dates and days, and learners get reminders before each
class. The status is Draft, Scheduled, Open, Closed (no more seats), In progress, Completed
or Cancelled. Only Open batches take new enrolments.

### 4.3 Mentors

**Catalog → Instructors:** name, photo, headline, years of experience and the courses they
teach. Published mentors appear on the About page. The Mentors page itself shows only while
**Site settings → Show the Stories and Mentors pages** is on.

---

## 5. Enrolling a learner and taking payments

Online payment is switched off. Seats are confirmed by staff after the call, and payments
are recorded at the office (cash, UPI or bank transfer).

### 5.1 Enrol

1. The learner needs an account. Ask them to sign up on the website (**Log in → Sign up**)
   and confirm their email.
2. Open **Catalog → Batches** and the batch they're joining.
3. In **Enroll a learner who paid offline**, fill in:
   - the learner's email;
   - a discount code, if any;
   - the **Payment plan**: *Paid in full*, or *3 instalments* (this payment is the first);
   - the **Method** (bank transfer, UPI or cash), the **Reference** (e.g. UPI transaction
     ID), **Paid on** and, optionally, a photo of the proof.

   The amount is the batch's fee, less the discount code if one is given.
4. Click **Enroll and record payment**.

The seat is taken (never beyond capacity), the enrolment is confirmed and the learner is
emailed a receipt. Set the lead's stage to **Enrolled**.

### 5.2 Instalments

Open **Payments → Enrollments** and the learner's enrolment. The **Instalments** panel shows
the schedule and what's still due. For the next unpaid instalment you can:

- **Record instalment N paid at the office**: the method, reference and date. The amount
  is the instalment's. A receipt is emailed.
- **Move the due date**, with a reason.

Learners are reminded before each due date. Recordings and notes pause when an instalment is
overdue, and come back when it's paid.

### 5.3 Seats taken under the introductory offer

If the introductory offer is on (Site settings → Introductory offer), seats are free at
first. On the enrolment, the **Course fee** panel lets staff set the learner's fee after the
consultation and choose full payment or instalments. Payments are then recorded as in 5.2.

### 5.4 Refunds, cancellations and withdrawals

On the enrolment:

- **Start a refund:** the amount the refund policy gives back today is filled in. Add a
  reason and click **Open refund request**.
- **Withdraw without a refund:** the learner leaves and keeps no refund.
- **Cancel this enrollment:** for an enrolment that was never paid.

Staff or an admin then approves or rejects the refund in **Payments → Refunds**. Each step is
emailed to the learner and recorded in the audit log.

### 5.5 Receipts and records

- **Payments → Payments** lists every payment with its receipt number.
- A learner sees and downloads their receipts in their dashboard.
- **Discount codes** (Payments): percentage or fixed amount, valid dates, usage limits and
  the courses they apply to.

---

## 6. The website's words, menus and pages

### 6.1 Page content (home and About)

**Content → Page content** has two tabs.

**Home page:**

- **Top of the page:**
  - a small label;
  - the title, e.g. `Get *job-ready* in` (words between stars show in yellow; the home
    courses' names cycle after it);
  - the text under it, where `{count}` becomes the number of live courses.
- **Career services:**
  - title and text;
  - up to six cards, each with a title, label, text, "What you get", an icon and what its
    button does: book a resume-building slot, book a mock-interview slot, or open "Talk to
    Advisor".
- **How it works:** title, text, the steps, and the button under them.
- **FAQs:** questions and answers. In an answer, `{levels}` becomes the live level lengths
  (e.g. "Internship 4 weeks…") and `{batches}` the live batch days and times.

**About page:** the title, "How we teach" (the beliefs), the "A typical week" switch, and
"Our promise".

Each section has a **Show** switch: turn it off to hide the section. An empty field shows
the built-in text. Click **Save**: the site changes at once.

### 6.2 Site settings (admins)

**System → Site settings:**

- **Institute name, tagline and logo.** The logo is the full one, with the name in it (a wide
  image, about 360 × 140); empty shows the built-in logo. The tagline is also the description
  search engines show for the home page.
- **Home page courses** (see 4.1).
- **Contact:**
  - contact email, and the staff notification email (where lead alerts go);
  - phone and WhatsApp number, in international format: `+91…`;
  - WhatsApp community link;
  - support hours and address.
- **Offline payment instructions:** shown and emailed to learners who pay at the office.
- **Default time zone:** `Asia/Kolkata`.
- **Menus and footer:** header menu links, footer "Explore" links and the footer slogan.
  - Links to this site start with `/` (e.g. `/programmes`); others start with `https://`.
  - An empty list shows the built-in links.
- **Old addresses:** pages of the previous website and where they now lead.
  - Pick a course, or type a page of this site.
  - Add a row whenever a well-known old link must keep working.
- **Show the Stories and Mentors pages.**
- **Introductory offer:** turns free seats and the struck-through price on or off.
- **Social links.**

### 6.3 Pages (policies)

**Content → Pages** holds the privacy policy, terms and any other policy pages. Every
*published* policy appears in the footer and at `/<slug>`. A draft stays hidden.

The sample policy texts are placeholders. Replace them with the institute's approved wording
before launch.

### 6.4 Blog

- **Content → Blog topics:**
  - The topics in the blog's filter (e.g. "Career guide", or one per course).
  - **Order** sets their position.
  - A topic shows in the filter only when it has articles.
- **Content → Articles:**
  - title, excerpt, text, cover photo (or a drawing), topic, author (a mentor) and related
    courses;
  - **Featured** puts an article first on the blog;
  - publish it to show it.

### 6.5 Other content

- **Stories:** learner success stories. A story can only be published with the learner's
  recorded consent (and separate consent for a photo or video).
- **Opportunities:** openings shown in the career section, with a closing date.
- **Banners:** a short notice with a link. Set start and end times, or untick **Active** to
  hide it.
- **Media:** every uploaded image. Use clear photos, at least 1200 px wide, and fill in the
  **Alt text**, which describes the image for people using screen readers.

---

## 7. Teaching and learning

Instructors work in **`/teach`** on the website (not the admin panel):

- their batches;
- each class session, with its link, notes and cancellations (learners are emailed);
- assignments to review;
- doubts to answer;
- announcements.

Staff manage the course material in the admin, under **Learning**:

- **Lessons:** the video, the notes pages (shown watermarked with the learner's name and
  never downloadable) and the files.
- **Class units:** the assignments that open by class number.
- **Materials:** files and links for a batch or a lesson.

---

## 8. Help requests

Learners ask for help from their dashboard. These requests arrive in
**Support → Support requests**.

1. Open a request to see the whole conversation.
2. Type your answer in the reply box. The learner is emailed.
3. Set the status: Open, In progress, Resolved or Closed. Resolved requests close on their
   own after 7 days.

---

## 9. System (admins)

- **Dashboard:** a notice appears at the top when background emails fail, with a link to the
  failed jobs.
- **Audit logs:** every sensitive change. Read-only.
- **Analytics events:** anonymous page and course views, and form submissions.
- **Backups:** Neon keeps the database's history and can restore it to any moment within its
  retention window (Neon → Branches → Restore). Ask the developer before restoring.

---

## 10. Good habits

- **Prices:** never put prices in course text, FAQs or Page content. The site is built to show
  no prices to visitors.
- **Promises:** never promise jobs, salaries or placement figures in any text.
- **Accounts:** don't share logins. Give each staff member their own account, and remove
  their role when they leave (Users → Role → Student, or delete the user).
- **Published changes are live at once.** Use **Save draft** to prepare a course or page, and
  publish it when it's checked.
