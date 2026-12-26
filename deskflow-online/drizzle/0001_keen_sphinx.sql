CREATE TABLE `files` (
	`key` text PRIMARY KEY NOT NULL,
	`team` text NOT NULL,
	`ticket` integer NOT NULL,
	`name` text NOT NULL,
	`size` integer NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `files_by_ticket` ON `files` (`team`,`ticket`);--> statement-breakpoint
CREATE TABLE `history` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`team` text NOT NULL,
	`ticket` integer,
	`actor` text NOT NULL,
	`event` text NOT NULL,
	`note` text DEFAULT '' NOT NULL,
	`at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `history_by_ticket` ON `history` (`team`,`ticket`,`id`);--> statement-breakpoint
CREATE TABLE `snapshots` (
	`key` text PRIMARY KEY NOT NULL,
	`team` text NOT NULL,
	`at` integer NOT NULL,
	`total` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `backup_by_team` ON `snapshots` (`team`,`at`);--> statement-breakpoint
ALTER TABLE `teams` ADD `high` integer DEFAULT 4 NOT NULL;--> statement-breakpoint
ALTER TABLE `teams` ADD `normal` integer DEFAULT 24 NOT NULL;--> statement-breakpoint
ALTER TABLE `teams` ADD `low` integer DEFAULT 72 NOT NULL;--> statement-breakpoint
ALTER TABLE `tickets` ADD `due` integer;--> statement-breakpoint
ALTER TABLE `tickets` ADD `mutation` text;