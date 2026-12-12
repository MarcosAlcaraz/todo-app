ALTER TABLE "lists" ADD COLUMN "color" text;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "archived_at" timestamp with time zone;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "parent_id" uuid;--> statement-breakpoint
ALTER TABLE "lists" ADD COLUMN "reusable" boolean DEFAULT false NOT NULL;--> statement-breakpoint
ALTER TABLE "tags" ADD COLUMN "position" text;--> statement-breakpoint
UPDATE "tags" SET "position" = o.key FROM (
  SELECT "id", 'a' || lpad((row_number() OVER (PARTITION BY "user_id" ORDER BY "created_at", "id"))::text, 4, '0') AS key
  FROM "tags"
) o WHERE "tags"."id" = o."id";--> statement-breakpoint
ALTER TABLE "tags" ALTER COLUMN "position" SET NOT NULL;--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_parent_id_lists_id_fk" FOREIGN KEY ("parent_id") REFERENCES "public"."lists"("id") ON DELETE set null ON UPDATE no action;--> statement-breakpoint
CREATE INDEX "tags_user_position_idx" ON "tags" USING btree ("user_id","position");--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_color_format" CHECK ("lists"."color" IS NULL OR "lists"."color" ~ '^#[0-9a-fA-F]{6}$');--> statement-breakpoint
ALTER TABLE "lists" ADD CONSTRAINT "lists_not_own_parent" CHECK ("lists"."parent_id" IS NULL OR "lists"."parent_id" <> "lists"."id");