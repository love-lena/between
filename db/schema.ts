import { index, integer, primaryKey, sqliteTable, text } from "drizzle-orm/sqlite-core";

export const groupProfiles = sqliteTable(
  "group_profiles",
  {
    roomId: text("room_id").notNull(),
    profileId: text("profile_id").notNull(),
    secretHash: text("secret_hash").notNull(),
    ciphertext: text("ciphertext").notNull(),
    iv: text("iv").notNull(),
    createdAt: integer("created_at").notNull(),
    expiresAt: integer("expires_at").notNull(),
  },
  (table) => [
    primaryKey({ columns: [table.roomId, table.profileId] }),
    index("idx_group_profiles_room_expiry").on(table.roomId, table.expiresAt),
  ],
);
