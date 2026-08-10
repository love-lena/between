import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const rooms = sqliteTable(
  "rooms",
  {
    roomId: text("room_id").primaryKey(),
    accessHash: text("access_hash").notNull(),
    ownerHash: text("owner_hash").notNull(),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [index("idx_rooms_expiry").on(table.expiresAt)],
);

export const groupProfiles = sqliteTable(
  "group_profiles",
  {
    roomId: text("room_id").notNull().references(() => rooms.roomId, { onDelete: "cascade" }),
    profileId: text("profile_id").notNull(),
    secretHash: text("secret_hash").notNull(),
    ciphertext: text("ciphertext").notNull(),
    iv: text("iv").notNull(),
    createdAt: integer("created_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roomId, table.profileId] }),
    index("idx_group_profiles_room_created").on(table.roomId, table.createdAt),
  ],
);

export const rateLimitBuckets = sqliteTable("rate_limit_buckets", {
  bucketKey: text("bucket_key").primaryKey(),
  count: integer("count").notNull(),
  expiresAt: integer("expires_at").notNull(),
}, (table) => [index("idx_rate_limit_expiry").on(table.expiresAt)]);
