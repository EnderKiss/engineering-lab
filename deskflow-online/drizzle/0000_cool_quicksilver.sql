CREATE TABLE `members` (
	`team` text NOT NULL,
	`uid` text NOT NULL,
	`email` text NOT NULL,
	`role` text NOT NULL,
	PRIMARY KEY(`team`, `uid`),
	FOREIGN KEY (`team`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `by_user` ON `members` (`uid`);--> statement-breakpoint
CREATE TABLE `teams` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `tickets` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`team` text NOT NULL,
	`author` text NOT NULL,
	`subject` text NOT NULL,
	`details` text NOT NULL,
	`priority` text NOT NULL,
	`state` text DEFAULT 'open' NOT NULL,
	`agent` text,
	`note` text DEFAULT '' NOT NULL,
	`version` integer DEFAULT 1 NOT NULL,
	`created` integer NOT NULL,
	`updated` integer NOT NULL,
	FOREIGN KEY (`team`) REFERENCES `teams`(`id`) ON UPDATE no action ON DELETE no action
);
--> statement-breakpoint
CREATE INDEX `queue` ON `tickets` (`team`,`updated`);--> statement-breakpoint
CREATE INDEX `mine` ON `tickets` (`team`,`author`);