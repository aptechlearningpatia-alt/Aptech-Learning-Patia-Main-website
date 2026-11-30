import { postgresAdapter } from '@payloadcms/db-postgres'
import { nodemailerAdapter } from '@payloadcms/email-nodemailer'
import { lexicalEditor } from '@payloadcms/richtext-lexical'
import { s3Storage } from '@payloadcms/storage-s3'
import path from 'path'
import { buildConfig } from 'payload'
import sharp from 'sharp'
import { fileURLToPath } from 'url'

import { AnalyticsEvents } from './collections/AnalyticsEvents'
import { Announcements } from './collections/Announcements'
import { Articles } from './collections/Articles'
import { AuditLogs } from './collections/AuditLogs'
import { Banners } from './collections/Banners'
import { Opportunities } from './collections/Opportunities'
import { Batches } from './collections/Batches'
import { Categories } from './collections/Categories'
import { ClassSessions } from './collections/ClassSessions'
import { Courses } from './collections/Courses'
import { DemoBookings } from './collections/DemoBookings'
import { DiscountCodes } from './collections/DiscountCodes'
import { Documents } from './collections/Documents'
import { Enrollments } from './collections/Enrollments'
import { DemoSlots } from './collections/DemoSlots'
import { Inquiries } from './collections/Inquiries'
import { Instructors } from './collections/Instructors'
import { LearningPaths } from './collections/LearningPaths'
import { Lessons } from './collections/Lessons'
import { LessonProgress } from './collections/LessonProgress'
import { LessonDoubts } from './collections/LessonDoubts'
import { Materials } from './collections/Materials'
import { ClassUnits } from './collections/ClassUnits'
import { PracticeSubmissions } from './collections/PracticeSubmissions'
import { StudyDays } from './collections/StudyDays'
import { CareerPrepItems } from './collections/CareerPrepItems'
import { Hackathons } from './collections/Hackathons'
import { HackathonEntries } from './collections/HackathonEntries'
import { CareerTests } from './collections/CareerTests'
import { CareerTestAttempts } from './collections/CareerTestAttempts'
import { Pages } from './collections/Pages'
import { PaymentEvents } from './collections/PaymentEvents'
import { Payments } from './collections/Payments'
import { Instalments } from './collections/Instalments'
import { Refunds } from './collections/Refunds'
import { SeatHolds } from './collections/SeatHolds'
import { Stories } from './collections/Stories'
import { Media } from './collections/Media'
import { Subjects } from './collections/Subjects'
import { ArticleTopics } from './collections/ArticleTopics'
import { SupportMessages } from './collections/SupportMessages'
import { SupportRequests } from './collections/SupportRequests'
import { Users } from './collections/Users'
import { PageContent } from './globals/PageContent'
import { SiteSettings } from './globals/SiteSettings'
import { classRemindersTask } from './jobs/class-reminders'
import { expireSeatHoldsTask } from './jobs/expire-seat-holds'
import { instalmentSweepTask } from './jobs/instalment-sweep'
import { supportHousekeepingTask } from './jobs/support-housekeeping'
import { sendEmailTask } from './jobs/send-email'
import { hasRole } from './access/roles'
import { addServiceTables } from './lib/db-tables'
import { env, isLocalDatabase } from './lib/env'
import { isSchedulerCall } from './lib/jobs'

const filename = fileURLToPath(import.meta.url)
const dirname = path.dirname(filename)

export default buildConfig({
  serverURL: env.NEXT_PUBLIC_SERVER_URL,
  admin: {
    user: Users.slug,
    importMap: {
      baseDir: path.resolve(dirname),
    },
    meta: {
      titleSuffix: ' — Admin',
    },
    components: {
      beforeDashboard: ['/components/admin/failed-jobs#FailedJobs'],
    },
  },
  collections: [
    Courses,
    Batches,
    ClassSessions,
    Categories,
    Subjects,
    Instructors,
    LearningPaths,
    Stories,
    Articles,
    ArticleTopics,
    Pages,
    Banners,
    Opportunities,
    Inquiries,
    DemoSlots,
    DemoBookings,
    Enrollments,
    Payments,
    Instalments,
    PaymentEvents,
    Refunds,
    Announcements,
    Materials,
    Lessons,
    LessonProgress,
    LessonDoubts,
    ClassUnits,
    PracticeSubmissions,
    StudyDays,
    CareerPrepItems,
    Hackathons,
    HackathonEntries,
    CareerTests,
    CareerTestAttempts,
    SupportRequests,
    SupportMessages,
    SeatHolds,
    DiscountCodes,
    Media,
    Documents,
    Users,
    AuditLogs,
    AnalyticsEvents,
  ],
  globals: [SiteSettings, PageContent],
  editor: lexicalEditor(),
  secret: env.PAYLOAD_SECRET,
  typescript: {
    outputFile: path.resolve(dirname, 'payload-types.ts'),
  },
  db: postgresAdapter({
    pool: {
      connectionString: env.DATABASE_URL,
    },
    // Development syncs a local database's schema from the code ("push"); tests,
    // production and any hosted database get it only from the committed migrations.
    push: env.DB_PUSH && isLocalDatabase(env.DATABASE_URL),
    migrationDir: path.resolve(dirname, 'migrations'),
    // Tables outside the collections (no API): the student-number counters (src/lib/db-tables.ts).
    afterSchemaInit: [addServiceTables],
  }),
  email: nodemailerAdapter({
    defaultFromAddress: env.EMAIL_FROM_ADDRESS,
    defaultFromName: env.EMAIL_FROM_NAME,
    transportOptions: {
      host: env.SMTP_HOST,
      port: env.SMTP_PORT,
      secure: env.SMTP_SECURE,
      auth: env.SMTP_USER ? { user: env.SMTP_USER, pass: env.SMTP_PASS } : undefined,
    },
  }),
  jobs: {
    tasks: [
      sendEmailTask,
      expireSeatHoldsTask,
      classRemindersTask,
      supportHousekeepingTask,
      instalmentSweepTask,
    ],
    // Picks up queued and retrying jobs (emails, scheduled reminders) every 10 seconds.
    autoRun: [{ cron: '*/10 * * * * *', queue: 'default', limit: 20 }],
    shouldAutoRun: () => env.JOBS_AUTORUN,
    deleteJobOnComplete: true,
    access: {
      queue: ({ req }) => hasRole(req.user, 'admin', 'staff'),
      // Admins, or the outside scheduler on the hosted site (MIGRATION.md 2.4).
      run: ({ req }) => hasRole(req.user, 'admin') || isSchedulerCall(req.headers),
      cancel: ({ req }) => hasRole(req.user, 'admin'),
    },
    jobsCollectionOverrides: ({ defaultJobsCollection }) => ({
      ...defaultJobsCollection,
      admin: {
        ...defaultJobsCollection.admin,
        group: 'System',
        hidden: ({ user }) => !hasRole(user, 'admin'),
      },
    }),
  },
  sharp,
  plugins: [
    // Uploads live in object storage (SeaweedFS locally, Neon Object Storage on the hosted site) so they
    // survive restarts and redeploys. Files are served through Payload, which
    // applies each collection's access control. Each collection has its own key
    // prefix: public media must never resolve to a private document's key.
    s3Storage({
      collections: {
        media: { prefix: 'media' },
        documents: { prefix: 'private' },
      },
      bucket: env.S3_BUCKET,
      config: {
        endpoint: env.S3_ENDPOINT,
        region: env.S3_REGION,
        forcePathStyle: env.S3_FORCE_PATH_STYLE,
        credentials: {
          accessKeyId: env.S3_ACCESS_KEY_ID,
          secretAccessKey: env.S3_SECRET_ACCESS_KEY,
        },
      },
    }),
  ],
})
