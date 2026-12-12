ALTER TABLE "reminders" ADD COLUMN "before_due_minutes" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "default_reminder_minutes" integer;--> statement-breakpoint
ALTER TABLE "users" ADD COLUMN "time_zone" text;--> statement-breakpoint
ALTER TABLE "reminders" ADD CONSTRAINT "reminders_before_due_range" CHECK ("reminders"."before_due_minutes" IS NULL OR "reminders"."before_due_minutes" BETWEEN 0 AND 10080);--> statement-breakpoint
ALTER TABLE "users" ADD CONSTRAINT "users_default_reminder_range" CHECK ("users"."default_reminder_minutes" IS NULL OR "users"."default_reminder_minutes" BETWEEN 0 AND 10080);