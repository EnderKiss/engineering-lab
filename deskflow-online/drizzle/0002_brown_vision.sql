ALTER TABLE `files` ADD `scan` text DEFAULT 'pending' NOT NULL;--> statement-breakpoint
ALTER TABLE `snapshots` ADD `kind` text DEFAULT 'manual' NOT NULL;--> statement-breakpoint
ALTER TABLE `teams` ADD `calendar` text;