import { sql } from "drizzle-orm";
import { index, integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

export const users = sqliteTable("users", {
  lineUserId: text("line_user_id").primaryKey(),
  displayName: text("display_name").notNull(),
  pictureUrl: text("picture_url"),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
  updatedAt: text("updated_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const allowedUsers = sqliteTable("allowed_users", {
  lineUserId: text("line_user_id").primaryKey(),
  label: text("label").notNull(),
  isActive: integer("is_active", { mode: "boolean" }).notNull().default(true),
  createdAt: text("created_at")
    .notNull()
    .default(sql`(datetime('now'))`),
});

export const floorPlans = sqliteTable(
  "floor_plans",
  {
    id: text("id").primaryKey(),
    ownerLineUserId: text("owner_line_user_id")
      .notNull()
      .references(() => users.lineUserId, { onDelete: "cascade" }),
    title: text("title").notNull(),
    shareToken: text("share_token").notNull(),
    /** デフォルトで共有有効 */
    isShared: integer("is_shared", { mode: "boolean" }).notNull().default(true),
    /** FloorPlanDocument の JSON 文字列 */
    planDataJson: text("plan_data_json").notNull(),
    createdAt: text("created_at")
      .notNull()
      .default(sql`(datetime('now'))`),
    updatedAt: text("updated_at")
      .notNull()
      .default(sql`(datetime('now'))`),
  },
  (table) => [
    index("idx_floor_plans_owner").on(table.ownerLineUserId),
    uniqueIndex("uq_floor_plans_share_token").on(table.shareToken),
  ],
);

export type UserRecord = typeof users.$inferSelect;
export type AllowedUserRecord = typeof allowedUsers.$inferSelect;
export type FloorPlanRecord = typeof floorPlans.$inferSelect;
export type NewFloorPlanRecord = typeof floorPlans.$inferInsert;
