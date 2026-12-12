ALTER TABLE "lists" ADD COLUMN "inbox" boolean DEFAULT false NOT NULL;--> statement-breakpoint
CREATE UNIQUE INDEX "lists_one_inbox_per_user" ON "lists" USING btree ("user_id") WHERE "lists"."inbox";--> statement-breakpoint
UPDATE "lists" SET "inbox" = true WHERE "id" IN (
  SELECT DISTINCT ON ("user_id") "id" FROM "lists"
  WHERE "archived_at" IS NULL
  ORDER BY "user_id", "position" COLLATE "C", "id"
);
