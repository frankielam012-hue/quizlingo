DROP TABLE entries;
--> statement-breakpoint
DROP TABLE entry_details;
--> statement-breakpoint
CREATE TABLE profiles (
  owner_key TEXT PRIMARY KEY,
  nickname TEXT NOT NULL DEFAULT '',
  grade TEXT NOT NULL DEFAULT '',
  exam_system TEXT NOT NULL DEFAULT '',
  exam_date TEXT,
  target TEXT NOT NULL DEFAULT '',
  level INTEGER NOT NULL DEFAULT 2,
  daily_minutes INTEGER NOT NULL DEFAULT 15,
  explanation_lang TEXT NOT NULL DEFAULT 'mixed',
  weak_skills TEXT NOT NULL DEFAULT '[]',
  question_types TEXT NOT NULL DEFAULT '[]',
  onboarded INTEGER NOT NULL DEFAULT 0,
  xp INTEGER NOT NULL DEFAULT 0,
  streak_days INTEGER NOT NULL DEFAULT 0,
  last_active_date TEXT,
  created_at INTEGER NOT NULL,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE questions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  qkey TEXT NOT NULL UNIQUE,
  subject TEXT NOT NULL DEFAULT 'english',
  skill TEXT NOT NULL,
  qtype TEXT NOT NULL,
  level INTEGER NOT NULL DEFAULT 2,
  data TEXT NOT NULL,
  source TEXT NOT NULL DEFAULT 'ai',
  created_by TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE attempts (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  qkey TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'english',
  skill TEXT NOT NULL,
  qtype TEXT NOT NULL,
  correct INTEGER NOT NULL,
  user_answer TEXT NOT NULL DEFAULT '',
  mode TEXT NOT NULL DEFAULT 'commute',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE sessions (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  mode TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'english',
  total INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  xp INTEGER NOT NULL DEFAULT 0,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  local_date TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE mistakes (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  qkey TEXT NOT NULL,
  skill TEXT NOT NULL,
  wrong_count INTEGER NOT NULL DEFAULT 1,
  correct_streak INTEGER NOT NULL DEFAULT 0,
  due_date TEXT NOT NULL,
  mastered INTEGER NOT NULL DEFAULT 0,
  updated_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX mistakes_owner_qkey ON mistakes (owner_key, qkey);
--> statement-breakpoint
CREATE TABLE materials (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  owner_name TEXT NOT NULL DEFAULT '',
  kind TEXT NOT NULL DEFAULT 'note',
  title TEXT NOT NULL,
  body TEXT NOT NULL DEFAULT '',
  image_blob_key TEXT,
  shared INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE challenges (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  code TEXT NOT NULL UNIQUE,
  kind TEXT NOT NULL,
  title TEXT NOT NULL,
  subject TEXT NOT NULL DEFAULT 'english',
  qkeys TEXT NOT NULL,
  created_by_key TEXT NOT NULL,
  created_by_name TEXT NOT NULL DEFAULT '',
  local_date TEXT NOT NULL,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE challenge_entries (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  challenge_id INTEGER NOT NULL,
  player_key TEXT NOT NULL,
  player_name TEXT NOT NULL,
  score INTEGER NOT NULL,
  correct INTEGER NOT NULL,
  total INTEGER NOT NULL,
  duration_sec INTEGER NOT NULL DEFAULT 0,
  created_at INTEGER NOT NULL
);
--> statement-breakpoint
CREATE TABLE friends (
  id INTEGER PRIMARY KEY AUTOINCREMENT,
  owner_key TEXT NOT NULL,
  name TEXT NOT NULL,
  note TEXT NOT NULL DEFAULT '',
  created_at INTEGER NOT NULL
);
