ALTER TABLE profiles ADD COLUMN coins INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN equipped_title TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN equipped_frame TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN equipped_background TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN equipped_mascot TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN equipped_effect TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN double_xp_sessions INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
ALTER TABLE profiles ADD COLUMN chest_pity INTEGER NOT NULL DEFAULT 0;
--> statement-breakpoint
CREATE TABLE inventory (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  item_id TEXT NOT NULL,
  qty INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX inventory_owner_item ON inventory (owner_key, item_id);
--> statement-breakpoint
CREATE TABLE unlocks (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  kind TEXT NOT NULL,
  ref_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX unlocks_owner_kind_ref ON unlocks (owner_key, kind, ref_id);
--> statement-breakpoint
CREATE TABLE mission_claims (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  local_date TEXT NOT NULL,
  mission_id TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX mission_claims_owner_date_mission ON mission_claims (owner_key, local_date, mission_id);
--> statement-breakpoint
CREATE TABLE chest_opens (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  local_date TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'daily',
  rarity TEXT NOT NULL,
  reward TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
ALTER TABLE attempts ADD COLUMN local_date TEXT NOT NULL DEFAULT '';
--> statement-breakpoint
ALTER TABLE challenge_entries ADD COLUMN local_date TEXT NOT NULL DEFAULT '';
