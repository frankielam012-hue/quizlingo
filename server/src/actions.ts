// Quizlingo actions. One exported `Actions` map; the client imports its
// types from this file. Learner-owned data is keyed by the verified viewer
// (owner / connected friend's museId / guest), never by a client-supplied id,
// so friends who open the shared space get their own profile and progress
// while challenges and the leaderboard stay shared.

import { defineAction, z, type ActionsModule, type Ctx } from "@hatch/space-sdk";
import { and, desc, eq } from "drizzle-orm";
import * as schema from "./schema";
import { BUILTIN_BANK, SKILLS, SUBJECTS, type BankQuestion, type QType, type Skill } from "./bank";
import {
  BADGES, BOSS_QUESTION_COUNT, CARDS, CARD_EVERY, CHEST_COIN_PRICE, CHEST_ODDS, CHEST_PITY_LIMIT,
  ITEMS, LEGACY_BOSS_ZONE_BY_SKILL, TITLES, ZONES,
  accountLevel, activeEvents, dailyMissions, eventMultiplier, itemById, leagueTier,
  nextRankUnlock, rollChestRarity, simulateBossBattle, skillLevel, zoneById,
  type Metrics, type ZoneDef,
} from "./game";

// ---------- shared shapes ----------

const skillEnum = z.enum(["vocab", "grammar", "reading", "writing", "listening", "integrated"]);
const qtypeEnum = z.enum([
  "mcq", "fill", "cloze", "error", "matching", "ordering", "short", "writing", "listening",
]);

const questionSchema = z.object({
  key: z.string(),
  subject: z.string(),
  skill: z.string(),
  qtype: z.string(),
  level: z.number(),
  prompt: z.string(),
  passage: z.string().nullable(),
  audioKey: z.string().nullable(),
  transcript: z.string().nullable(),
  options: z.array(z.string()).nullable(),
  pairs: z.array(z.array(z.string())).nullable(),
  words: z.array(z.string()).nullable(),
  answer: z.string(),
  accept: z.array(z.string()).nullable(),
  keywords: z.array(z.string()).nullable(),
  explanationEn: z.string(),
  explanationZh: z.string(),
  source: z.string(),
});
type QuestionOut = z.infer<typeof questionSchema>;

function toOut(q: BankQuestion, source: string): QuestionOut {
  return {
    key: q.key,
    subject: q.subject,
    skill: q.skill,
    qtype: q.qtype,
    level: q.level,
    prompt: q.prompt,
    passage: q.passage ?? null,
    audioKey: q.audioKey ?? null,
    transcript: q.transcript ?? null,
    options: q.options ?? null,
    pairs: q.pairs ? q.pairs.map(([a, b]) => [a, b]) : null,
    words: q.words ?? null,
    answer: q.answer,
    accept: q.accept ?? null,
    keywords: q.keywords ?? null,
    explanationEn: q.explanationEn,
    explanationZh: q.explanationZh,
    source,
  };
}

const profileSchema = z.object({
  nickname: z.string(),
  grade: z.string(),
  examSystem: z.string(),
  examDate: z.string().nullable(),
  target: z.string(),
  level: z.number(),
  dailyMinutes: z.number(),
  explanationLang: z.string(),
  weakSkills: z.array(z.string()),
  questionTypes: z.array(z.string()),
  onboarded: z.boolean(),
  xp: z.number(),
  coins: z.number(),
  equippedTitle: z.string(),
  equippedFrame: z.string(),
  equippedBackground: z.string(),
  equippedMascot: z.string(),
  equippedEffect: z.string(),
  doubleXpSessions: z.number(),
  streakDays: z.number(),
  lastActiveDate: z.string().nullable(),
});

// ---------- helpers ----------

function viewerIdentity(ctx: Ctx): { key: string; name: string } {
  const v = ctx.viewer;
  if (!v) return { key: "owner", name: "" };
  if (v.source === "peer") return { key: v.museId, name: v.name ?? "" };
  if (v.source === "local") {
    if (v.onBehalfOf) return { key: v.onBehalfOf.museId, name: v.onBehalfOf.name ?? "" };
    return { key: "owner", name: "" };
  }
  return { key: "guest", name: "" };
}

function parseStringArray(raw: string): string[] {
  try {
    const v: unknown = JSON.parse(raw);
    return Array.isArray(v) ? v.filter((x): x is string => typeof x === "string") : [];
  } catch {
    return [];
  }
}

type ProfileRow = typeof schema.profiles.$inferSelect;

async function getOrCreateProfile(ctx: Ctx): Promise<ProfileRow> {
  const db = ctx.db<typeof schema>();
  const { key, name } = viewerIdentity(ctx);
  const existing = await db
    .select()
    .from(schema.profiles)
    .where(eq(schema.profiles.ownerKey, key))
    .limit(1);
  const found = existing[0];
  if (found) return found;
  const [created] = await db
    .insert(schema.profiles)
    .values({ ownerKey: key, nickname: name })
    .returning();
  if (!created) throw new Error("無法建立學習檔案，請再試一次。");
  return created;
}

function profileOut(p: ProfileRow): z.infer<typeof profileSchema> {
  return {
    nickname: p.nickname,
    grade: p.grade,
    examSystem: p.examSystem,
    examDate: p.examDate,
    target: p.target,
    level: p.level,
    dailyMinutes: p.dailyMinutes,
    explanationLang: p.explanationLang,
    weakSkills: parseStringArray(p.weakSkills),
    questionTypes: parseStringArray(p.questionTypes),
    onboarded: p.onboarded === 1,
    xp: p.xp,
    coins: p.coins,
    equippedTitle: p.equippedTitle,
    equippedFrame: p.equippedFrame,
    equippedBackground: p.equippedBackground,
    equippedMascot: p.equippedMascot,
    equippedEffect: p.equippedEffect,
    doubleXpSessions: p.doubleXpSessions,
    streakDays: p.streakDays,
    lastActiveDate: p.lastActiveDate,
  };
}

async function loadPool(ctx: Ctx): Promise<Map<string, { q: BankQuestion; source: string }>> {
  const pool = new Map<string, { q: BankQuestion; source: string }>();
  for (const q of BUILTIN_BANK) pool.set(q.key, { q, source: "builtin" });
  const rows = await ctx.db<typeof schema>().select().from(schema.questions);
  for (const row of rows) {
    try {
      const data = JSON.parse(row.data) as BankQuestion;
      if (data && typeof data.key === "string") pool.set(data.key, { q: data, source: row.source });
    } catch {
      // Skip a malformed stored question rather than breaking every session.
    }
  }
  return pool;
}

// Deterministic RNG so the daily set is the same all day for one learner,
// and the daily challenge set is identical for every entrant.
function seededRng(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function shuffled<T>(items: T[], rng: () => number): T[] {
  const arr = [...items];
  for (let i = arr.length - 1; i > 0; i--) {
    const j = Math.floor(rng() * (i + 1));
    const a = arr[i];
    const b = arr[j];
    if (a !== undefined && b !== undefined) {
      arr[i] = b;
      arr[j] = a;
    }
  }
  return arr;
}

function addDays(dateStr: string, days: number): string {
  const d = new Date(`${dateStr}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + days);
  return d.toISOString().slice(0, 10);
}

function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[.!?,;:'"]/g, "").replace(/\s+/g, " ");
}

function gradeAnswer(q: BankQuestion, userAnswer: string, writingScore?: number): boolean {
  switch (q.qtype) {
    case "mcq":
    case "cloze":
    case "error":
    case "listening":
      return userAnswer === q.answer;
    case "fill": {
      const candidates = [q.answer, ...(q.accept ?? [])].map(normalize);
      return candidates.includes(normalize(userAnswer));
    }
    case "ordering":
      return normalize(userAnswer) === normalize(q.answer);
    case "matching": {
      if (!q.pairs) return false;
      try {
        const given = JSON.parse(userAnswer) as Record<string, string>;
        return q.pairs.every(([left, right]) => given[left] === right);
      } catch {
        return false;
      }
    }
    case "short": {
      const text = userAnswer.toLowerCase();
      if (q.keywords && q.keywords.length > 0) {
        return q.keywords.some((k) => text.includes(k.toLowerCase()));
      }
      return text.trim().length >= 3;
    }
    case "writing": {
      if (writingScore !== undefined) return writingScore >= 6;
      return userAnswer.trim().split(/\s+/).filter(Boolean).length >= 40;
    }
    default:
      return false;
  }
}

interface PickOptions {
  count: number;
  seed: string;
  profile: ProfileRow;
  dueKeys: Set<string>;
  seenKeys: Set<string>;
  skillFocus?: string;
  objectiveOnly?: boolean;
  includeWriting?: boolean;
  skillAccuracy?: Map<string, number>;
}

function pickQuestions(pool: Map<string, { q: BankQuestion; source: string }>, opts: PickOptions): BankQuestion[] {
  const rng = seededRng(opts.seed);
  const weak = new Set(parseStringArray(opts.profile.weakSkills));
  const preferred = new Set(parseStringArray(opts.profile.questionTypes));
  let candidates = [...pool.values()].map((e) => e.q).filter((q) => q.subject === "english");
  if (opts.skillFocus) candidates = candidates.filter((q) => q.skill === opts.skillFocus);
  if (opts.objectiveOnly) {
    candidates = candidates.filter((q) => q.qtype !== "writing" && q.qtype !== "short");
  }
  if (!opts.includeWriting) candidates = candidates.filter((q) => q.qtype !== "writing");

  const scored = candidates.map((q) => {
    let score = rng();
    if (opts.dueKeys.has(q.key)) score += 3;
    if (weak.has(q.skill)) score += 0.7;
    if (!opts.seenKeys.has(q.key)) score += 0.35;
    // Flow difficulty: strong skills get stretch questions, weak skills
    // get confidence-building ones around the learner's level.
    const acc = opts.skillAccuracy?.get(q.skill);
    const targetLevel =
      acc === undefined ? opts.profile.level : acc >= 80 ? Math.min(3, opts.profile.level + 1)
      : acc < 45 ? Math.max(1, opts.profile.level - 1) : opts.profile.level;
    if (q.level === targetLevel) score += 0.3;
    else if (Math.abs(q.level - targetLevel) > 1) score -= 0.4;
    if (preferred.has(q.qtype)) score += 0.2;
    return { q, score };
  });
  scored.sort((a, b) => b.score - a.score);

  const picked: BankQuestion[] = [];
  const perSkill = new Map<string, number>();
  const skillCap = Math.max(3, Math.ceil(opts.count / 2.5));
  let listening = 0;
  let writing = 0;
  for (const { q } of scored) {
    if (picked.length >= opts.count) break;
    if ((perSkill.get(q.skill) ?? 0) >= skillCap && !opts.skillFocus) continue;
    if (q.qtype === "listening" && listening >= 2) continue;
    if (q.qtype === "writing" && writing >= 1) continue;
    picked.push(q);
    perSkill.set(q.skill, (perSkill.get(q.skill) ?? 0) + 1);
    if (q.qtype === "listening") listening++;
    if (q.qtype === "writing") writing++;
  }
  // Top up if caps starved the set.
  if (picked.length < opts.count) {
    for (const { q } of scored) {
      if (picked.length >= opts.count) break;
      if (!picked.some((p) => p.key === q.key)) picked.push(q);
    }
  }
  return picked;
}

async function learnerContext(ctx: Ctx, ownerKey: string, localDate: string) {
  const db = ctx.db<typeof schema>();
  const mistakeRows = await db
    .select()
    .from(schema.mistakes)
    .where(eq(schema.mistakes.ownerKey, ownerKey));
  const dueKeys = new Set(
    mistakeRows.filter((m) => m.mastered === 0 && m.dueDate <= localDate).map((m) => m.qkey),
  );
  const attemptRows = await db
    .select({ qkey: schema.attempts.qkey })
    .from(schema.attempts)
    .where(eq(schema.attempts.ownerKey, ownerKey));
  const seenKeys = new Set(attemptRows.map((a) => a.qkey));
  const fullAttempts = await db
    .select()
    .from(schema.attempts)
    .where(eq(schema.attempts.ownerKey, ownerKey));
  const skillAccuracy = new Map<string, number>();
  for (const { id } of SKILLS) {
    const rows = fullAttempts.filter((a) => a.skill === id);
    if (rows.length >= 5) {
      skillAccuracy.set(id, Math.round((rows.filter((a) => a.correct === 1).length / rows.length) * 100));
    }
  }
  return { mistakeRows, dueKeys, seenKeys, skillAccuracy };
}

// ---------- game layer helpers ----------

async function grantItem(ctx: Ctx, ownerKey: string, itemId: string, qty: number): Promise<void> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.inventory)
    .where(and(eq(schema.inventory.ownerKey, ownerKey), eq(schema.inventory.itemId, itemId)))
    .limit(1);
  const row = rows[0];
  if (row) {
    await db
      .update(schema.inventory)
      .set({ qty: row.qty + qty, updatedAt: new Date() })
      .where(eq(schema.inventory.id, row.id));
  } else {
    await db.insert(schema.inventory).values({ ownerKey, itemId, qty });
  }
}

async function itemQty(ctx: Ctx, ownerKey: string, itemId: string): Promise<number> {
  const rows = await ctx.db<typeof schema>()
    .select()
    .from(schema.inventory)
    .where(and(eq(schema.inventory.ownerKey, ownerKey), eq(schema.inventory.itemId, itemId)))
    .limit(1);
  return rows[0]?.qty ?? 0;
}

async function consumeItem(ctx: Ctx, ownerKey: string, itemId: string, qty = 1): Promise<boolean> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.inventory)
    .where(and(eq(schema.inventory.ownerKey, ownerKey), eq(schema.inventory.itemId, itemId)))
    .limit(1);
  const row = rows[0];
  if (!row || row.qty < qty) return false;
  await db
    .update(schema.inventory)
    .set({ qty: row.qty - qty, updatedAt: new Date() })
    .where(eq(schema.inventory.id, row.id));
  return true;
}

/** One-time starter pack so every new learner can try the items. */
async function ensureStarterPack(ctx: Ctx, ownerKey: string): Promise<void> {
  const db = ctx.db<typeof schema>();
  const rows = await db
    .select()
    .from(schema.unlocks)
    .where(
      and(
        eq(schema.unlocks.ownerKey, ownerKey),
        eq(schema.unlocks.kind, "starter"),
        eq(schema.unlocks.refId, "pack"),
      ),
    )
    .limit(1);
  if (rows[0]) return;
  await db.insert(schema.unlocks).values({ ownerKey, kind: "starter", refId: "pack" });
  await grantItem(ctx, ownerKey, "streak_shield", 2);
  await grantItem(ctx, ownerKey, "double_xp", 1);
  await grantItem(ctx, ownerKey, "hint_scroll", 3);
  await grantItem(ctx, ownerKey, "revive_card", 1);
  await grantItem(ctx, ownerKey, "challenge_ticket", 2);
}

interface BossProgress {
  cleared: boolean;
  stars: number;
}

/**
 * Boss clears/stars per chapter, merging legacy six-zone sessions
 * (note = skill, cleared at >=70%) with new unlock rows
 * (boss-clear / boss-stars), so old progress is never reset.
 */
function bossProgressFrom(
  sessionRows: { mode: string; total: number; correct: number; note: string }[],
  unlockRows: { kind: string; refId: string }[],
): Map<string, BossProgress> {
  const map = new Map<string, BossProgress>();
  const bump = (zoneId: string, stars: number) => {
    const cur = map.get(zoneId) ?? { cleared: false, stars: 0 };
    cur.cleared = true;
    cur.stars = Math.max(cur.stars, stars);
    map.set(zoneId, cur);
  };
  for (const s of sessionRows) {
    if (s.mode !== "boss" || s.total <= 0) continue;
    const ratio = s.correct / s.total;
    const legacyZone = LEGACY_BOSS_ZONE_BY_SKILL[s.note];
    if (legacyZone && ratio >= 0.7) {
      bump(legacyZone, ratio >= 0.9 ? 3 : ratio >= 0.8 ? 2 : 1);
    }
  }
  for (const u of unlockRows) {
    if (u.kind === "boss-clear" && zoneById(u.refId)) bump(u.refId, 1);
    if (u.kind === "boss-stars") {
      const [zoneId = "", starsRaw = "0"] = u.refId.split(":");
      if (zoneById(zoneId)) bump(zoneId, Math.min(3, Number(starsRaw) || 0));
    }
  }
  return map;
}

const LEGACY_ZONE_ORDER = ["forest", "castle", "harbor", "radio", "workshop", "tower"];

/**
 * A chapter unlocks by clearing the previous chapter's boss. The
 * original six zones also keep their legacy unlock (previous skill's
 * first stage target) so nobody loses access they already had.
 */
function zoneUnlocked(
  zone: ZoneDef,
  skillCorrect: Record<string, number>,
  bossMap: Map<string, BossProgress>,
): boolean {
  if (zone.chapter === 1) return true;
  if (bossMap.get(zone.id)?.cleared) return true;
  const prev = ZONES[zone.chapter - 2];
  if (prev && bossMap.get(prev.id)?.cleared) return true;
  const legacyIdx = LEGACY_ZONE_ORDER.indexOf(zone.id);
  if (legacyIdx > 0) {
    const prevLegacy = zoneById(LEGACY_ZONE_ORDER[legacyIdx - 1] ?? "");
    if (prevLegacy && (skillCorrect[prevLegacy.skill] ?? 0) >= (prevLegacy.stageTargets[0] ?? 0)) {
      return true;
    }
  }
  return false;
}

async function loadMetrics(ctx: Ctx, profile: ProfileRow): Promise<Metrics> {
  const db = ctx.db<typeof schema>();
  const ownerKey = profile.ownerKey;
  const attemptRows = await db.select().from(schema.attempts).where(eq(schema.attempts.ownerKey, ownerKey));
  const sessionRows = await db.select().from(schema.sessions).where(eq(schema.sessions.ownerKey, ownerKey));
  const mistakeRows = await db.select().from(schema.mistakes).where(eq(schema.mistakes.ownerKey, ownerKey));
  const unlockRows = await db.select().from(schema.unlocks).where(eq(schema.unlocks.ownerKey, ownerKey));
  const myEntries = await db
    .select()
    .from(schema.challengeEntries)
    .where(eq(schema.challengeEntries.playerKey, ownerKey));
  const allEntries = await db.select().from(schema.challengeEntries);
  const bestByChallenge = new Map<number, number>();
  for (const e of allEntries) {
    bestByChallenge.set(e.challengeId, Math.max(bestByChallenge.get(e.challengeId) ?? 0, e.score));
  }
  const winChallenges = new Set(
    myEntries
      .filter((e) => e.score > 0 && e.score >= (bestByChallenge.get(e.challengeId) ?? 0))
      .map((e) => e.challengeId),
  );
  const skillCorrect: Record<string, number> = {};
  for (const a of attemptRows) {
    if (a.correct === 1) skillCorrect[a.skill] = (skillCorrect[a.skill] ?? 0) + 1;
  }
  const totalCorrect = attemptRows.filter((a) => a.correct === 1).length;
  const bossClears = [...bossProgressFrom(sessionRows, unlockRows).values()].filter(
    (b) => b.cleared,
  ).length;
  return {
    totalCorrect,
    totalAnswered: attemptRows.length,
    accuracy: attemptRows.length ? Math.round((totalCorrect / attemptRows.length) * 100) : 0,
    streakDays: profile.streakDays,
    sessions: sessionRows.length,
    commuteSessions: sessionRows.filter((s) => s.mode === "commute").length,
    masteredMistakes: mistakeRows.filter((m) => m.mastered === 1).length,
    challengeEntries: myEntries.length,
    challengeWins: winChallenges.size,
    perfectSessions: sessionRows.filter((s) => s.total >= 5 && s.correct === s.total).length,
    skillCorrect,
    accountLevel: accountLevel(profile.xp).level,
    cardsOwned: unlockRows.filter((u) => u.kind === "card").length,
    bossClears,
  };
}

const unlockOutSchema = z.object({
  kind: z.string(), refId: z.string(), zh: z.string(), rarity: z.string(),
});
type UnlockOut = z.infer<typeof unlockOutSchema>;

/** Evaluate titles/cards/badges against current metrics; persist new ones. */
async function evaluateUnlocks(
  ctx: Ctx,
  profile: ProfileRow,
): Promise<{ metrics: Metrics; newUnlocks: UnlockOut[] }> {
  const db = ctx.db<typeof schema>();
  const ownerKey = profile.ownerKey;
  await ensureStarterPack(ctx, ownerKey);
  const metrics = await loadMetrics(ctx, profile);
  const existing = await db.select().from(schema.unlocks).where(eq(schema.unlocks.ownerKey, ownerKey));
  const owned = new Set(existing.map((u) => `${u.kind}:${u.refId}`));
  const newUnlocks: UnlockOut[] = [];

  const award = async (kind: string, refId: string, zh: string, rarity: string) => {
    if (owned.has(`${kind}:${refId}`)) return;
    await db.insert(schema.unlocks).values({ ownerKey, kind, refId });
    owned.add(`${kind}:${refId}`);
    newUnlocks.push({ kind, refId, zh, rarity });
  };

  for (const title of TITLES) {
    if (title.metric(metrics) >= title.target) {
      await award("title", title.id, `稱號「${title.zh}」`, title.rarity);
    }
  }
  for (const card of CARDS) {
    const indexInSet = Number(card.id.split("-").pop() ?? "1");
    const earned = Math.floor((metrics.skillCorrect[card.skill] ?? 0) / CARD_EVERY);
    if (earned >= indexInSet) await award("card", card.id, `知識卡「${card.zh}」`, card.rarity);
  }
  for (const badge of BADGES) {
    if ((metrics.skillCorrect.grammar ?? 0) >= badge.target) {
      await award("badge", badge.id, `徽章「${badge.zh}」`, "rare");
    }
  }
  if (newUnlocks.some((u) => u.kind === "card")) {
    metrics.cardsOwned = [...owned].filter((k) => k.startsWith("card:")).length;
  }
  return { metrics, newUnlocks };
}

function weekStart(localDate: string): string {
  const d = new Date(`${localDate}T00:00:00Z`);
  const dow = (d.getUTCDay() + 6) % 7; // Monday = 0
  return addDays(localDate, -dow);
}

async function missionProgress(
  ctx: Ctx,
  profile: ProfileRow,
  localDate: string,
): Promise<{ id: string; zh: string; target: number; progress: number; rewardCoins: number; done: boolean; claimed: boolean }[]> {
  const db = ctx.db<typeof schema>();
  const ownerKey = profile.ownerKey;
  const missions = dailyMissions(ownerKey, localDate, parseStringArray(profile.weakSkills));
  const todayAttempts = (
    await db.select().from(schema.attempts).where(eq(schema.attempts.ownerKey, ownerKey))
  )
    .filter((a) => a.localDate === localDate)
    .sort((a, b) => a.id - b.id);
  const todaySessions = (
    await db.select().from(schema.sessions).where(eq(schema.sessions.ownerKey, ownerKey))
  ).filter((s) => s.localDate === localDate);
  const todayEntries = (
    await db.select().from(schema.challengeEntries).where(eq(schema.challengeEntries.playerKey, ownerKey))
  ).filter((e) => e.localDate === localDate);
  const claims = await db
    .select()
    .from(schema.missionClaims)
    .where(and(eq(schema.missionClaims.ownerKey, ownerKey), eq(schema.missionClaims.localDate, localDate)));
  const claimedIds = new Set(claims.map((c) => c.missionId));

  let combo = 0;
  let bestCombo = 0;
  for (const a of todayAttempts) {
    combo = a.correct === 1 ? combo + 1 : 0;
    bestCombo = Math.max(bestCombo, combo);
  }

  return missions.map((m) => {
    let progress = 0;
    switch (m.metric) {
      case "correct":
        progress = todayAttempts.filter((a) => a.correct === 1).length;
        break;
      case "answered":
        progress = todayAttempts.length;
        break;
      case "reviewFixed":
        progress = todayAttempts.filter((a) => a.mode === "review" && a.correct === 1).length;
        break;
      case "listening":
        progress = todayAttempts.filter((a) => a.qtype === "listening").length;
        break;
      case "challenge":
        progress = todayEntries.length;
        break;
      case "combo":
        progress = bestCombo;
        break;
      case "skillCorrect":
        progress = todayAttempts.filter((a) => a.skill === m.skill && a.correct === 1).length;
        break;
      case "sessions":
        progress = todaySessions.length;
        break;
    }
    return {
      id: m.id,
      zh: m.zh,
      target: m.target,
      progress: Math.min(progress, m.target),
      rewardCoins: m.rewardCoins,
      done: progress >= m.target,
      claimed: claimedIds.has(m.id),
    };
  });
}

const gameSchema = z.object({
  coins: z.number(),
  account: z.object({
    level: z.number(), rank: z.string(), xpIntoLevel: z.number(),
    xpForNext: z.number(), progressPct: z.number(), nextUnlock: z.string().nullable(),
  }),
  skillLevels: z.array(
    z.object({
      skill: z.string(), level: z.number(), xp: z.number(),
      xpIntoLevel: z.number(), xpForNext: z.number(), progressPct: z.number(),
    }),
  ),
  league: z.object({
    tierId: z.string(), tierZh: z.string(), weeklyXp: z.number(),
    nextZh: z.string().nullable(), xpToNext: z.number(),
    standings: z.array(
      z.object({ playerName: z.string(), titleZh: z.string(), weeklyXp: z.number(), tierZh: z.string(), isSelf: z.boolean() }),
    ),
  }),
  titles: z.array(
    z.object({
      id: z.string(), zh: z.string(), rarity: z.string(), how: z.string(),
      progress: z.number(), target: z.number(), owned: z.boolean(), equipped: z.boolean(),
    }),
  ),
  items: z.array(
    z.object({
      id: z.string(), zh: z.string(), kind: z.string(), rarity: z.string(),
      desc: z.string(), price: z.number(), icon: z.string(), qty: z.number(), equipped: z.boolean(),
    }),
  ),
  missions: z.array(
    z.object({
      id: z.string(), zh: z.string(), target: z.number(), progress: z.number(),
      rewardCoins: z.number(), done: z.boolean(), claimed: z.boolean(),
    }),
  ),
  chest: z.object({
    dailyAvailable: z.boolean(),
    dailyOpened: z.boolean(),
    coinPrice: z.number(),
    pity: z.number(),
    pityLimit: z.number(),
    odds: z.array(z.object({ rarity: z.string(), pct: z.number(), zh: z.string() })),
  }),
  events: z.array(
    z.object({ id: z.string(), zh: z.string(), desc: z.string(), xpMultiplier: z.number(), skill: z.string().nullable() }),
  ),
  zones: z.array(
    z.object({
      id: z.string(), chapter: z.number(), skill: z.string(), zh: z.string(), bossZh: z.string(),
      bossPersonality: z.string(), bossHp: z.number(), weaknessZh: z.string(),
      desc: z.string(), icon: z.string(), stage: z.number(), stageTarget: z.number(),
      skillCorrect: z.number(), bossCleared: z.boolean(), stars: z.number(),
      unlocked: z.boolean(), unlockHint: z.string(), rewardCoins: z.number(),
    }),
  ),
  cards: z.array(
    z.object({
      id: z.string(), skill: z.string(), zh: z.string(), en: z.string(),
      fact: z.string(), rarity: z.string(), owned: z.boolean(),
    }),
  ),
  badges: z.array(
    z.object({ id: z.string(), zh: z.string(), target: z.number(), progress: z.number(), owned: z.boolean() }),
  ),
  collectionPct: z.number(),
  newUnlocks: z.array(unlockOutSchema),
});

async function buildGameState(ctx: Ctx, profile: ProfileRow, localDate: string) {
  const db = ctx.db<typeof schema>();
  const ownerKey = profile.ownerKey;
  const { metrics, newUnlocks } = await evaluateUnlocks(ctx, profile);
  const fresh = await getOrCreateProfile(ctx);
  const unlockRows = await db.select().from(schema.unlocks).where(eq(schema.unlocks.ownerKey, ownerKey));
  const ownedSet = new Set(unlockRows.map((u) => `${u.kind}:${u.refId}`));
  const invRows = await db.select().from(schema.inventory).where(eq(schema.inventory.ownerKey, ownerKey));
  const qtyById = new Map(invRows.map((r) => [r.itemId, r.qty]));

  // Skill XP from correct answers weighted by question difficulty.
  const pool = await loadPool(ctx);
  const attemptRows = await db.select().from(schema.attempts).where(eq(schema.attempts.ownerKey, ownerKey));
  const skillXp: Record<string, number> = {};
  for (const a of attemptRows) {
    if (a.correct !== 1) continue;
    const level = pool.get(a.qkey)?.q.level ?? 2;
    skillXp[a.skill] = (skillXp[a.skill] ?? 0) + 8 + level * 2;
  }
  const skillLevels = SKILLS.map(({ id }) => {
    const info = skillLevel(skillXp[id] ?? 0);
    return {
      skill: id, level: info.level, xp: skillXp[id] ?? 0,
      xpIntoLevel: info.xpIntoLevel, xpForNext: info.xpForNext, progressPct: info.progressPct,
    };
  });

  // Weekly league standings across everyone in the space.
  const start = weekStart(localDate);
  const end = addDays(start, 6);
  const weekSessions = (await db.select().from(schema.sessions)).filter(
    (s) => s.localDate >= start && s.localDate <= end,
  );
  const xpByOwner = new Map<string, number>();
  for (const s of weekSessions) xpByOwner.set(s.ownerKey, (xpByOwner.get(s.ownerKey) ?? 0) + s.xp);
  const allProfiles = await db.select().from(schema.profiles);
  const titleZhOf = (p: ProfileRow) => TITLES.find((t) => t.id === p.equippedTitle)?.zh ?? "";
  const standings = allProfiles
    .filter((p) => p.onboarded === 1 || p.ownerKey === ownerKey)
    .map((p) => {
      const weeklyXp = xpByOwner.get(p.ownerKey) ?? 0;
      return {
        playerName: p.nickname || "學習者",
        titleZh: titleZhOf(p),
        weeklyXp,
        tierZh: leagueTier(weeklyXp).zh,
        isSelf: p.ownerKey === ownerKey,
      };
    })
    .sort((a, b) => b.weeklyXp - a.weeklyXp)
    .slice(0, 10);
  const myWeeklyXp = xpByOwner.get(ownerKey) ?? 0;
  const tier = leagueTier(myWeeklyXp);

  const missions = await missionProgress(ctx, fresh, localDate);
  const chestRows = await db
    .select()
    .from(schema.chestOpens)
    .where(and(eq(schema.chestOpens.ownerKey, ownerKey), eq(schema.chestOpens.localDate, localDate)));
  const dailyOpened = chestRows.some((c) => c.source === "daily");

  const sessionRows = await db.select().from(schema.sessions).where(eq(schema.sessions.ownerKey, ownerKey));
  const bossMap = bossProgressFrom(sessionRows, unlockRows);
  const zones = ZONES.map((zone) => {
    const correct = metrics.skillCorrect[zone.skill] ?? 0;
    const stage = zone.stageTargets.filter((t) => correct >= t).length;
    const prev = ZONES[zone.chapter - 2];
    const unlocked = zoneUnlocked(zone, metrics.skillCorrect, bossMap);
    const progress = bossMap.get(zone.id);
    return {
      id: zone.id, chapter: zone.chapter, skill: zone.skill, zh: zone.zh, bossZh: zone.bossZh,
      bossPersonality: zone.bossPersonality, bossHp: zone.bossHp,
      weaknessZh:
        zone.chapter === 12
          ? "全技能"
          : (SKILLS.find((s) => s.id === zone.skill)?.zh ?? zone.skill),
      desc: zone.desc, icon: zone.icon, stage,
      stageTarget: zone.stageTargets[Math.min(stage, zone.stageTargets.length - 1)] ?? 0,
      skillCorrect: correct,
      bossCleared: progress?.cleared ?? false,
      stars: progress?.stars ?? 0,
      unlocked,
      unlockHint:
        unlocked || !prev
          ? ""
          : `擊敗第 ${prev.chapter} 章 Boss「${prev.bossZh}」解鎖`,
      rewardCoins: zone.rewardCoins,
    };
  });

  const equippedByKind: Record<string, string> = {
    frame: fresh.equippedFrame,
    background: fresh.equippedBackground,
    mascot: fresh.equippedMascot,
    effect: fresh.equippedEffect,
  };
  const account = accountLevel(fresh.xp);
  const cardsOwned = CARDS.filter((c) => ownedSet.has(`card:${c.id}`)).length;

  return {
    coins: fresh.coins,
    account: { ...account, nextUnlock: nextRankUnlock(account.level) },
    skillLevels,
    league: {
      tierId: tier.id, tierZh: tier.zh, weeklyXp: myWeeklyXp,
      nextZh: tier.nextZh, xpToNext: tier.xpToNext, standings,
    },
    titles: TITLES.map((t) => ({
      id: t.id, zh: t.zh, rarity: t.rarity, how: t.how,
      progress: Math.min(t.metric(metrics), t.target), target: t.target,
      owned: ownedSet.has(`title:${t.id}`),
      equipped: fresh.equippedTitle === t.id,
    })),
    items: ITEMS.map((item) => ({
      id: item.id, zh: item.zh, kind: item.kind, rarity: item.rarity, desc: item.desc,
      price: item.price, icon: item.icon, qty: qtyById.get(item.id) ?? 0,
      equipped: equippedByKind[item.kind] === item.id,
    })),
    missions,
    chest: {
      dailyAvailable: missions.every((m) => m.done) && !dailyOpened,
      dailyOpened,
      coinPrice: CHEST_COIN_PRICE,
      pity: fresh.chestPity,
      pityLimit: CHEST_PITY_LIMIT,
      odds: CHEST_ODDS.map((o) => ({ rarity: o.rarity, pct: o.pct, zh: o.zh })),
    },
    events: activeEvents(localDate, fresh.examDate).map((e) => ({
      id: e.id, zh: e.zh, desc: e.desc, xpMultiplier: e.xpMultiplier, skill: e.skill ?? null,
    })),
    zones,
    cards: CARDS.map((c) => ({
      id: c.id, skill: c.skill, zh: c.zh, en: c.en, fact: c.fact,
      rarity: c.rarity, owned: ownedSet.has(`card:${c.id}`),
    })),
    badges: BADGES.map((b) => ({
      id: b.id, zh: b.zh, target: b.target,
      progress: Math.min(metrics.skillCorrect.grammar ?? 0, b.target),
      owned: ownedSet.has(`badge:${b.id}`),
    })),
    collectionPct: Math.round((cardsOwned / CARDS.length) * 100),
    newUnlocks,
  };
}

const gameSummarySchema = z.object({
  coinsEarned: z.number(),
  levelBefore: z.number(),
  levelAfter: z.number(),
  rankAfter: z.string(),
  shieldUsed: z.boolean(),
  doubleXpUsed: z.boolean(),
  newUnlocks: z.array(unlockOutSchema),
  boss: z
    .object({
      zoneId: z.string(), bossZh: z.string(), won: z.boolean(), stars: z.number(),
      damageDealt: z.number(), bossHp: z.number(), heartsLeft: z.number(),
      rewardZh: z.array(z.string()),
    })
    .nullable(),
});

/** Record graded answers: attempts, mistake queue, session, XP, coins,
 *  streak (shield-protected, never punitively zeroed) and unlocks.
 *  XP rewards correct answers by difficulty, first-time correctness and
 *  fixing old mistakes; events and double-XP cards multiply it. */
async function recordSession(
  ctx: Ctx,
  args: {
    mode: string;
    localDate: string;
    durationSec: number;
    note?: string;
    graded: { q: BankQuestion; userAnswer: string; correct: boolean }[];
    bonusXp?: number;
    hintQkeys?: string[];
  },
): Promise<{
  xpEarned: number;
  streakDays: number;
  coinsEarned: number;
  levelBefore: number;
  levelAfter: number;
  rankAfter: string;
  shieldUsed: boolean;
  doubleXpUsed: boolean;
  newUnlocks: UnlockOut[];
}> {
  const db = ctx.db<typeof schema>();
  const profile = await getOrCreateProfile(ctx);
  const ownerKey = profile.ownerKey;
  const correctCount = args.graded.filter((g) => g.correct).length;

  // Pre-state for first-time / mistake-fix bonuses.
  const priorAttempts = await db
    .select({ qkey: schema.attempts.qkey, correct: schema.attempts.correct })
    .from(schema.attempts)
    .where(eq(schema.attempts.ownerKey, ownerKey));
  const everCorrect = new Set(priorAttempts.filter((a) => a.correct === 1).map((a) => a.qkey));
  const mistakeRowsBefore = await db
    .select()
    .from(schema.mistakes)
    .where(eq(schema.mistakes.ownerKey, ownerKey));
  const unmasteredKeys = new Set(
    mistakeRowsBefore.filter((m) => m.mastered === 0).map((m) => m.qkey),
  );
  const events = activeEvents(args.localDate, profile.examDate);
  const hintSet = new Set(args.hintQkeys ?? []);

  let xpEarned = 0;
  for (const g of args.graded) {
    if (g.correct) {
      let xp = 8 + g.q.level * 2; // difficulty-weighted
      if (!everCorrect.has(g.q.key)) xp += 5; // first time correct
      if (unmasteredKeys.has(g.q.key)) xp += 8; // fixing an old mistake
      xp = Math.round(xp * eventMultiplier(events, g.q.skill));
      if (hintSet.has(g.q.key)) xp = Math.ceil(xp / 2);
      xpEarned += xp;
    } else {
      xpEarned += 2; // effort XP — wrong answers never punish
    }
  }
  if (args.graded.length >= 8) xpEarned += 15; // finishing a full set
  xpEarned += args.bonusXp ?? 0;

  const doubleXpUsed = profile.doubleXpSessions > 0 && args.mode !== "placement";
  if (doubleXpUsed) xpEarned *= 2;

  const perfect = args.graded.length >= 5 && correctCount === args.graded.length;
  const coinsEarned = correctCount * 2 + (args.graded.length >= 8 ? 10 : 0) + (perfect ? 20 : 0);

  for (const g of args.graded) {
    await db.insert(schema.attempts).values({
      ownerKey,
      qkey: g.q.key,
      subject: g.q.subject,
      skill: g.q.skill,
      qtype: g.q.qtype,
      correct: g.correct ? 1 : 0,
      userAnswer: g.userAnswer.slice(0, 4000),
      mode: args.mode,
      localDate: args.localDate,
    });
    const existing = await db
      .select()
      .from(schema.mistakes)
      .where(and(eq(schema.mistakes.ownerKey, ownerKey), eq(schema.mistakes.qkey, g.q.key)))
      .limit(1);
    const row = existing[0];
    if (!g.correct) {
      if (row) {
        await db
          .update(schema.mistakes)
          .set({
            wrongCount: row.wrongCount + 1,
            correctStreak: 0,
            dueDate: addDays(args.localDate, 1),
            mastered: 0,
            updatedAt: new Date(),
          })
          .where(eq(schema.mistakes.id, row.id));
      } else {
        await db.insert(schema.mistakes).values({
          ownerKey,
          qkey: g.q.key,
          skill: g.q.skill,
          wrongCount: 1,
          correctStreak: 0,
          dueDate: addDays(args.localDate, 1),
          mastered: 0,
        });
      }
    } else if (row && row.mastered === 0) {
      const streak = row.correctStreak + 1;
      await db
        .update(schema.mistakes)
        .set({
          correctStreak: streak,
          mastered: streak >= 2 ? 1 : 0,
          dueDate: addDays(args.localDate, streak >= 2 ? 30 : 3),
          updatedAt: new Date(),
        })
        .where(eq(schema.mistakes.id, row.id));
    }
  }

  await db.insert(schema.sessions).values({
    ownerKey,
    mode: args.mode,
    subject: "english",
    total: args.graded.length,
    correct: correctCount,
    xp: xpEarned,
    durationSec: args.durationSec,
    localDate: args.localDate,
    note: args.note ?? "",
  });

  // Streak: shields cover missed days; without one the streak pauses
  // instead of being wiped — no punitive resets for students.
  let streakDays = profile.streakDays;
  let shieldUsed = false;
  if (!profile.lastActiveDate) {
    streakDays = 1;
  } else if (profile.lastActiveDate === args.localDate) {
    streakDays = Math.max(1, streakDays);
  } else {
    const gap = Math.round(
      (new Date(`${args.localDate}T00:00:00Z`).getTime() -
        new Date(`${profile.lastActiveDate}T00:00:00Z`).getTime()) /
        86400000,
    );
    if (gap === 1) {
      streakDays = streakDays + 1;
    } else if (gap > 1) {
      const missed = gap - 1;
      let covered = 0;
      while (covered < missed && (await consumeItem(ctx, ownerKey, "streak_shield"))) {
        covered++;
        shieldUsed = true;
      }
      streakDays = covered >= missed ? streakDays + gap : Math.max(1, streakDays) + 1;
    }
  }

  const levelBefore = accountLevel(profile.xp).level;
  await db
    .update(schema.profiles)
    .set({
      xp: profile.xp + xpEarned,
      coins: profile.coins + coinsEarned,
      doubleXpSessions: doubleXpUsed ? profile.doubleXpSessions - 1 : profile.doubleXpSessions,
      streakDays,
      lastActiveDate: args.localDate,
      updatedAt: new Date(),
    })
    .where(eq(schema.profiles.ownerKey, ownerKey));

  const updated = await getOrCreateProfile(ctx);
  const after = accountLevel(updated.xp);
  const { newUnlocks } = await evaluateUnlocks(ctx, updated);
  return {
    xpEarned,
    streakDays,
    coinsEarned,
    levelBefore,
    levelAfter: after.level,
    rankAfter: after.rank,
    shieldUsed,
    doubleXpUsed,
    newUnlocks,
  };
}

const entrySchema = z.object({
  id: z.number(),
  playerName: z.string(),
  titleZh: z.string(),
  score: z.number(),
  correct: z.number(),
  total: z.number(),
  durationSec: z.number(),
  isSelf: z.boolean(),
  createdAt: z.string(),
});

const challengeSchema = z.object({
  id: z.number(),
  code: z.string(),
  kind: z.string(),
  title: z.string(),
  questionCount: z.number(),
  createdByName: z.string(),
  localDate: z.string(),
  target: z.number(),
  teamCorrect: z.number(),
  entries: z.array(entrySchema),
});

async function challengeOut(
  ctx: Ctx,
  row: typeof schema.challenges.$inferSelect,
  selfKey: string,
): Promise<z.infer<typeof challengeSchema>> {
  const db = ctx.db<typeof schema>();
  const entries = await db
    .select()
    .from(schema.challengeEntries)
    .where(eq(schema.challengeEntries.challengeId, row.id))
    .orderBy(desc(schema.challengeEntries.score), desc(schema.challengeEntries.id));
  const profileRows = await db.select().from(schema.profiles);
  const titleByKey = new Map(
    profileRows.map((p) => [p.ownerKey, TITLES.find((t) => t.id === p.equippedTitle)?.zh ?? ""]),
  );
  const questionCount = parseStringArray(row.qkeys).length;
  return {
    id: row.id,
    code: row.code,
    kind: row.kind,
    title: row.title,
    questionCount,
    createdByName: row.createdByName,
    localDate: row.localDate,
    target: row.kind === "boss" ? questionCount * 4 : 0,
    teamCorrect: entries.reduce((sum, e) => sum + e.correct, 0),
    entries: entries.map((e) => ({
      id: e.id,
      playerName: e.playerName,
      titleZh: titleByKey.get(e.playerKey) ?? "",
      score: e.score,
      correct: e.correct,
      total: e.total,
      durationSec: e.durationSec,
      isSelf: e.playerKey === selfKey,
      createdAt: e.createdAt.toISOString(),
    })),
  };
}

export const Actions = {
  getState: defineAction({
    description:
      "Loads the learner's profile, streak, XP, skill accuracy, due mistake reviews, materials, challenges, leaderboard and friends for the home screen.",
    request: z.object({ localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    response: z.object({
      profile: profileSchema,
      subjects: z.array(
        z.object({ id: z.string(), zh: z.string(), en: z.string(), available: z.boolean() }),
      ),
      skills: z.array(z.object({ id: z.string(), zh: z.string(), en: z.string() })),
      stats: z.object({
        todayMinutes: z.number(),
        todaySessions: z.number(),
        totalSessions: z.number(),
        totalAnswered: z.number(),
        accuracy: z.number(),
        dueCount: z.number(),
        unmasteredCount: z.number(),
        skillStats: z.array(
          z.object({ skill: z.string(), total: z.number(), correct: z.number(), accuracy: z.number() }),
        ),
        week: z.array(z.object({ date: z.string(), minutes: z.number(), sessions: z.number() })),
        recentSessions: z.array(
          z.object({
            id: z.number(), mode: z.string(), total: z.number(), correct: z.number(),
            xp: z.number(), durationSec: z.number(), localDate: z.string(), note: z.string(),
          }),
        ),
      }),
      materials: z.array(
        z.object({
          id: z.number(), kind: z.string(), title: z.string(), body: z.string(),
          imageUrl: z.string().nullable(), shared: z.boolean(), isOwn: z.boolean(),
          ownerName: z.string(), createdAt: z.string(),
        }),
      ),
      challenges: z.array(challengeSchema),
      leaderboard: z.array(
        z.object({
          playerName: z.string(), titleZh: z.string(), totalScore: z.number(),
          games: z.number(), bestScore: z.number(), isSelf: z.boolean(),
        }),
      ),
      improvementBoard: z.array(
        z.object({
          playerName: z.string(), titleZh: z.string(), thisWeek: z.number(),
          lastWeek: z.number(), delta: z.number(), isSelf: z.boolean(),
        }),
      ),
      friendStreaks: z.array(
        z.object({
          playerName: z.string(), titleZh: z.string(), streakDays: z.number(),
          level: z.number(), rank: z.string(), isSelf: z.boolean(),
        }),
      ),
      game: gameSchema,
      friends: z.array(z.object({ id: z.number(), name: z.string(), note: z.string() })),
      bankSize: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const ownerKey = profile.ownerKey;

      const sessionRows = await db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.ownerKey, ownerKey))
        .orderBy(desc(schema.sessions.id));
      const attemptRows = await db
        .select()
        .from(schema.attempts)
        .where(eq(schema.attempts.ownerKey, ownerKey));
      const { mistakeRows, dueKeys } = await learnerContext(ctx, ownerKey, args.localDate);

      const today = sessionRows.filter((s) => s.localDate === args.localDate);
      const totalAnswered = attemptRows.length;
      const totalCorrect = attemptRows.filter((a) => a.correct === 1).length;
      const skillStats = SKILLS.map(({ id }) => {
        const rows = attemptRows.filter((a) => a.skill === id);
        const correct = rows.filter((a) => a.correct === 1).length;
        return {
          skill: id,
          total: rows.length,
          correct,
          accuracy: rows.length ? Math.round((correct / rows.length) * 100) : 0,
        };
      });
      const week = Array.from({ length: 7 }, (_, i) => {
        const date = addDays(args.localDate, i - 6);
        const rows = sessionRows.filter((s) => s.localDate === date);
        return {
          date,
          minutes: Math.round(rows.reduce((sum, s) => sum + s.durationSec, 0) / 60),
          sessions: rows.length,
        };
      });

      const materialRows = await db
        .select()
        .from(schema.materials)
        .orderBy(desc(schema.materials.id))
        .limit(100);
      const visibleMaterials = materialRows.filter(
        (m) => m.ownerKey === ownerKey || m.shared === 1,
      );
      const materials = await Promise.all(
        visibleMaterials.map(async (m) => {
          let imageUrl: string | null = null;
          if (m.imageBlobKey) {
            imageUrl = await ctx.blobs.getUrl(m.imageBlobKey).catch(() => null);
          }
          return {
            id: m.id,
            kind: m.kind,
            title: m.title,
            body: m.body,
            imageUrl,
            shared: m.shared === 1,
            isOwn: m.ownerKey === ownerKey,
            ownerName: m.ownerName,
            createdAt: m.createdAt.toISOString(),
          };
        }),
      );

      const challengeRows = await db
        .select()
        .from(schema.challenges)
        .orderBy(desc(schema.challenges.id))
        .limit(12);
      const challenges = await Promise.all(challengeRows.map((c) => challengeOut(ctx, c, ownerKey)));

      const allEntries = await db
        .select()
        .from(schema.challengeEntries)
        .orderBy(desc(schema.challengeEntries.id))
        .limit(500);
      const allProfileRows = await db.select().from(schema.profiles);
      const titleByPlayer = new Map(
        allProfileRows.map((p) => [p.ownerKey, TITLES.find((t) => t.id === p.equippedTitle)?.zh ?? ""]),
      );
      const byPlayer = new Map<string, { playerName: string; titleZh: string; totalScore: number; games: number; bestScore: number; isSelf: boolean }>();
      for (const e of allEntries) {
        const cur = byPlayer.get(e.playerKey) ?? {
          playerName: e.playerName, titleZh: titleByPlayer.get(e.playerKey) ?? "",
          totalScore: 0, games: 0, bestScore: 0, isSelf: e.playerKey === ownerKey,
        };
        cur.playerName = e.playerName;
        cur.totalScore += e.score;
        cur.games += 1;
        cur.bestScore = Math.max(cur.bestScore, e.score);
        byPlayer.set(e.playerKey, cur);
      }
      const leaderboard = [...byPlayer.values()]
        .sort((a, b) => b.totalScore - a.totalScore)
        .slice(0, 10);

      const friendRows = await db
        .select()
        .from(schema.friends)
        .where(eq(schema.friends.ownerKey, ownerKey))
        .orderBy(desc(schema.friends.id));

      const pool = await loadPool(ctx);
      const game = await buildGameState(ctx, profile, args.localDate);

      // Improvement board: this week's accuracy vs last week's, so
      // learners who are catching up can top a board too.
      const thisStart = weekStart(args.localDate);
      const lastStart = addDays(thisStart, -7);
      const lastEnd = addDays(thisStart, -1);
      const allAttempts = await db.select().from(schema.attempts);
      const accFor = (key: string, from: string, to: string) => {
        const rows = allAttempts.filter(
          (a) => a.ownerKey === key && a.localDate >= from && a.localDate <= to,
        );
        if (rows.length < 5) return null;
        return Math.round((rows.filter((a) => a.correct === 1).length / rows.length) * 100);
      };
      const improvementBoard = allProfileRows
        .filter((p) => p.onboarded === 1 || p.ownerKey === ownerKey)
        .map((p) => {
          const thisWeek = accFor(p.ownerKey, thisStart, args.localDate);
          const lastWeek = accFor(p.ownerKey, lastStart, lastEnd);
          if (thisWeek === null) return null;
          return {
            playerName: p.nickname || "學習者",
            titleZh: titleByPlayer.get(p.ownerKey) ?? "",
            thisWeek,
            lastWeek: lastWeek ?? thisWeek,
            delta: lastWeek === null ? 0 : thisWeek - lastWeek,
            isSelf: p.ownerKey === ownerKey,
          };
        })
        .filter((row): row is NonNullable<typeof row> => row !== null)
        .sort((a, b) => b.delta - a.delta || b.thisWeek - a.thisWeek)
        .slice(0, 10);

      const friendStreaks = allProfileRows
        .filter((p) => p.onboarded === 1 || p.ownerKey === ownerKey)
        .map((p) => {
          const info = accountLevel(p.xp);
          return {
            playerName: p.nickname || "學習者",
            titleZh: titleByPlayer.get(p.ownerKey) ?? "",
            streakDays: p.streakDays,
            level: info.level,
            rank: info.rank,
            isSelf: p.ownerKey === ownerKey,
          };
        })
        .sort((a, b) => b.streakDays - a.streakDays)
        .slice(0, 10);

      return {
        profile: profileOut(await getOrCreateProfile(ctx)),
        subjects: SUBJECTS,
        skills: SKILLS.map((s) => ({ id: s.id, zh: s.zh, en: s.en })),
        stats: {
          todayMinutes: Math.round(today.reduce((sum, s) => sum + s.durationSec, 0) / 60),
          todaySessions: today.length,
          totalSessions: sessionRows.length,
          totalAnswered,
          accuracy: totalAnswered ? Math.round((totalCorrect / totalAnswered) * 100) : 0,
          dueCount: dueKeys.size,
          unmasteredCount: mistakeRows.filter((m) => m.mastered === 0).length,
          skillStats,
          week,
          recentSessions: sessionRows.slice(0, 8).map((s) => ({
            id: s.id, mode: s.mode, total: s.total, correct: s.correct, xp: s.xp,
            durationSec: s.durationSec, localDate: s.localDate, note: s.note,
          })),
        },
        materials,
        challenges,
        leaderboard,
        improvementBoard,
        friendStreaks,
        game,
        friends: friendRows.map((f) => ({ id: f.id, name: f.name, note: f.note })),
        bankSize: pool.size,
      };
    },
  }),

  saveProfile: defineAction({
    description:
      "Saves the personalisation questionnaire (grade, exam, target, weak skills, daily minutes, explanation language, level) and marks onboarding complete.",
    request: z.object({
      nickname: z.string().trim().min(1).max(40),
      grade: z.string().max(40),
      examSystem: z.string().max(60),
      examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable(),
      target: z.string().max(120),
      level: z.number().int().min(1).max(3),
      dailyMinutes: z.number().int().min(5).max(120),
      explanationLang: z.enum(["en", "zh", "mixed"]),
      weakSkills: z.array(skillEnum).max(6),
      questionTypes: z.array(qtypeEnum).max(9),
    }),
    response: z.object({ profile: profileSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      await db
        .update(schema.profiles)
        .set({
          nickname: args.nickname,
          grade: args.grade,
          examSystem: args.examSystem,
          examDate: args.examDate,
          target: args.target,
          level: args.level,
          dailyMinutes: args.dailyMinutes,
          explanationLang: args.explanationLang,
          weakSkills: JSON.stringify(args.weakSkills),
          questionTypes: JSON.stringify(args.questionTypes),
          onboarded: 1,
          updatedAt: new Date(),
        })
        .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      ctx.invalidateQueries();
      const updated = await getOrCreateProfile(ctx);
      return { profile: profileOut(updated) };
    },
  }),

  updateLearningPlan: defineAction({
    description:
      "Updates part of the learning plan (weak skills, daily minutes, target, exam date, level, explanation language) without redoing onboarding; the assistant uses this to adjust the plan.",
    request: z.object({
      weakSkills: z.array(skillEnum).max(6).optional(),
      dailyMinutes: z.number().int().min(5).max(120).optional(),
      target: z.string().max(120).optional(),
      examDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).nullable().optional(),
      level: z.number().int().min(1).max(3).optional(),
      explanationLang: z.enum(["en", "zh", "mixed"]).optional(),
    }),
    response: z.object({ profile: profileSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      await db
        .update(schema.profiles)
        .set({
          ...(args.weakSkills ? { weakSkills: JSON.stringify(args.weakSkills) } : {}),
          ...(args.dailyMinutes !== undefined ? { dailyMinutes: args.dailyMinutes } : {}),
          ...(args.target !== undefined ? { target: args.target } : {}),
          ...(args.examDate !== undefined ? { examDate: args.examDate } : {}),
          ...(args.level !== undefined ? { level: args.level } : {}),
          ...(args.explanationLang ? { explanationLang: args.explanationLang } : {}),
          updatedAt: new Date(),
        })
        .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      ctx.invalidateQueries();
      return { profile: profileOut(await getOrCreateProfile(ctx)) };
    },
  }),

  startSession: defineAction({
    description:
      "Builds a practice set for a mode (commute daily set, deep study, timed exam, mistake review, placement test, or single-skill drill), prioritising due mistakes and weak skills.",
    request: z.object({
      mode: z.enum(["commute", "deep", "exam", "review", "placement", "skill", "boss"]),
      skill: skillEnum.optional(),
      zoneId: z.string().max(40).optional(),
      localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      fresh: z.boolean().default(false),
    }),
    response: z.object({
      mode: z.string(),
      questions: z.array(questionSchema),
      reserves: z.array(questionSchema),
      timeLimitSec: z.number().nullable(),
      note: z.string(),
    }),
    async handler(ctx, args) {
      const profile = await getOrCreateProfile(ctx);
      const pool = await loadPool(ctx);
      const { mistakeRows, dueKeys, seenKeys, skillAccuracy } = await learnerContext(
        ctx, profile.ownerKey, args.localDate,
      );
      const salt = args.fresh ? `-${Date.now()}` : "";
      let picked: BankQuestion[] = [];
      let timeLimitSec: number | null = null;
      let note = "";

      if (args.mode === "review") {
        const due = mistakeRows
          .filter((m) => m.mastered === 0 && m.dueDate <= args.localDate)
          .sort((a, b) => a.dueDate.localeCompare(b.dueDate) || b.wrongCount - a.wrongCount);
        const fallback = mistakeRows.filter((m) => m.mastered === 0);
        const source = due.length > 0 ? due : fallback;
        picked = source
          .map((m) => pool.get(m.qkey)?.q)
          .filter((q): q is BankQuestion => Boolean(q))
          .slice(0, 15);
        note = due.length > 0
          ? `有 ${due.length} 條錯題到期重溫，答啱兩次就會畢業。`
          : "暫時冇到期錯題，以下係未掌握嘅錯題。";
        if (picked.length === 0) note = "未有錯題紀錄，先做一組通勤練習啦。";
      } else if (args.mode === "placement") {
        const rng = seededRng(`placement-${profile.ownerKey}${salt}`);
        const objective = [...pool.values()]
          .map((e) => e.q)
          .filter((q) => q.qtype !== "writing" && q.qtype !== "short" && q.qtype !== "matching");
        for (const level of [1, 2, 3] as const) {
          picked.push(...shuffled(objective.filter((q) => q.level === level), rng).slice(0, 4));
        }
        note = "程度測試：12 條題，約 5 分鐘，唔使查字典，憑直覺答就得。";
      } else if (args.mode === "deep") {
        picked = pickQuestions(pool, {
          count: 8, seed: `deep-${profile.ownerKey}-${args.localDate}${salt}`,
          profile, dueKeys, seenKeys, includeWriting: true, skillAccuracy,
        });
        // Guarantee one writing task in deep mode.
        if (!picked.some((q) => q.qtype === "writing")) {
          const writing = [...pool.values()].map((e) => e.q)
            .filter((q) => q.qtype === "writing" && Math.abs(q.level - profile.level) <= 1);
          const first = writing[0];
          if (first) picked = [...picked.slice(0, 7), first];
        }
        note = "深造模式：長閱讀、綜合同寫作，適合喺屋企慢慢做。";
      } else if (args.mode === "exam") {
        picked = pickQuestions(pool, {
          count: 20, seed: `exam-${profile.ownerKey}-${args.localDate}${salt}`,
          profile, dueKeys, seenKeys, objectiveOnly: true, skillAccuracy,
        });
        timeLimitSec = 15 * 60;
        note = "考試模式：20 條題，15 分鐘，交卷先睇答案同解釋。";
      } else if (args.mode === "skill") {
        picked = pickQuestions(pool, {
          count: 10, seed: `skill-${args.skill}-${profile.ownerKey}-${args.localDate}${salt}`,
          profile, dueKeys, seenKeys, skillFocus: args.skill, includeWriting: true, skillAccuracy,
        });
        note = "專項練習：集中攻一個技能。";
      } else if (args.mode === "boss") {
        const zone =
          (args.zoneId ? zoneById(args.zoneId) : undefined) ??
          ZONES.find((z) => z.skill === args.skill) ??
          ZONES[0];
        if (!zone) throw new Error("搵唔到呢個章節。");
        // Enforce chapter unlocks server-side, not just in the UI.
        const db = ctx.db<typeof schema>();
        const [bossSessions, bossUnlocks, bossAttempts] = await Promise.all([
          db.select().from(schema.sessions).where(eq(schema.sessions.ownerKey, profile.ownerKey)),
          db.select().from(schema.unlocks).where(eq(schema.unlocks.ownerKey, profile.ownerKey)),
          db.select().from(schema.attempts).where(eq(schema.attempts.ownerKey, profile.ownerKey)),
        ]);
        const skillCorrect: Record<string, number> = {};
        for (const a of bossAttempts) {
          if (a.correct === 1) skillCorrect[a.skill] = (skillCorrect[a.skill] ?? 0) + 1;
        }
        if (!zoneUnlocked(zone, skillCorrect, bossProgressFrom(bossSessions, bossUnlocks))) {
          const prev = ZONES[zone.chapter - 2];
          throw new Error(
            prev
              ? `第 ${zone.chapter} 章未解鎖：先擊敗第 ${prev.chapter} 章 Boss「${prev.bossZh}」。`
              : "呢章未解鎖。",
          );
        }
        const isFinal = zone.chapter === 12;
        picked = pickQuestions(pool, {
          count: BOSS_QUESTION_COUNT,
          seed: `boss-${zone.id}-${profile.ownerKey}-${args.localDate}${salt}`,
          profile, dueKeys, seenKeys,
          // Final boss mixes every skill; other chapters focus the
          // boss's weakness skill.
          skillFocus: isFinal ? undefined : zone.skill,
          includeWriting: isFinal || zone.skill === "writing",
          skillAccuracy,
        });
        timeLimitSec = null;
        const weaknessZh = isFinal
          ? "全技能"
          : (SKILLS.find((s) => s.id === zone.skill)?.zh ?? zone.skill);
        note =
          `第 ${zone.chapter} 章 Boss 戰：答啱扣「${zone.bossZh}」血（HP ${zone.bossHp}），` +
          `連擊有暴擊，弱點係${weaknessZh}；答錯扣 1 心，4 連擊回 1 心。`;
      } else {
        const count = profile.dailyMinutes <= 15 ? 12 : profile.dailyMinutes <= 20 ? 16 : 20;
        picked = pickQuestions(pool, {
          count, seed: `commute-${profile.ownerKey}-${args.localDate}${salt}`,
          profile, dueKeys, seenKeys, includeWriting: false, skillAccuracy,
        });
        note = `通勤模式：${count} 條短題，即答即知啱錯，啱晒 ${profile.dailyMinutes} 分鐘車程。`;
      }

      // Reserve questions power the instant "comeback question" after a
      // wrong answer (same skill, similar difficulty) in practice modes.
      const pickedKeys = new Set(picked.map((q) => q.key));
      const reserves = [...pool.values()]
        .map((e) => e.q)
        .filter((q) => !pickedKeys.has(q.key) && q.qtype !== "writing" && q.qtype !== "short")
        .sort((a, b) => Math.abs(a.level - profile.level) - Math.abs(b.level - profile.level))
        .slice(0, 18);
      return {
        mode: args.mode,
        questions: picked.map((q) => toOut(q, pool.get(q.key)?.source ?? "builtin")),
        reserves: reserves.map((q) => toOut(q, pool.get(q.key)?.source ?? "builtin")),
        timeLimitSec,
        note,
      };
    },
  }),

  submitSession: defineAction({
    description:
      "Grades a finished practice set, records attempts and mistakes for spaced review, awards XP, updates the streak, and sets the level after a placement test.",
    request: z.object({
      mode: z.enum(["commute", "deep", "exam", "review", "placement", "skill", "boss"]),
      skill: skillEnum.optional(),
      zoneId: z.string().max(40).optional(),
      hintQkeys: z.array(z.string().max(120)).max(40).default([]),
      localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      durationSec: z.number().int().min(0).max(86400),
      answers: z.array(
        z.object({
          qkey: z.string().max(120),
          answer: z.string().max(8000),
          writingScore: z.number().min(0).max(10).optional(),
        }),
      ).min(1).max(40),
    }),
    response: z.object({
      correct: z.number(),
      total: z.number(),
      xpEarned: z.number(),
      streakDays: z.number(),
      level: z.number(),
      game: gameSummarySchema,
      results: z.array(
        z.object({
          qkey: z.string(), correct: z.boolean(), modelAnswer: z.string(),
          explanationEn: z.string(), explanationZh: z.string(),
          transcript: z.string().nullable(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const pool = await loadPool(ctx);
      const graded: { q: BankQuestion; userAnswer: string; correct: boolean }[] = [];
      for (const a of args.answers) {
        const entry = pool.get(a.qkey);
        if (!entry) continue;
        graded.push({
          q: entry.q,
          userAnswer: a.answer,
          correct: gradeAnswer(entry.q, a.answer, a.writingScore),
        });
      }
      if (graded.length === 0) throw new Error("搵唔到呢組題目，請重新開始練習。");
      const bossZone =
        args.mode === "boss"
          ? ((args.zoneId ? zoneById(args.zoneId) : undefined) ??
            ZONES.find((z) => z.skill === args.skill) ??
            ZONES[0])
          : undefined;
      const summary = await recordSession(ctx, {
        mode: args.mode,
        localDate: args.localDate,
        durationSec: args.durationSec,
        note: bossZone ? `${bossZone.zh} · ${bossZone.bossZh}` : "",
        graded,
        hintQkeys: args.hintQkeys,
      });
      const { xpEarned, streakDays } = summary;
      const correct = graded.filter((g) => g.correct).length;

      // Boss verdict: replay the battle server-side from the graded
      // answers in order. First clear opens the boss chest: coins, a
      // title fragment and the next knowledge card in that skill.
      let boss: z.infer<typeof gameSummarySchema>["boss"] = null;
      let bossRewardCoins = 0;
      const extraUnlocks: UnlockOut[] = [];
      if (bossZone) {
        const battle = simulateBossBattle(
          bossZone,
          graded.map((g) => ({ level: g.q.level, skill: g.q.skill, correct: g.correct })),
        );
        const rewardZh: string[] = [];
        if (battle.won) {
          const db = ctx.db<typeof schema>();
          const profile = await getOrCreateProfile(ctx);
          const unlockRows = await db
            .select()
            .from(schema.unlocks)
            .where(eq(schema.unlocks.ownerKey, profile.ownerKey));
          const owned = new Set(unlockRows.map((u) => `${u.kind}:${u.refId}`));
          if (!owned.has(`boss-clear:${bossZone.id}`)) {
            await db.insert(schema.unlocks).values({
              ownerKey: profile.ownerKey, kind: "boss-clear", refId: bossZone.id,
            });
          }
          const prevStars = Math.max(
            0,
            ...unlockRows
              .filter((u) => u.kind === "boss-stars" && u.refId.startsWith(`${bossZone.id}:`))
              .map((u) => Number(u.refId.split(":")[1]) || 0),
          );
          if (battle.stars > prevStars) {
            await db.insert(schema.unlocks).values({
              ownerKey: profile.ownerKey,
              kind: "boss-stars",
              refId: `${bossZone.id}:${battle.stars}`,
            });
          }
          if (!owned.has(`boss-reward:${bossZone.id}`)) {
            await db.insert(schema.unlocks).values({
              ownerKey: profile.ownerKey, kind: "boss-reward", refId: bossZone.id,
            });
            bossRewardCoins = bossZone.rewardCoins;
            await db
              .update(schema.profiles)
              .set({ coins: profile.coins + bossRewardCoins, updatedAt: new Date() })
              .where(eq(schema.profiles.ownerKey, profile.ownerKey));
            await grantItem(ctx, profile.ownerKey, "title_fragment", 1);
            rewardZh.push(`Boss 寶箱：+${bossRewardCoins} 金幣`, "稱號碎片 ×1");
            const nextCard = CARDS.find(
              (c) => c.skill === bossZone.skill && !owned.has(`card:${c.id}`),
            );
            if (nextCard) {
              await db.insert(schema.unlocks).values({
                ownerKey: profile.ownerKey, kind: "card", refId: nextCard.id,
              });
              rewardZh.push(`知識卡「${nextCard.zh}」`);
              extraUnlocks.push({
                kind: "card", refId: nextCard.id,
                zh: `知識卡「${nextCard.zh}」`, rarity: nextCard.rarity,
              });
            }
            // A boss card may complete a collection title.
            const { newUnlocks } = await evaluateUnlocks(ctx, await getOrCreateProfile(ctx));
            extraUnlocks.push(...newUnlocks);
          }
        }
        boss = {
          zoneId: bossZone.id,
          bossZh: bossZone.bossZh,
          won: battle.won,
          stars: battle.stars,
          damageDealt: battle.damageDealt,
          bossHp: bossZone.bossHp,
          heartsLeft: battle.heartsLeft,
          rewardZh,
        };
      }

      let level = (await getOrCreateProfile(ctx)).level;
      if (args.mode === "placement") {
        const ratio = correct / graded.length;
        level = ratio >= 0.75 ? 3 : ratio >= 0.45 ? 2 : 1;
        const profile = await getOrCreateProfile(ctx);
        await ctx.db<typeof schema>()
          .update(schema.profiles)
          .set({ level, updatedAt: new Date() })
          .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      }
      ctx.invalidateQueries();
      return {
        correct,
        total: graded.length,
        xpEarned,
        streakDays,
        level,
        game: {
          coinsEarned: summary.coinsEarned + bossRewardCoins,
          levelBefore: summary.levelBefore,
          levelAfter: summary.levelAfter,
          rankAfter: summary.rankAfter,
          shieldUsed: summary.shieldUsed,
          doubleXpUsed: summary.doubleXpUsed,
          newUnlocks: [...summary.newUnlocks, ...extraUnlocks],
          boss,
        },
        results: graded.map((g) => ({
          qkey: g.q.key,
          correct: g.correct,
          modelAnswer: g.q.qtype === "matching" && g.q.pairs
            ? g.q.pairs.map(([a, b]) => `${a} → ${b}`).join("；")
            : g.q.answer,
          explanationEn: g.q.explanationEn,
          explanationZh: g.q.explanationZh,
          transcript: g.q.transcript ?? null,
        })),
      };
    },
  }),

  generateQuestions: defineAction({
    description:
      "Uses Muse to write fresh original English questions for a chosen skill, question type and level, saves them to the bank, and returns them ready to practise.",
    request: z.object({
      skill: skillEnum,
      qtype: z.enum(["mcq", "fill", "cloze", "error", "short", "writing"]),
      level: z.number().int().min(1).max(3),
      count: z.number().int().min(1).max(8).default(5),
      topic: z.string().max(120).default(""),
    }),
    response: z.object({ questions: z.array(questionSchema) }),
    async handler(ctx, args) {
      const profile = await getOrCreateProfile(ctx);
      const levelName = ["", "junior secondary (Form 1-3)", "senior secondary (Form 4-5)", "DSE-level (Form 6)"][args.level];
      const generated = await ctx.inference.complete(
        `Write ${args.count} original English ${args.qtype} practice questions for a Hong Kong ${levelName} student. ` +
          `Skill focus: ${args.skill}.${args.topic ? ` Topic: ${args.topic}.` : ""} ` +
          `Every question must be your own original wording — do not copy textbook or exam-paper text. ` +
          `For mcq, cloze and error questions give exactly 4 options and set answer to the exact text of the correct option. ` +
          `For fill questions, the prompt contains a blank marked ______ and answer is the missing word, with accept listing other acceptable answers. ` +
          `For short questions, answer is a model answer and keywords lists words a correct answer would contain. ` +
          `For writing questions, prompt is the writing task and answer describes what a good response covers. ` +
          `For cloze, passage is a short paragraph containing one blank marked ______. ` +
          `Explain each answer briefly in English (explanationEn) and in Traditional Chinese as used in Hong Kong (explanationZh).`,
        {
          schema: z.object({
            items: z.array(
              z.object({
                prompt: z.string(),
                passage: z.string().nullable(),
                options: z.array(z.string()).nullable(),
                answer: z.string(),
                accept: z.array(z.string()).nullable(),
                keywords: z.array(z.string()).nullable(),
                explanationEn: z.string(),
                explanationZh: z.string(),
              }),
            ),
          }),
          timeout_secs: 120,
        },
      );
      const db = ctx.db<typeof schema>();
      const stamp = Date.now();
      const out: QuestionOut[] = [];
      for (const [i, item] of generated.items.entries()) {
        const q: BankQuestion = {
          key: `ai-${stamp}-${i}`,
          subject: "english",
          skill: args.skill as Skill,
          qtype: args.qtype as QType,
          level: args.level as 1 | 2 | 3,
          prompt: item.prompt,
          passage: item.passage ?? undefined,
          options: item.options ?? undefined,
          answer: item.answer,
          accept: item.accept ?? undefined,
          keywords: item.keywords ?? undefined,
          explanationEn: item.explanationEn,
          explanationZh: item.explanationZh,
        };
        await db.insert(schema.questions).values({
          qkey: q.key,
          subject: "english",
          skill: q.skill,
          qtype: q.qtype,
          level: q.level,
          data: JSON.stringify(q),
          source: "ai",
          createdBy: profile.ownerKey,
        });
        out.push(toOut(q, "ai"));
      }
      ctx.invalidateQueries();
      return { questions: out };
    },
  }),

  gradeWriting: defineAction({
    description:
      "Marks a piece of student writing out of 10 with strengths, improvements and a corrected example sentence, in the learner's chosen explanation language.",
    request: z.object({
      prompt: z.string().max(1000),
      text: z.string().trim().min(1).max(6000),
      explanationLang: z.enum(["en", "zh", "mixed"]).default("mixed"),
    }),
    response: z.object({
      score: z.number(),
      strengths: z.array(z.string()),
      improvements: z.array(z.string()),
      correctedExample: z.string(),
    }),
    async handler(ctx, args) {
      const lang =
        args.explanationLang === "en"
          ? "Write all feedback in English."
          : args.explanationLang === "zh"
            ? "用繁體中文（香港用語）寫所有回饋，例子句子保留英文。"
            : "Write feedback mainly in Traditional Chinese (Hong Kong usage) with key English terms kept in English.";
      const result = await ctx.inference.complete(
        `You are a supportive English teacher marking a Hong Kong secondary student's writing.\n` +
          `Task: ${args.prompt}\nStudent's writing:\n${args.text}\n` +
          `Give a fair score out of 10 for content, organisation, vocabulary and grammar combined. ` +
          `List up to 3 genuine strengths and up to 3 specific improvements, quoting the student's own words where helpful. ` +
          `Give one corrected example sentence rewritten from their weakest sentence. ${lang}`,
        {
          schema: z.object({
            score: z.number().min(0).max(10),
            strengths: z.array(z.string()),
            improvements: z.array(z.string()),
            correctedExample: z.string(),
          }),
          timeout_secs: 120,
        },
      );
      return result;
    },
  }),

  addQuestion: defineAction({
    description:
      "Adds one custom question to the bank (the assistant or learner can turn notes, homework or past mistakes into practice questions this way).",
    request: z.object({
      skill: skillEnum,
      qtype: qtypeEnum,
      level: z.number().int().min(1).max(3).default(2),
      prompt: z.string().trim().min(1).max(1000),
      passage: z.string().max(4000).optional(),
      options: z.array(z.string().max(300)).max(6).optional(),
      answer: z.string().max(1000),
      accept: z.array(z.string().max(200)).max(10).optional(),
      keywords: z.array(z.string().max(100)).max(10).optional(),
      explanationEn: z.string().max(1000).default(""),
      explanationZh: z.string().max(1000).default(""),
    }),
    response: z.object({ question: questionSchema }),
    async handler(ctx, args) {
      const profile = await getOrCreateProfile(ctx);
      const q: BankQuestion = {
        key: `custom-${Date.now()}`,
        subject: "english",
        skill: args.skill as Skill,
        qtype: args.qtype as QType,
        level: args.level as 1 | 2 | 3,
        prompt: args.prompt,
        passage: args.passage,
        options: args.options,
        answer: args.answer,
        accept: args.accept,
        keywords: args.keywords,
        explanationEn: args.explanationEn,
        explanationZh: args.explanationZh,
      };
      await ctx.db<typeof schema>().insert(schema.questions).values({
        qkey: q.key,
        subject: "english",
        skill: q.skill,
        qtype: q.qtype,
        level: q.level,
        data: JSON.stringify(q),
        source: "custom",
        createdBy: profile.ownerKey,
      });
      ctx.invalidateQueries();
      return { question: toOut(q, "custom") };
    },
  }),

  recordResult: defineAction({
    description:
      "Records a result achieved outside the app (for example a school quiz the learner reported in chat) so XP, streak and progress stay complete.",
    request: z.object({
      skill: skillEnum,
      correct: z.number().int().min(0).max(200),
      total: z.number().int().min(1).max(200),
      note: z.string().max(200).default(""),
      localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    response: z.object({ xpEarned: z.number(), streakDays: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const xpEarned = args.correct * 5;
      await db.insert(schema.sessions).values({
        ownerKey: profile.ownerKey,
        mode: "assistant",
        subject: "english",
        total: args.total,
        correct: Math.min(args.correct, args.total),
        xp: xpEarned,
        durationSec: 0,
        localDate: args.localDate,
        note: args.note || `${args.skill}（聊天記錄）`,
      });
      let streakDays = profile.streakDays;
      if (profile.lastActiveDate === args.localDate) streakDays = Math.max(1, streakDays);
      else if (profile.lastActiveDate === addDays(args.localDate, -1)) streakDays += 1;
      else streakDays = Math.max(1, streakDays) + (profile.lastActiveDate ? 1 : 0);
      await db
        .update(schema.profiles)
        .set({
          xp: profile.xp + xpEarned,
          coins: profile.coins + args.correct * 2,
          streakDays,
          lastActiveDate: args.localDate,
          updatedAt: new Date(),
        })
        .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      ctx.invalidateQueries();
      return { xpEarned, streakDays };
    },
  }),

  getProgress: defineAction({
    description:
      "Summarises the learner's progress (streak, XP, accuracy by skill, due reviews, weakest skills) so the assistant can report or plan next steps.",
    request: z.object({ localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/) }),
    response: z.object({
      summary: z.string(),
      profile: profileSchema,
      skillStats: z.array(
        z.object({ skill: z.string(), total: z.number(), correct: z.number(), accuracy: z.number() }),
      ),
      dueCount: z.number(),
      totalSessions: z.number(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const attemptRows = await db
        .select()
        .from(schema.attempts)
        .where(eq(schema.attempts.ownerKey, profile.ownerKey));
      const sessionRows = await db
        .select()
        .from(schema.sessions)
        .where(eq(schema.sessions.ownerKey, profile.ownerKey));
      const { dueKeys } = await learnerContext(ctx, profile.ownerKey, args.localDate);
      const skillStats = SKILLS.map(({ id }) => {
        const rows = attemptRows.filter((a) => a.skill === id);
        const correct = rows.filter((a) => a.correct === 1).length;
        return {
          skill: id,
          total: rows.length,
          correct,
          accuracy: rows.length ? Math.round((correct / rows.length) * 100) : 0,
        };
      });
      const weakest = skillStats
        .filter((s) => s.total >= 5 && s.accuracy < 100)
        .sort((a, b) => a.accuracy - b.accuracy)[0];
      const unattempted = skillStats.filter((s) => s.total === 0).map((s) => s.skill);
      const gameInfo = accountLevel(profile.xp);
      const equippedTitleZh = TITLES.find((t) => t.id === profile.equippedTitle)?.zh;
      const summary =
        `${profile.nickname || "學習者"}${equippedTitleZh ? `「${equippedTitleZh}」` : ""}：` +
        `Lv${gameInfo.level} ${gameInfo.rank}，連續 ${profile.streakDays} 日，累積 ${profile.xp} XP、${profile.coins} 金幣，` +
        `共完成 ${sessionRows.length} 組練習、答咗 ${attemptRows.length} 條題。` +
        (weakest
          ? `目前最弱係 ${weakest.skill}（正確率 ${weakest.accuracy}%）。`
          : attemptRows.length > 0
            ? "已作答技能暫時未有明顯弱點。"
            : "數據未夠分析弱點。") +
        (unattempted.length > 0 ? `未有數據嘅技能：${unattempted.join("、")}。` : "") +
        `有 ${dueKeys.size} 條錯題到期重溫。每日目標 ${profile.dailyMinutes} 分鐘，程度 Lv${profile.level}。`;
      return {
        summary,
        profile: profileOut(profile),
        skillStats,
        dueCount: dueKeys.size,
        totalSessions: sessionRows.length,
      };
    },
  }),

  addMaterial: defineAction({
    description:
      "Saves a study material (note, homework, test, mistake or vocabulary list, optionally with a photo) to the learner's private database, optionally shared with connected classmates.",
    request: z.object({
      kind: z.enum(["note", "homework", "test", "mistake", "vocab"]),
      title: z.string().trim().min(1).max(120),
      body: z.string().max(8000).default(""),
      shared: z.boolean().default(false),
      image: z
        .object({ dataBase64: z.string().max(8_000_000), mimeType: z.string().max(60) })
        .optional(),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const [row] = await db
        .insert(schema.materials)
        .values({
          ownerKey: profile.ownerKey,
          ownerName: profile.nickname,
          kind: args.kind,
          title: args.title,
          body: args.body,
          shared: args.shared ? 1 : 0,
        })
        .returning();
      if (!row) throw new Error("儲存唔到呢份資料，請再試一次。");
      if (args.image) {
        const key = `materials/${profile.ownerKey}/${row.id}`;
        const bytes = Uint8Array.from(atob(args.image.dataBase64), (c) => c.charCodeAt(0));
        await ctx.blobs.put(key, bytes, { contentType: args.image.mimeType });
        await db
          .update(schema.materials)
          .set({ imageBlobKey: key })
          .where(eq(schema.materials.id, row.id));
      }
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  updateMaterialSharing: defineAction({
    description: "Shares or unshares one of the learner's own study materials with connected classmates.",
    request: z.object({ id: z.number().int(), shared: z.boolean() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const rows = await db
        .select()
        .from(schema.materials)
        .where(eq(schema.materials.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row || row.ownerKey !== profile.ownerKey) {
        throw new Error("只可以更改自己資料嘅分享設定。");
      }
      await db
        .update(schema.materials)
        .set({ shared: args.shared ? 1 : 0 })
        .where(eq(schema.materials.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  deleteMaterial: defineAction({
    description: "Deletes one of the learner's own study materials.",
    request: z.object({ id: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const rows = await db
        .select()
        .from(schema.materials)
        .where(eq(schema.materials.id, args.id))
        .limit(1);
      const row = rows[0];
      if (!row || row.ownerKey !== profile.ownerKey) {
        throw new Error("只可以刪除自己嘅資料。");
      }
      if (row.imageBlobKey) await ctx.blobs.delete(row.imageBlobKey).catch(() => undefined);
      await db.delete(schema.materials).where(eq(schema.materials.id, args.id));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  addFriend: defineAction({
    description: "Adds a friend or classmate to the learner's challenge list by name.",
    request: z.object({
      name: z.string().trim().min(1).max(40),
      note: z.string().max(120).default(""),
    }),
    response: z.object({ id: z.number() }),
    async handler(ctx, args) {
      const profile = await getOrCreateProfile(ctx);
      const [row] = await ctx.db<typeof schema>()
        .insert(schema.friends)
        .values({ ownerKey: profile.ownerKey, name: args.name, note: args.note })
        .returning();
      if (!row) throw new Error("加唔到朋友，請再試一次。");
      ctx.invalidateQueries();
      return { id: row.id };
    },
  }),

  removeFriend: defineAction({
    description: "Removes a friend from the learner's challenge list.",
    request: z.object({ id: z.number().int() }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      await db
        .delete(schema.friends)
        .where(and(eq(schema.friends.id, args.id), eq(schema.friends.ownerKey, profile.ownerKey)));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  createChallenge: defineAction({
    description:
      "Creates a social challenge (daily same-set challenge, timed duel, or sudden-death streak) with a fixed question set every entrant answers, and returns its join code.",
    request: z.object({
      kind: z.enum(["daily", "duel", "streak", "boss", "revenge", "ambush"]),
      title: z.string().max(80).default(""),
      localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    response: z.object({ challenge: challengeSchema }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);

      // The daily challenge is one shared set per day: everyone who opens it
      // today answers exactly the same questions.
      if (args.kind === "daily") {
        const existing = await db
          .select()
          .from(schema.challenges)
          .where(
            and(eq(schema.challenges.kind, "daily"), eq(schema.challenges.localDate, args.localDate)),
          )
          .limit(1);
        const found = existing[0];
        if (found) return { challenge: await challengeOut(ctx, found, profile.ownerKey) };
      }

      // Special battles （偷襲／復仇） cost a challenge ticket.
      if (args.kind === "revenge" || args.kind === "ambush") {
        const used = await consumeItem(ctx, profile.ownerKey, "challenge_ticket");
        if (!used) {
          throw new Error("你未有挑戰券。完成每日任務開寶箱，或者用金幣喺商店買一張啦。");
        }
      }
      const pool = await loadPool(ctx);
      const objective = [...pool.values()]
        .map((e) => e.q)
        .filter((q) => q.qtype !== "writing" && q.qtype !== "short");
      const seed =
        args.kind === "daily"
          ? `daily-challenge-${args.localDate}`
          : `${args.kind}-${Date.now()}-${profile.ownerKey}`;
      const rng = seededRng(seed);
      const count = args.kind === "streak" ? 20 : args.kind === "boss" ? 15 : 10;
      let picked = shuffled(objective, rng).slice(0, count);
      if (args.kind === "streak") picked = [...picked].sort((a, b) => a.level - b.level);

      const alphabet = "ABCDEFGHJKMNPQRSTUVWXYZ23456789";
      let code = "";
      for (let attempt = 0; attempt < 20 && !code; attempt++) {
        const candidate = Array.from({ length: 6 }, () =>
          alphabet[Math.floor(Math.random() * alphabet.length)],
        ).join("");
        const clash = await db
          .select({ id: schema.challenges.id })
          .from(schema.challenges)
          .where(eq(schema.challenges.code, candidate))
          .limit(1);
        if (clash.length === 0) code = candidate;
      }
      if (!code) throw new Error("建立唔到挑戰碼，請再試一次。");

      const defaultTitle =
        args.kind === "daily"
          ? `每日同題挑戰 ${args.localDate}`
          : args.kind === "duel"
            ? "限時對戰"
            : args.kind === "boss"
              ? "團隊 Boss 戰"
              : args.kind === "revenge"
                ? "復仇戰"
                : args.kind === "ambush"
                  ? "偷襲挑戰"
                  : "連勝挑戰";
      const [row] = await db
        .insert(schema.challenges)
        .values({
          code,
          kind: args.kind,
          title: args.title.trim() || defaultTitle,
          subject: "english",
          qkeys: JSON.stringify(picked.map((q) => q.key)),
          createdByKey: profile.ownerKey,
          createdByName: profile.nickname,
          localDate: args.localDate,
        })
        .returning();
      if (!row) throw new Error("建立唔到挑戰，請再試一次。");
      ctx.invalidateQueries();
      return { challenge: await challengeOut(ctx, row, profile.ownerKey) };
    },
  }),

  getChallenge: defineAction({
    description: "Looks up a challenge by its join code, with its current leaderboard.",
    request: z.object({ code: z.string().trim().min(4).max(12) }),
    response: z.object({ challenge: challengeSchema.nullable() }),
    async handler(ctx, args) {
      const profile = await getOrCreateProfile(ctx);
      const rows = await ctx.db<typeof schema>()
        .select()
        .from(schema.challenges)
        .where(eq(schema.challenges.code, args.code.toUpperCase()))
        .limit(1);
      const row = rows[0];
      if (!row) return { challenge: null };
      return { challenge: await challengeOut(ctx, row, profile.ownerKey) };
    },
  }),

  startChallenge: defineAction({
    description:
      "Returns the fixed question set for a challenge so an entrant can play it; every entrant gets the identical set.",
    request: z.object({ challengeId: z.number().int() }),
    response: z.object({
      challenge: challengeSchema,
      questions: z.array(questionSchema),
      timeLimitSec: z.number().nullable(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const rows = await db
        .select()
        .from(schema.challenges)
        .where(eq(schema.challenges.id, args.challengeId))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("搵唔到呢個挑戰，可能已經被刪除。");
      const pool = await loadPool(ctx);
      const questions = parseStringArray(row.qkeys)
        .map((key) => pool.get(key))
        .filter((e): e is { q: BankQuestion; source: string } => Boolean(e))
        .map((e) => toOut(e.q, e.source));
      return {
        challenge: await challengeOut(ctx, row, profile.ownerKey),
        questions,
        timeLimitSec: row.kind === "duel" || row.kind === "ambush" ? 5 * 60 : null,
      };
    },
  }),

  submitChallenge: defineAction({
    description:
      "Grades a challenge entry, scores it by the game rules (accuracy, plus speed bonus in duels, consecutive correct in streak), records it on the leaderboard and awards XP.",
    request: z.object({
      challengeId: z.number().int(),
      playerName: z.string().trim().max(40).default(""),
      localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
      durationSec: z.number().int().min(0).max(86400),
      revivedQkeys: z.array(z.string().max(120)).max(40).default([]),
      answers: z.array(
        z.object({ qkey: z.string().max(120), answer: z.string().max(8000) }),
      ).min(1).max(40),
    }),
    response: z.object({
      score: z.number(),
      correct: z.number(),
      total: z.number(),
      rank: z.number(),
      xpEarned: z.number(),
      game: gameSummarySchema,
      challenge: challengeSchema,
      results: z.array(
        z.object({
          qkey: z.string(), correct: z.boolean(), modelAnswer: z.string(),
          explanationEn: z.string(), explanationZh: z.string(),
          transcript: z.string().nullable(),
        }),
      ),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const rows = await db
        .select()
        .from(schema.challenges)
        .where(eq(schema.challenges.id, args.challengeId))
        .limit(1);
      const row = rows[0];
      if (!row) throw new Error("搵唔到呢個挑戰，可能已經被刪除。");

      const pool = await loadPool(ctx);
      const orderedKeys = parseStringArray(row.qkeys);
      const answerByKey = new Map(args.answers.map((a) => [a.qkey, a.answer]));
      const graded: { q: BankQuestion; userAnswer: string; correct: boolean }[] = [];
      for (const key of orderedKeys) {
        const entry = pool.get(key);
        if (!entry) continue;
        const userAnswer = answerByKey.get(key);
        if (userAnswer === undefined) continue;
        graded.push({
          q: entry.q,
          userAnswer,
          correct: gradeAnswer(entry.q, userAnswer),
        });
      }
      if (graded.length === 0) throw new Error("未有作答紀錄，請重新挑戰。");
      const correct = graded.filter((g) => g.correct).length;

      let score: number;
      if (row.kind === "streak") {
        const revived = new Set(args.revivedQkeys);
        let run = 0;
        for (const g of graded) {
          if (!g.correct && !revived.has(g.q.key)) break;
          if (g.correct) run++;
        }
        score = run * 100;
      } else if (row.kind === "duel" || row.kind === "ambush") {
        score = correct * 100 + (correct > 0 ? Math.max(0, 300 - args.durationSec) : 0);
      } else {
        score = correct * 100;
      }

      const playerName = args.playerName.trim() || profile.nickname || "無名挑戰者";
      await db.insert(schema.challengeEntries).values({
        challengeId: row.id,
        playerKey: profile.ownerKey,
        playerName,
        score,
        correct,
        total: graded.length,
        durationSec: args.durationSec,
        localDate: args.localDate,
      });

      const summary = await recordSession(ctx, {
        mode: "challenge",
        localDate: args.localDate,
        durationSec: args.durationSec,
        note: row.title,
        graded,
        bonusXp: 30,
      });
      const { xpEarned } = summary;

      const challenge = await challengeOut(ctx, row, profile.ownerKey);
      const rank = challenge.entries.findIndex(
        (e) => e.isSelf && e.score === score && e.correct === correct,
      ) + 1;
      ctx.invalidateQueries();
      return {
        score,
        correct,
        total: graded.length,
        rank: rank > 0 ? rank : challenge.entries.length,
        xpEarned,
        game: {
          coinsEarned: summary.coinsEarned,
          levelBefore: summary.levelBefore,
          levelAfter: summary.levelAfter,
          rankAfter: summary.rankAfter,
          shieldUsed: summary.shieldUsed,
          doubleXpUsed: summary.doubleXpUsed,
          newUnlocks: summary.newUnlocks,
          boss: null,
        },
        challenge,
        results: graded.map((g) => ({
          qkey: g.q.key,
          correct: g.correct,
          modelAnswer: g.q.qtype === "matching" && g.q.pairs
            ? g.q.pairs.map(([a, b]) => `${a} → ${b}`).join("；")
            : g.q.answer,
          explanationEn: g.q.explanationEn,
          explanationZh: g.q.explanationZh,
          transcript: g.q.transcript ?? null,
        })),
      };
    },
  }),

  claimMission: defineAction({
    description:
      "Claims the coin reward for one of today's three daily missions once its progress target is met.",
    request: z.object({
      missionId: z.string().max(60),
      localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    response: z.object({ coinsEarned: z.number(), coins: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const missions = await missionProgress(ctx, profile, args.localDate);
      const mission = missions.find((m) => m.id === args.missionId);
      if (!mission) throw new Error("搵唔到呢個任務，可能已經過咗今日。");
      if (!mission.done) throw new Error("任務未完成，繼續加油！");
      if (mission.claimed) throw new Error("呢個任務獎勵已經領取咗。");
      await db.insert(schema.missionClaims).values({
        ownerKey: profile.ownerKey,
        localDate: args.localDate,
        missionId: args.missionId,
      });
      await db
        .update(schema.profiles)
        .set({ coins: profile.coins + mission.rewardCoins, updatedAt: new Date() })
        .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      ctx.invalidateQueries();
      return { coinsEarned: mission.rewardCoins, coins: profile.coins + mission.rewardCoins };
    },
  }),

  openChest: defineAction({
    description:
      "Opens a reward chest earned by finishing all three daily missions, or bought with in-game coins (never real money); odds are published and the tenth chest since a rare reward is guaranteed rare or better.",
    request: z.object({
      source: z.enum(["daily", "coins"]),
      localDate: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    }),
    response: z.object({
      rarity: z.string(),
      rewardZh: z.string(),
      rewardDesc: z.string(),
      itemId: z.string().nullable(),
      coinsEarned: z.number(),
      pity: z.number(),
      pityTriggered: z.boolean(),
    }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      await ensureStarterPack(ctx, profile.ownerKey);
      let coins = profile.coins;
      if (args.source === "daily") {
        const missions = await missionProgress(ctx, profile, args.localDate);
        if (!missions.every((m) => m.done)) {
          throw new Error("完成晒今日三個任務，先可以開每日寶箱。");
        }
        const opened = await db
          .select()
          .from(schema.chestOpens)
          .where(
            and(
              eq(schema.chestOpens.ownerKey, profile.ownerKey),
              eq(schema.chestOpens.localDate, args.localDate),
              eq(schema.chestOpens.source, "daily"),
            ),
          )
          .limit(1);
        if (opened[0]) throw new Error("今日嘅每日寶箱已經開咗，聽日再嚟啦。");
      } else {
        if (coins < CHEST_COIN_PRICE) {
          throw new Error(`金幣唔夠，開寶箱需要 ${CHEST_COIN_PRICE} 金幣（只能玩遊戲賺，唔可以用真錢買）。`);
        }
        coins -= CHEST_COIN_PRICE;
      }

      const pityTriggered = profile.chestPity + 1 >= CHEST_PITY_LIMIT;
      const rarity = rollChestRarity(profile.chestPity, Math.random());
      const invRows = await db
        .select()
        .from(schema.inventory)
        .where(eq(schema.inventory.ownerKey, profile.ownerKey));
      const ownedCosmetics = new Set(invRows.filter((r) => r.qty > 0).map((r) => r.itemId));
      const unownedCosmetics = ITEMS.filter(
        (i) => i.kind !== "consumable" && i.rarity === rarity && !ownedCosmetics.has(i.id),
      );

      let rewardZh = "";
      let rewardDesc = "";
      let itemId: string | null = null;
      let coinsEarned = 0;
      const roll = Math.random();

      if (rarity === "legendary" && unownedCosmetics.length === 0) {
        coinsEarned = 400;
        rewardZh = "傳奇金幣袋";
        rewardDesc = "獲得 400 金幣";
      } else if (rarity !== "common" && unownedCosmetics.length > 0 && roll < 0.45) {
        const item = unownedCosmetics[Math.floor(Math.random() * unownedCosmetics.length)];
        if (item) {
          itemId = item.id;
          await grantItem(ctx, profile.ownerKey, item.id, 1);
          rewardZh = item.zh;
          rewardDesc = item.desc;
        }
      }
      if (!rewardZh) {
        if (rarity === "common") {
          if (roll < 0.5) {
            coinsEarned = 30 + Math.floor(Math.random() * 31);
            rewardZh = "金幣袋";
            rewardDesc = `獲得 ${coinsEarned} 金幣`;
          } else if (roll < 0.8) {
            itemId = "hint_scroll";
            await grantItem(ctx, profile.ownerKey, itemId, 2);
            rewardZh = "提示卷 ×2";
            rewardDesc = "練習時可以用提示";
          } else {
            itemId = "challenge_ticket";
            await grantItem(ctx, profile.ownerKey, itemId, 2);
            rewardZh = "挑戰券 ×2";
            rewardDesc = "發起偷襲／復仇特別對戰";
          }
        } else if (rarity === "rare") {
          if (roll < 0.4) {
            itemId = "title_fragment";
            await grantItem(ctx, profile.ownerKey, itemId, 2);
            rewardZh = "稱號碎片 ×2";
            rewardDesc = "集齊 5 塊換一個稱號";
          } else if (roll < 0.7) {
            itemId = "streak_shield";
            await grantItem(ctx, profile.ownerKey, itemId, 1);
            rewardZh = "Streak 護盾";
            rewardDesc = "漏一日都唔斷連續紀錄";
          } else {
            itemId = "double_xp";
            await grantItem(ctx, profile.ownerKey, itemId, 1);
            rewardZh = "雙倍 XP 卡";
            rewardDesc = "下一組練習 XP 雙倍";
          }
        } else if (rarity === "epic") {
          if (roll < 0.5) {
            itemId = "revive_card";
            await grantItem(ctx, profile.ownerKey, itemId, 1);
            rewardZh = "復活卡";
            rewardDesc = "連勝挑戰答錯一次唔出局";
          } else {
            coinsEarned = 200;
            rewardZh = "史詩金幣袋";
            rewardDesc = "獲得 200 金幣";
          }
        } else {
          coinsEarned = 400;
          rewardZh = "傳奇金幣袋";
          rewardDesc = "獲得 400 金幣";
        }
      }

      const pity = rarity === "common" ? profile.chestPity + 1 : 0;
      await db
        .update(schema.profiles)
        .set({ coins: coins + coinsEarned, chestPity: pity, updatedAt: new Date() })
        .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      await db.insert(schema.chestOpens).values({
        ownerKey: profile.ownerKey,
        localDate: args.localDate,
        source: args.source,
        rarity,
        reward: rewardZh,
      });
      ctx.invalidateQueries();
      return { rarity, rewardZh, rewardDesc, itemId, coinsEarned, pity, pityTriggered };
    },
  }),

  buyItem: defineAction({
    description:
      "Buys an item or cosmetic from the shop with coins earned by playing (real money is never accepted).",
    request: z.object({ itemId: z.string().max(60) }),
    response: z.object({ ok: z.boolean(), coins: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const item = itemById(args.itemId);
      if (!item || item.price <= 0) throw new Error("呢件物品唔可以喺商店買，要靠寶箱或者解鎖。");
      if (item.kind !== "consumable" && (await itemQty(ctx, profile.ownerKey, item.id)) > 0) {
        throw new Error("你已經擁有呢件外觀啦。");
      }
      if (profile.coins < item.price) {
        throw new Error(`金幣唔夠，需要 ${item.price} 金幣，而家有 ${profile.coins}。`);
      }
      await grantItem(ctx, profile.ownerKey, item.id, 1);
      await db
        .update(schema.profiles)
        .set({ coins: profile.coins - item.price, updatedAt: new Date() })
        .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      ctx.invalidateQueries();
      return { ok: true, coins: profile.coins - item.price };
    },
  }),

  useItem: defineAction({
    description:
      "Uses a consumable item: activates a double-XP card for the next session, or consumes a hint scroll / revive card during play.",
    request: z.object({ itemId: z.enum(["double_xp", "hint_scroll", "revive_card"]) }),
    response: z.object({ ok: z.boolean(), remaining: z.number() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      await ensureStarterPack(ctx, profile.ownerKey);
      const used = await consumeItem(ctx, profile.ownerKey, args.itemId);
      if (!used) {
        const item = itemById(args.itemId);
        throw new Error(`你未有${item?.zh ?? "呢件道具"}，可以喺商店用金幣買。`);
      }
      if (args.itemId === "double_xp") {
        await db
          .update(schema.profiles)
          .set({ doubleXpSessions: profile.doubleXpSessions + 1, updatedAt: new Date() })
          .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      }
      ctx.invalidateQueries();
      return { ok: true, remaining: await itemQty(ctx, profile.ownerKey, args.itemId) };
    },
  }),

  equip: defineAction({
    description:
      "Equips an owned title or cosmetic (avatar frame, profile background, mascot outfit, answer effect) so it shows on the profile and leaderboards; empty refId unequips.",
    request: z.object({
      kind: z.enum(["title", "frame", "background", "mascot", "effect"]),
      refId: z.string().max(60),
    }),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx, args) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      if (args.refId) {
        if (args.kind === "title") {
          const rows = await db
            .select()
            .from(schema.unlocks)
            .where(
              and(
                eq(schema.unlocks.ownerKey, profile.ownerKey),
                eq(schema.unlocks.kind, "title"),
                eq(schema.unlocks.refId, args.refId),
              ),
            )
            .limit(1);
          if (!rows[0]) throw new Error("你未解鎖呢個稱號。");
        } else {
          const item = itemById(args.refId);
          if (!item || item.kind !== args.kind) throw new Error("搵唔到呢件外觀。");
          if ((await itemQty(ctx, profile.ownerKey, args.refId)) <= 0) {
            throw new Error("你未擁有呢件外觀。");
          }
        }
      }
      const patch =
        args.kind === "title"
          ? { equippedTitle: args.refId }
          : args.kind === "frame"
            ? { equippedFrame: args.refId }
            : args.kind === "background"
              ? { equippedBackground: args.refId }
              : args.kind === "mascot"
                ? { equippedMascot: args.refId }
                : { equippedEffect: args.refId };
      await db
        .update(schema.profiles)
        .set({ ...patch, updatedAt: new Date() })
        .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),

  exchangeFragments: defineAction({
    description:
      "Exchanges 5 title fragments (from reward chests) for a random title the learner has not unlocked yet.",
    request: z.object({}),
    response: z.object({ titleId: z.string(), titleZh: z.string(), rarity: z.string() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      const ownedRows = await db
        .select()
        .from(schema.unlocks)
        .where(and(eq(schema.unlocks.ownerKey, profile.ownerKey), eq(schema.unlocks.kind, "title")));
      const owned = new Set(ownedRows.map((r) => r.refId));
      const unowned = TITLES.filter((t) => !owned.has(t.id));
      if (unowned.length === 0) throw new Error("你已經集齊所有稱號啦，碎片留返之後用。");
      const used = await consumeItem(ctx, profile.ownerKey, "title_fragment", 5);
      if (!used) throw new Error("稱號碎片唔夠 5 塊，開寶箱有機會得到。");
      const title = unowned[Math.floor(Math.random() * unowned.length)];
      if (!title) throw new Error("兌換失敗，請再試一次。");
      await db.insert(schema.unlocks).values({
        ownerKey: profile.ownerKey,
        kind: "title",
        refId: title.id,
      });
      ctx.invalidateQueries();
      return { titleId: title.id, titleZh: title.zh, rarity: title.rarity };
    },
  }),

  resetProgress: defineAction({
    description:
      "Clears the learner's attempts, sessions, mistake queue, XP and streak while keeping their profile and study materials.",
    request: z.object({}),
    response: z.object({ ok: z.boolean() }),
    async handler(ctx) {
      const db = ctx.db<typeof schema>();
      const profile = await getOrCreateProfile(ctx);
      await db.delete(schema.attempts).where(eq(schema.attempts.ownerKey, profile.ownerKey));
      await db.delete(schema.sessions).where(eq(schema.sessions.ownerKey, profile.ownerKey));
      await db.delete(schema.mistakes).where(eq(schema.mistakes.ownerKey, profile.ownerKey));
      await db.delete(schema.inventory).where(eq(schema.inventory.ownerKey, profile.ownerKey));
      await db.delete(schema.unlocks).where(eq(schema.unlocks.ownerKey, profile.ownerKey));
      await db.delete(schema.missionClaims).where(eq(schema.missionClaims.ownerKey, profile.ownerKey));
      await db.delete(schema.chestOpens).where(eq(schema.chestOpens.ownerKey, profile.ownerKey));
      await db
        .update(schema.profiles)
        .set({
          xp: 0, coins: 0, streakDays: 0, lastActiveDate: null,
          equippedTitle: "", equippedFrame: "", equippedBackground: "",
          equippedMascot: "", equippedEffect: "", doubleXpSessions: 0, chestPity: 0,
          updatedAt: new Date(),
        })
        .where(eq(schema.profiles.ownerKey, profile.ownerKey));
      ctx.invalidateQueries();
      return { ok: true };
    },
  }),
} satisfies ActionsModule;
