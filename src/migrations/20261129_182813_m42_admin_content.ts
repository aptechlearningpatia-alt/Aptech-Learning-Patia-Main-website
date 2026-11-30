import { MigrateUpArgs, MigrateDownArgs, sql } from '@payloadcms/db-postgres'

export async function up({ db, payload, req }: MigrateUpArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_article_topics_art" AS ENUM('path', 'bars', 'network', 'code', 'chat', 'cloud');
  CREATE TYPE "public"."enum_page_content_home_services_cards_action" AS ENUM('book_resume', 'book_mock', 'advisor');
  CREATE TYPE "public"."enum_page_content_home_services_cards_icon" AS ENUM('resume', 'mock', 'counselling', 'path', 'people', 'star');
  ALTER TYPE "public"."enum_courses_art" ADD VALUE 'general';
  ALTER TYPE "public"."enum__courses_v_version_art" ADD VALUE 'general';
  CREATE TABLE "article_topics" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"name" varchar NOT NULL,
  	"slug" varchar,
  	"art" "enum_article_topics_art",
  	"order" numeric DEFAULT 0,
  	"updated_at" timestamp(3) with time zone DEFAULT now() NOT NULL,
  	"created_at" timestamp(3) with time zone DEFAULT now() NOT NULL
  );
  
  CREATE TABLE "site_settings_header_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"url" varchar NOT NULL
  );
  
  CREATE TABLE "site_settings_footer_links" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"label" varchar NOT NULL,
  	"url" varchar NOT NULL
  );
  
  CREATE TABLE "site_settings_redirects" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"from" varchar NOT NULL,
  	"course_id" integer,
  	"to" varchar
  );
  
  CREATE TABLE "page_content_home_services_cards" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"when" varchar,
  	"body" varchar NOT NULL,
  	"get" varchar,
  	"action" "enum_page_content_home_services_cards_action" DEFAULT 'advisor' NOT NULL,
  	"icon" "enum_page_content_home_services_cards_icon" DEFAULT 'counselling'
  );
  
  CREATE TABLE "page_content_home_how_steps" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"body" varchar NOT NULL
  );
  
  CREATE TABLE "page_content_home_faq_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar NOT NULL,
  	"answer" varchar NOT NULL
  );
  
  CREATE TABLE "page_content_about_beliefs_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"title" varchar NOT NULL,
  	"body" varchar NOT NULL
  );
  
  CREATE TABLE "page_content_about_promise_items" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"text" varchar NOT NULL
  );
  
  CREATE TABLE "page_content" (
  	"id" serial PRIMARY KEY NOT NULL,
  	"home_hero_badge" varchar,
  	"home_hero_title" varchar,
  	"home_hero_lede" varchar,
  	"home_services_show" boolean DEFAULT true,
  	"home_services_title" varchar,
  	"home_services_lede" varchar,
  	"home_how_show" boolean DEFAULT true,
  	"home_how_title" varchar,
  	"home_how_lede" varchar,
  	"home_how_button" varchar,
  	"home_faq_show" boolean DEFAULT true,
  	"home_faq_title" varchar,
  	"about_title" varchar,
  	"about_beliefs_show" boolean DEFAULT true,
  	"about_beliefs_title" varchar,
  	"about_week_show" boolean DEFAULT true,
  	"about_promise_show" boolean DEFAULT true,
  	"about_promise_title" varchar,
  	"updated_at" timestamp(3) with time zone,
  	"created_at" timestamp(3) with time zone
  );
  
  ALTER TABLE "site_settings_faqs" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "site_settings_faqs" CASCADE;
  ALTER TABLE "inquiries" ALTER COLUMN "finder_goal" SET DATA TYPE varchar;
  ALTER TABLE "courses" ADD COLUMN "finder_goal_title" varchar;
  ALTER TABLE "courses" ADD COLUMN "finder_goal_line" varchar;
  ALTER TABLE "_courses_v" ADD COLUMN "version_finder_goal_title" varchar;
  ALTER TABLE "_courses_v" ADD COLUMN "version_finder_goal_line" varchar;
  ALTER TABLE "articles" ADD COLUMN "topic_id" integer;
  ALTER TABLE "_articles_v" ADD COLUMN "version_topic_id" integer;
  ALTER TABLE "payload_locked_documents_rels" ADD COLUMN "article_topics_id" integer;
  ALTER TABLE "site_settings" ADD COLUMN "footer_slogan" varchar;
  ALTER TABLE "site_settings" ADD COLUMN "footer_slogan_line" varchar;
  ALTER TABLE "site_settings" ADD COLUMN "show_people_pages" boolean DEFAULT false;
  ALTER TABLE "site_settings_header_links" ADD CONSTRAINT "site_settings_header_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_footer_links" ADD CONSTRAINT "site_settings_footer_links_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "site_settings_redirects" ADD CONSTRAINT "site_settings_redirects_course_id_courses_id_fk" FOREIGN KEY ("course_id") REFERENCES "public"."courses"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "site_settings_redirects" ADD CONSTRAINT "site_settings_redirects_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_content_home_services_cards" ADD CONSTRAINT "page_content_home_services_cards_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_content_home_how_steps" ADD CONSTRAINT "page_content_home_how_steps_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_content_home_faq_items" ADD CONSTRAINT "page_content_home_faq_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_content_about_beliefs_items" ADD CONSTRAINT "page_content_about_beliefs_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_content"("id") ON DELETE cascade ON UPDATE no action;
  ALTER TABLE "page_content_about_promise_items" ADD CONSTRAINT "page_content_about_promise_items_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."page_content"("id") ON DELETE cascade ON UPDATE no action;
  CREATE UNIQUE INDEX "article_topics_slug_idx" ON "article_topics" USING btree ("slug");
  CREATE INDEX "article_topics_updated_at_idx" ON "article_topics" USING btree ("updated_at");
  CREATE INDEX "article_topics_created_at_idx" ON "article_topics" USING btree ("created_at");
  CREATE INDEX "site_settings_header_links_order_idx" ON "site_settings_header_links" USING btree ("_order");
  CREATE INDEX "site_settings_header_links_parent_id_idx" ON "site_settings_header_links" USING btree ("_parent_id");
  CREATE INDEX "site_settings_footer_links_order_idx" ON "site_settings_footer_links" USING btree ("_order");
  CREATE INDEX "site_settings_footer_links_parent_id_idx" ON "site_settings_footer_links" USING btree ("_parent_id");
  CREATE INDEX "site_settings_redirects_order_idx" ON "site_settings_redirects" USING btree ("_order");
  CREATE INDEX "site_settings_redirects_parent_id_idx" ON "site_settings_redirects" USING btree ("_parent_id");
  CREATE INDEX "site_settings_redirects_course_idx" ON "site_settings_redirects" USING btree ("course_id");
  CREATE INDEX "page_content_home_services_cards_order_idx" ON "page_content_home_services_cards" USING btree ("_order");
  CREATE INDEX "page_content_home_services_cards_parent_id_idx" ON "page_content_home_services_cards" USING btree ("_parent_id");
  CREATE INDEX "page_content_home_how_steps_order_idx" ON "page_content_home_how_steps" USING btree ("_order");
  CREATE INDEX "page_content_home_how_steps_parent_id_idx" ON "page_content_home_how_steps" USING btree ("_parent_id");
  CREATE INDEX "page_content_home_faq_items_order_idx" ON "page_content_home_faq_items" USING btree ("_order");
  CREATE INDEX "page_content_home_faq_items_parent_id_idx" ON "page_content_home_faq_items" USING btree ("_parent_id");
  CREATE INDEX "page_content_about_beliefs_items_order_idx" ON "page_content_about_beliefs_items" USING btree ("_order");
  CREATE INDEX "page_content_about_beliefs_items_parent_id_idx" ON "page_content_about_beliefs_items" USING btree ("_parent_id");
  CREATE INDEX "page_content_about_promise_items_order_idx" ON "page_content_about_promise_items" USING btree ("_order");
  CREATE INDEX "page_content_about_promise_items_parent_id_idx" ON "page_content_about_promise_items" USING btree ("_parent_id");
  ALTER TABLE "articles" ADD CONSTRAINT "articles_topic_id_article_topics_id_fk" FOREIGN KEY ("topic_id") REFERENCES "public"."article_topics"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "_articles_v" ADD CONSTRAINT "_articles_v_version_topic_id_article_topics_id_fk" FOREIGN KEY ("version_topic_id") REFERENCES "public"."article_topics"("id") ON DELETE set null ON UPDATE no action;
  ALTER TABLE "payload_locked_documents_rels" ADD CONSTRAINT "payload_locked_documents_rels_article_topics_fk" FOREIGN KEY ("article_topics_id") REFERENCES "public"."article_topics"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "articles_topic_idx" ON "articles" USING btree ("topic_id");
  CREATE INDEX "_articles_v_version_version_topic_idx" ON "_articles_v" USING btree ("version_topic_id");
  CREATE INDEX "payload_locked_documents_rels_article_topics_id_idx" ON "payload_locked_documents_rels" USING btree ("article_topics_id");
  -- Data (D141–D145), before the old columns go.
  -- Finder goals: the old four answers (chosen, else read from the drawing) become each course's own words (D142).
  UPDATE "courses" SET
    "finder_goal_title" = CASE COALESCE("finder_goal"::text, CASE "art"::text WHEN 'code' THEN 'apps' WHEN 'chart' THEN 'data' WHEN 'network' THEN 'ai' WHEN 'cloud' THEN 'cloud' END) WHEN 'ai' THEN 'Work with AI' WHEN 'data' THEN 'Work with data' WHEN 'apps' THEN 'Build apps' WHEN 'cloud' THEN 'Run cloud systems' END,
    "finder_goal_line" = CASE COALESCE("finder_goal"::text, CASE "art"::text WHEN 'code' THEN 'apps' WHEN 'chart' THEN 'data' WHEN 'network' THEN 'ai' WHEN 'cloud' THEN 'cloud' END) WHEN 'ai' THEN 'Build models and LLM-powered tools' WHEN 'data' THEN 'Find answers in numbers and dashboards' WHEN 'apps' THEN 'Websites and apps people use' WHEN 'cloud' THEN 'Automate and keep systems running' END
    WHERE "finder_goal" IS NOT NULL OR "art" IS NOT NULL;
  UPDATE "_courses_v" SET
    "version_finder_goal_title" = CASE COALESCE("version_finder_goal"::text, CASE "version_art"::text WHEN 'code' THEN 'apps' WHEN 'chart' THEN 'data' WHEN 'network' THEN 'ai' WHEN 'cloud' THEN 'cloud' END) WHEN 'ai' THEN 'Work with AI' WHEN 'data' THEN 'Work with data' WHEN 'apps' THEN 'Build apps' WHEN 'cloud' THEN 'Run cloud systems' END,
    "version_finder_goal_line" = CASE COALESCE("version_finder_goal"::text, CASE "version_art"::text WHEN 'code' THEN 'apps' WHEN 'chart' THEN 'data' WHEN 'network' THEN 'ai' WHEN 'cloud' THEN 'cloud' END) WHEN 'ai' THEN 'Build models and LLM-powered tools' WHEN 'data' THEN 'Find answers in numbers and dashboards' WHEN 'apps' THEN 'Websites and apps people use' WHEN 'cloud' THEN 'Automate and keep systems running' END
    WHERE "version_finder_goal" IS NOT NULL OR "version_art" IS NOT NULL;
  -- Saved finder plans now name the programme's address instead of the goal.
  UPDATE "inquiries" i SET "finder_goal" = c."slug"
    FROM "courses" c WHERE c."finder_goal"::text = i."finder_goal" AND c."slug" IS NOT NULL;
  -- Blog topics: one record per topic in use, then articles point at them (D143).
  INSERT INTO "article_topics" ("name", "slug", "art", "order")
    SELECT t.name, t.slug, t.art::"enum_article_topics_art", t.ord
    FROM (VALUES
      ('ai', 'AI', 'ai', 'network', 0), ('data', 'Data', 'data', 'bars', 1),
      ('full_stack', 'Full stack', 'full-stack', 'code', 2), ('cloud_devops', 'Cloud & DevOps', 'cloud-devops', 'cloud', 3),
      ('career_guide', 'Career guide', 'careers', 'path', 4), ('interview_prep', 'Interview prep', 'interview-prep', 'chat', 5)
    ) AS t(old, name, slug, art, ord)
    WHERE EXISTS (SELECT 1 FROM "articles" a WHERE a."topic"::text = t.old)
       OR EXISTS (SELECT 1 FROM "_articles_v" v WHERE v."version_topic"::text = t.old);
  UPDATE "articles" a SET "topic_id" = t."id" FROM "article_topics" t
    WHERE t."slug" = CASE a."topic"::text WHEN 'ai' THEN 'ai' WHEN 'data' THEN 'data' WHEN 'full_stack' THEN 'full-stack' WHEN 'cloud_devops' THEN 'cloud-devops' WHEN 'career_guide' THEN 'careers' WHEN 'interview_prep' THEN 'interview-prep' END;
  UPDATE "_articles_v" a SET "version_topic_id" = t."id" FROM "article_topics" t
    WHERE t."slug" = CASE a."version_topic"::text WHEN 'ai' THEN 'ai' WHEN 'data' THEN 'data' WHEN 'full_stack' THEN 'full-stack' WHEN 'cloud_devops' THEN 'cloud-devops' WHEN 'career_guide' THEN 'careers' WHEN 'interview_prep' THEN 'interview-prep' END;
  -- Refunds and referrals aren't offered online (D135): their policy pages become drafts, as the code no longer hides them.
  UPDATE "pages" SET "_status" = 'draft' WHERE "slug" IN ('refund-policy', 'referral-terms');
  UPDATE "_pages_v" SET "version__status" = 'draft' WHERE "latest" = true AND "version_slug" IN ('refund-policy', 'referral-terms');
  -- The previous website's addresses and where they now lead (D145); only when none are listed yet.
  INSERT INTO "site_settings_redirects" ("_order", "_parent_id", "id", "from", "course_id", "to")
    SELECT v.ord, s."id", substr(md5(random()::text || v.path), 1, 24), v.path, c."id",
      CASE WHEN c."id" IS NULL THEN v.fallback END
    FROM (VALUES
      (1, '/index.php', NULL, '/'),
      (2, '/ai-and-machine-learning-program.php', 'ai-and-machine-learning', '/programmes'),
      (3, '/data-science-and-data-analytics-program.php', 'data-science-and-analytics', '/programmes'),
      (4, '/devops-certification-program.php', 'cloud-and-devops', '/programmes'),
      (5, '/full-stack-web-development-program.php', 'full-stack-with-ai', '/programmes'),
      (6, '/data-engineering-program.php', NULL, '/programmes'),
      (7, '/sap-certification-program.php', NULL, '/programmes'),
      (8, '/comprehensive-it-certification-programs.php', NULL, '/programmes'),
      (9, '/our-services.php', NULL, '/#services'),
      (10, '/student-placements.php', NULL, '/#services'),
      (11, '/about-us.php', NULL, '/about'),
      (12, '/gallery.php', NULL, '/about'),
      (13, '/join-the-partner.php', NULL, '/about'),
      (14, '/contact-us.php', NULL, '/contact')
    ) AS v(ord, path, slug, fallback)
    CROSS JOIN (SELECT "id" FROM "site_settings" ORDER BY "id" LIMIT 1) s
    LEFT JOIN "courses" c ON c."slug" = v.slug
    WHERE NOT EXISTS (SELECT 1 FROM "site_settings_redirects");
  ALTER TABLE "courses" DROP COLUMN "finder_goal";
  ALTER TABLE "_courses_v" DROP COLUMN "version_finder_goal";
  ALTER TABLE "articles" DROP COLUMN "topic";
  ALTER TABLE "_articles_v" DROP COLUMN "version_topic";
  DROP TYPE "public"."enum_courses_finder_goal";
  DROP TYPE "public"."enum__courses_v_version_finder_goal";
  DROP TYPE "public"."enum_articles_topic";
  DROP TYPE "public"."enum__articles_v_version_topic";
  DROP TYPE "public"."enum_inquiries_finder_goal";`)
}

export async function down({ db, payload, req }: MigrateDownArgs): Promise<void> {
  await db.execute(sql`
   CREATE TYPE "public"."enum_courses_finder_goal" AS ENUM('apps', 'data', 'ai', 'cloud');
  CREATE TYPE "public"."enum__courses_v_version_finder_goal" AS ENUM('apps', 'data', 'ai', 'cloud');
  CREATE TYPE "public"."enum_articles_topic" AS ENUM('career_guide', 'interview_prep', 'data', 'ai', 'full_stack', 'cloud_devops');
  CREATE TYPE "public"."enum__articles_v_version_topic" AS ENUM('career_guide', 'interview_prep', 'data', 'ai', 'full_stack', 'cloud_devops');
  CREATE TYPE "public"."enum_inquiries_finder_goal" AS ENUM('apps', 'data', 'ai', 'cloud');
  CREATE TABLE "site_settings_faqs" (
  	"_order" integer NOT NULL,
  	"_parent_id" integer NOT NULL,
  	"id" varchar PRIMARY KEY NOT NULL,
  	"question" varchar NOT NULL,
  	"answer" varchar NOT NULL
  );
  
  ALTER TABLE "article_topics" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_settings_header_links" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_settings_footer_links" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "site_settings_redirects" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "page_content_home_services_cards" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "page_content_home_how_steps" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "page_content_home_faq_items" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "page_content_about_beliefs_items" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "page_content_about_promise_items" DISABLE ROW LEVEL SECURITY;
  ALTER TABLE "page_content" DISABLE ROW LEVEL SECURITY;
  DROP TABLE "article_topics" CASCADE;
  DROP TABLE "site_settings_header_links" CASCADE;
  DROP TABLE "site_settings_footer_links" CASCADE;
  DROP TABLE "site_settings_redirects" CASCADE;
  DROP TABLE "page_content_home_services_cards" CASCADE;
  DROP TABLE "page_content_home_how_steps" CASCADE;
  DROP TABLE "page_content_home_faq_items" CASCADE;
  DROP TABLE "page_content_about_beliefs_items" CASCADE;
  DROP TABLE "page_content_about_promise_items" CASCADE;
  DROP TABLE "page_content" CASCADE;
  ALTER TABLE "articles" DROP CONSTRAINT "articles_topic_id_article_topics_id_fk";
  
  ALTER TABLE "_articles_v" DROP CONSTRAINT "_articles_v_version_topic_id_article_topics_id_fk";
  
  ALTER TABLE "payload_locked_documents_rels" DROP CONSTRAINT "payload_locked_documents_rels_article_topics_fk";
  
  ALTER TABLE "courses" ALTER COLUMN "art" SET DATA TYPE text;
  DROP TYPE "public"."enum_courses_art";
  CREATE TYPE "public"."enum_courses_art" AS ENUM('network', 'chart', 'code', 'cloud');
  ALTER TABLE "courses" ALTER COLUMN "art" SET DATA TYPE "public"."enum_courses_art" USING "art"::"public"."enum_courses_art";
  ALTER TABLE "_courses_v" ALTER COLUMN "version_art" SET DATA TYPE text;
  DROP TYPE "public"."enum__courses_v_version_art";
  CREATE TYPE "public"."enum__courses_v_version_art" AS ENUM('network', 'chart', 'code', 'cloud');
  ALTER TABLE "_courses_v" ALTER COLUMN "version_art" SET DATA TYPE "public"."enum__courses_v_version_art" USING "version_art"::"public"."enum__courses_v_version_art";
  DROP INDEX "articles_topic_idx";
  DROP INDEX "_articles_v_version_version_topic_idx";
  DROP INDEX "payload_locked_documents_rels_article_topics_id_idx";
  ALTER TABLE "inquiries" ALTER COLUMN "finder_goal" SET DATA TYPE "public"."enum_inquiries_finder_goal" USING "finder_goal"::"public"."enum_inquiries_finder_goal";
  ALTER TABLE "courses" ADD COLUMN "finder_goal" "enum_courses_finder_goal";
  ALTER TABLE "_courses_v" ADD COLUMN "version_finder_goal" "enum__courses_v_version_finder_goal";
  ALTER TABLE "articles" ADD COLUMN "topic" "enum_articles_topic";
  ALTER TABLE "_articles_v" ADD COLUMN "version_topic" "enum__articles_v_version_topic";
  ALTER TABLE "site_settings_faqs" ADD CONSTRAINT "site_settings_faqs_parent_id_fk" FOREIGN KEY ("_parent_id") REFERENCES "public"."site_settings"("id") ON DELETE cascade ON UPDATE no action;
  CREATE INDEX "site_settings_faqs_order_idx" ON "site_settings_faqs" USING btree ("_order");
  CREATE INDEX "site_settings_faqs_parent_id_idx" ON "site_settings_faqs" USING btree ("_parent_id");
  ALTER TABLE "courses" DROP COLUMN "finder_goal_title";
  ALTER TABLE "courses" DROP COLUMN "finder_goal_line";
  ALTER TABLE "_courses_v" DROP COLUMN "version_finder_goal_title";
  ALTER TABLE "_courses_v" DROP COLUMN "version_finder_goal_line";
  ALTER TABLE "articles" DROP COLUMN "topic_id";
  ALTER TABLE "_articles_v" DROP COLUMN "version_topic_id";
  ALTER TABLE "payload_locked_documents_rels" DROP COLUMN "article_topics_id";
  ALTER TABLE "site_settings" DROP COLUMN "footer_slogan";
  ALTER TABLE "site_settings" DROP COLUMN "footer_slogan_line";
  ALTER TABLE "site_settings" DROP COLUMN "show_people_pages";
  DROP TYPE "public"."enum_article_topics_art";
  DROP TYPE "public"."enum_page_content_home_services_cards_action";
  DROP TYPE "public"."enum_page_content_home_services_cards_icon";`)
}
