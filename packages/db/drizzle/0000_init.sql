CREATE TYPE "public"."bid_result" AS ENUM('won', 'lost');--> statement-breakpoint
CREATE TYPE "public"."campaign_platform" AS ENUM('tiktok', 'instagram', 'both');--> statement-breakpoint
CREATE TYPE "public"."campaign_status" AS ENUM('open', 'closed', 'closing_failed');--> statement-breakpoint
CREATE TYPE "public"."genre" AS ENUM('fitness', 'beauty', 'food', 'tech', 'travel');--> statement-breakpoint
CREATE TYPE "public"."platform" AS ENUM('tiktok', 'instagram');--> statement-breakpoint
CREATE TABLE "advertisers" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "advertisers_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "bids" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "bids_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"campaign_id" integer NOT NULL,
	"social_media_id" integer NOT NULL,
	"creator_id" integer NOT NULL,
	"amount_euros" integer NOT NULL,
	"result" "bid_result",
	"updated_at" timestamp with time zone NOT NULL,
	CONSTRAINT "bids_campaign_id_creator_id_unique" UNIQUE("campaign_id","creator_id"),
	CONSTRAINT "bids_amount_euros_check" CHECK ("bids"."amount_euros" >= 1)
);
--> statement-breakpoint
CREATE TABLE "campaigns" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "campaigns_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"advertiser_id" integer NOT NULL,
	"title" text NOT NULL,
	"description" text,
	"budget_euros" integer NOT NULL,
	"target_cpm_cents" integer NOT NULL,
	"bidding_deadline" timestamp with time zone NOT NULL,
	"platform" "campaign_platform" NOT NULL,
	"genre" "genre" NOT NULL,
	"min_followers" integer NOT NULL,
	"min_engagement_rate" numeric(5, 2),
	"status" "campaign_status" DEFAULT 'open' NOT NULL,
	"failed_attempts" integer DEFAULT 0 NOT NULL,
	CONSTRAINT "campaigns_description_check" CHECK (char_length("campaigns"."description") <= 500),
	CONSTRAINT "campaigns_budget_euros_check" CHECK ("campaigns"."budget_euros" >= 1),
	CONSTRAINT "campaigns_target_cpm_cents_check" CHECK ("campaigns"."target_cpm_cents" > 0),
	CONSTRAINT "campaigns_min_followers_check" CHECK ("campaigns"."min_followers" >= 0),
	CONSTRAINT "campaigns_min_engagement_rate_check" CHECK ("campaigns"."min_engagement_rate" between 0 and 100),
	CONSTRAINT "campaigns_failed_attempts_check" CHECK ("campaigns"."failed_attempts" >= 0)
);
--> statement-breakpoint
CREATE TABLE "creators" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "creators_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"name" text NOT NULL
);
--> statement-breakpoint
CREATE TABLE "social_media" (
	"id" integer PRIMARY KEY GENERATED ALWAYS AS IDENTITY (sequence name "social_media_id_seq" INCREMENT BY 1 MINVALUE 1 MAXVALUE 2147483647 START WITH 1 CACHE 1),
	"creator_id" integer NOT NULL,
	"platform" "platform" NOT NULL,
	"handle" text NOT NULL,
	"profile_link" text NOT NULL,
	"genre" "genre" NOT NULL,
	"followers" integer NOT NULL,
	"engagement_rate" numeric(5, 2) NOT NULL,
	"average_views" integer NOT NULL,
	CONSTRAINT "social_media_platform_handle_unique" UNIQUE("platform","handle"),
	CONSTRAINT "social_media_id_creator_id_unique" UNIQUE("id","creator_id"),
	CONSTRAINT "social_media_followers_check" CHECK ("social_media"."followers" >= 0),
	CONSTRAINT "social_media_engagement_rate_check" CHECK ("social_media"."engagement_rate" between 0 and 100),
	CONSTRAINT "social_media_average_views_check" CHECK ("social_media"."average_views" > 0)
);
--> statement-breakpoint
ALTER TABLE "bids" ADD CONSTRAINT "bids_campaign_id_campaigns_id_fk" FOREIGN KEY ("campaign_id") REFERENCES "public"."campaigns"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "bids" ADD CONSTRAINT "bids_social_media_creator_fk" FOREIGN KEY ("social_media_id","creator_id") REFERENCES "public"."social_media"("id","creator_id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "campaigns" ADD CONSTRAINT "campaigns_advertiser_id_advertisers_id_fk" FOREIGN KEY ("advertiser_id") REFERENCES "public"."advertisers"("id") ON DELETE no action ON UPDATE no action;--> statement-breakpoint
ALTER TABLE "social_media" ADD CONSTRAINT "social_media_creator_id_creators_id_fk" FOREIGN KEY ("creator_id") REFERENCES "public"."creators"("id") ON DELETE no action ON UPDATE no action;