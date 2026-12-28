// Quizlingo schema. `subject` is a plain text column everywhere so new
// subjects can be added without a migration; v1 only ships English content.
// Every learner-owned row carries `owner_key`: "owner" for the space owner,
// the verified museId for a connected friend, "guest" for share-link guests.

import { integer, sqliteTable, text, uniqueIndex } from "drizzle-orm/sqlite-core";

const now = () => new Date();

export const profiles = sqliteTable("profiles", {
  ownerKey: text("owner_key").primaryKey(),
  nickname: text("nickname").notNull().default(""),
  grade: text("grade").notNull().default(""),
  examSystem: text("exam_system").notNull().default(""),
  examDate: text("exam_date"),
  target: text("target").notNull().default(""),
  level: integer("level").notNull().default(2),
  dailyMinutes: integer("daily_minutes").notNull().default(15),
  explanationLang: text("explanation_lang", { enum: ["en", "zh", "mixed"] })
    .notNull()
    .default("mixed"),
  weakSkills: text("weak_skills").notNull().default("[]"),
  questionTypes: text("question_types").notNull().default("[]"),
  onboarded: integer("onboarded").notNull().default(0),
  xp: integer("xp").notNull().default(0),
  // Game layer: coins are earned by playing only (never real money);
  // equipped cosmetics/titles are item/title ids from game.ts catalogs.
  coins: integer("coins").notNull().default(0),
  equippedTitle: text("equipped_title").notNull().default(""),
  equippedFrame: text("equipped_frame").notNull().default(""),
  equippedBackground: text("equipped_background").notNull().default(""),
  equippedMascot: text("equipped_mascot").notNull().default(""),
  equippedEffect: text("equipped_effect").notNull().default(""),
  doubleXpSessions: integer("double_xp_sessions").notNull().default(0),
  chestPity: integer("chest_pity").notNull().default(0),
  streakDays: integer("streak_days").notNull().default(0),
  lastActiveDate: text("last_active_date"),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

// Questions added at runtime (AI-generated, assistant-added, user-added).
// The built-in bank lives in code (bank.ts) so it travels with the template.
export const questions = sqliteTable("questions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  qkey: text("qkey").notNull().unique(),
  subject: text("subject").notNull().default("english"),
  skill: text("skill").notNull(),
  qtype: text("qtype").notNull(),
  level: integer("level").notNull().default(2),
  data: text("data").notNull(),
  source: text("source").notNull().default("ai"),
  createdBy: text("created_by").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

export const attempts = sqliteTable("attempts", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  qkey: text("qkey").notNull(),
  subject: text("subject").notNull().default("english"),
  skill: text("skill").notNull(),
  qtype: text("qtype").notNull(),
  correct: integer("correct").notNull(),
  userAnswer: text("user_answer").notNull().default(""),
  mode: text("mode").notNull().default("commute"),
  localDate: text("local_date").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

export const sessions = sqliteTable("sessions", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  mode: text("mode").notNull(),
  subject: text("subject").notNull().default("english"),
  total: integer("total").notNull(),
  correct: integer("correct").notNull(),
  xp: integer("xp").notNull().default(0),
  durationSec: integer("duration_sec").notNull().default(0),
  localDate: text("local_date").notNull(),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

// Spaced-review queue: a wrong answer lands here with a due date; two
// correct reviews in a row master it.
export const mistakes = sqliteTable(
  "mistakes",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerKey: text("owner_key").notNull(),
    qkey: text("qkey").notNull(),
    skill: text("skill").notNull(),
    wrongCount: integer("wrong_count").notNull().default(1),
    correctStreak: integer("correct_streak").notNull().default(0),
    dueDate: text("due_date").notNull(),
    mastered: integer("mastered").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [uniqueIndex("mistakes_owner_qkey").on(t.ownerKey, t.qkey)],
);

// The learner's private study database: notes, homework, tests, mistakes.
// `shared` opts a single item in to connected classmates.
export const materials = sqliteTable("materials", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  ownerName: text("owner_name").notNull().default(""),
  kind: text("kind").notNull().default("note"),
  title: text("title").notNull(),
  body: text("body").notNull().default(""),
  imageBlobKey: text("image_blob_key"),
  shared: integer("shared").notNull().default(0),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

// Social competition: every entrant answers the exact same question set.
export const challenges = sqliteTable("challenges", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  code: text("code").notNull().unique(),
  kind: text("kind", { enum: ["daily", "duel", "streak", "boss", "revenge", "ambush"] }).notNull(),
  title: text("title").notNull(),
  subject: text("subject").notNull().default("english"),
  qkeys: text("qkeys").notNull(),
  createdByKey: text("created_by_key").notNull(),
  createdByName: text("created_by_name").notNull().default(""),
  localDate: text("local_date").notNull(),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

export const challengeEntries = sqliteTable("challenge_entries", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  challengeId: integer("challenge_id").notNull(),
  playerKey: text("player_key").notNull(),
  playerName: text("player_name").notNull(),
  score: integer("score").notNull(),
  correct: integer("correct").notNull(),
  total: integer("total").notNull(),
  durationSec: integer("duration_sec").notNull().default(0),
  localDate: text("local_date").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

export const friends = sqliteTable("friends", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  name: text("name").notNull(),
  note: text("note").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});

// ---------- game layer ----------

// Backpack: consumables stack by quantity; cosmetics are qty 1.
export const inventory = sqliteTable(
  "inventory",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerKey: text("owner_key").notNull(),
    itemId: text("item_id").notNull(),
    qty: integer("qty").notNull().default(0),
    updatedAt: integer("updated_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [uniqueIndex("inventory_owner_item").on(t.ownerKey, t.itemId)],
);

// Earned titles, knowledge cards and badges (kind + catalog refId).
export const unlocks = sqliteTable(
  "unlocks",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerKey: text("owner_key").notNull(),
    kind: text("kind").notNull(),
    refId: text("ref_id").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [uniqueIndex("unlocks_owner_kind_ref").on(t.ownerKey, t.kind, t.refId)],
);

// Daily mission reward claims (progress itself is derived from attempts).
export const missionClaims = sqliteTable(
  "mission_claims",
  {
    id: integer("id").primaryKey({ autoIncrement: true }),
    ownerKey: text("owner_key").notNull(),
    localDate: text("local_date").notNull(),
    missionId: text("mission_id").notNull(),
    createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
  },
  (t) => [uniqueIndex("mission_claims_owner_date_mission").on(t.ownerKey, t.localDate, t.missionId)],
);

// Reward chest openings; source is "daily" (missions done) or "coins".
export const chestOpens = sqliteTable("chest_opens", {
  id: integer("id").primaryKey({ autoIncrement: true }),
  ownerKey: text("owner_key").notNull(),
  localDate: text("local_date").notNull(),
  source: text("source").notNull().default("daily"),
  rarity: text("rarity").notNull(),
  reward: text("reward").notNull().default(""),
  createdAt: integer("created_at", { mode: "timestamp_ms" }).notNull().$defaultFn(now),
});
