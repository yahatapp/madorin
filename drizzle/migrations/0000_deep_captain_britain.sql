CREATE TABLE `allowed_users` (
	`line_user_id` text PRIMARY KEY NOT NULL,
	`label` text NOT NULL,
	`is_active` integer DEFAULT true NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL
);
--> statement-breakpoint
CREATE TABLE `floor_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`owner_line_user_id` text NOT NULL,
	`title` text NOT NULL,
	`share_token` text NOT NULL,
	`is_shared` integer DEFAULT true NOT NULL,
	`plan_data_json` text NOT NULL,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL,
	FOREIGN KEY (`owner_line_user_id`) REFERENCES `users`(`line_user_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_floor_plans_owner` ON `floor_plans` (`owner_line_user_id`);--> statement-breakpoint
CREATE UNIQUE INDEX `uq_floor_plans_share_token` ON `floor_plans` (`share_token`);--> statement-breakpoint
CREATE TABLE `users` (
	`line_user_id` text PRIMARY KEY NOT NULL,
	`display_name` text NOT NULL,
	`picture_url` text,
	`created_at` text DEFAULT (datetime('now')) NOT NULL,
	`updated_at` text DEFAULT (datetime('now')) NOT NULL
);
