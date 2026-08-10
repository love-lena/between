CREATE TABLE `rate_limit_buckets` (
	`bucket_key` text PRIMARY KEY NOT NULL,
	`count` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_rate_limit_expiry` ON `rate_limit_buckets` (`expires_at`);--> statement-breakpoint
CREATE TABLE `rooms` (
	`room_id` text PRIMARY KEY NOT NULL,
	`access_hash` text NOT NULL,
	`owner_hash` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL
);
--> statement-breakpoint
CREATE INDEX `idx_rooms_expiry` ON `rooms` (`expires_at`);--> statement-breakpoint
DROP TABLE `group_profiles`;--> statement-breakpoint
CREATE TABLE `group_profiles` (
	`room_id` text NOT NULL,
	`profile_id` text NOT NULL,
	`secret_hash` text NOT NULL,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`created_at` integer NOT NULL,
	PRIMARY KEY(`room_id`, `profile_id`),
	FOREIGN KEY (`room_id`) REFERENCES `rooms`(`room_id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `idx_group_profiles_room_created` ON `group_profiles` (`room_id`,`created_at`);--> statement-breakpoint
PRAGMA optimize;
