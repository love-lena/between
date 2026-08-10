CREATE TABLE `group_profiles` (
	`room_id` text NOT NULL,
	`profile_id` text NOT NULL,
	`secret_hash` text NOT NULL,
	`ciphertext` text NOT NULL,
	`iv` text NOT NULL,
	`created_at` integer NOT NULL,
	`expires_at` integer NOT NULL,
	PRIMARY KEY(`room_id`, `profile_id`)
);
--> statement-breakpoint
CREATE INDEX `idx_group_profiles_room_expiry` ON `group_profiles` (`room_id`,`expires_at`);