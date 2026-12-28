// Quizlingo game layer catalogs and pure rules: account/skill levels,
// weekly league tiers, titles, items & cosmetics, knowledge cards, the
// adventure map, daily missions, events and the reward chest. Everything
// here is earned by playing — coins and chests can never be bought with
// real money, and items never change challenge scoring (fairness: every
// entrant answers the same set under the same rules).

export type Rarity = "common" | "rare" | "epic" | "legendary";
export const RARITY_ZH: Record<Rarity, string> = {
  common: "普通",
  rare: "稀有",
  epic: "史詩",
  legendary: "傳奇",
};

// ---------- account level & ranks ----------

// XP needed to go from level n to n+1 grows gently so early levels pop
// quickly on the commute and later ones feel earned.
export function xpForLevel(level: number): number {
  // cumulative XP required to *reach* `level` (level 1 = 0)
  let total = 0;
  for (let n = 1; n < level; n++) total += 200 + (n - 1) * 100;
  return total;
}

export interface LevelInfo {
  level: number;
  rank: string;
  xpIntoLevel: number;
  xpForNext: number;
  progressPct: number;
}

const RANKS: { minLevel: number; zh: string }[] = [
  { minLevel: 1, zh: "新手" },
  { minLevel: 3, zh: "學徒" },
  { minLevel: 6, zh: "挑戰者" },
  { minLevel: 10, zh: "精英" },
  { minLevel: 15, zh: "大師" },
  { minLevel: 22, zh: "傳奇" },
];

export function accountLevel(totalXp: number): LevelInfo {
  let level = 1;
  while (xpForLevel(level + 1) <= totalXp) level++;
  const floor = xpForLevel(level);
  const ceil = xpForLevel(level + 1);
  const rank = [...RANKS].reverse().find((r) => level >= r.minLevel)?.zh ?? "新手";
  return {
    level,
    rank,
    xpIntoLevel: totalXp - floor,
    xpForNext: ceil - floor,
    progressPct: Math.min(100, Math.round(((totalXp - floor) / (ceil - floor)) * 100)),
  };
}

export function nextRankUnlock(level: number): string | null {
  const next = RANKS.find((r) => r.minLevel > level);
  return next ? `Lv${next.minLevel} 解鎖段位「${next.zh}」` : null;
}

// Skill levels use a smaller curve; skill XP is derived from correct
// answers weighted by question difficulty.
export function skillLevel(skillXp: number): LevelInfo {
  let level = 1;
  const need = (n: number) => 100 + (n - 1) * 60;
  let rest = skillXp;
  while (rest >= need(level)) {
    rest -= need(level);
    level++;
  }
  return {
    level,
    rank: "",
    xpIntoLevel: rest,
    xpForNext: need(level),
    progressPct: Math.min(100, Math.round((rest / need(level)) * 100)),
  };
}

// ---------- weekly league ----------

export const LEAGUE_TIERS: { id: string; zh: string; minWeeklyXp: number }[] = [
  { id: "bronze", zh: "青銅", minWeeklyXp: 0 },
  { id: "silver", zh: "白銀", minWeeklyXp: 400 },
  { id: "gold", zh: "黃金", minWeeklyXp: 2200 },
  { id: "platinum", zh: "鉑金", minWeeklyXp: 1500 },
  { id: "diamond", zh: "鑽石", minWeeklyXp: 2200 },
  { id: "king", zh: "王者", minWeeklyXp: 3200 },
];

export function leagueTier(weeklyXp: number): { id: string; zh: string; nextZh: string | null; xpToNext: number } {
  let current = LEAGUE_TIERS[0] ?? { id: "bronze", zh: "青銅", minWeeklyXp: 0 };
  for (const tier of LEAGUE_TIERS) if (weeklyXp >= tier.minWeeklyXp) current = tier;
  const next = LEAGUE_TIERS.find((t) => t.minWeeklyXp > weeklyXp);
  return {
    id: current.id,
    zh: current.zh,
    nextZh: next?.zh ?? null,
    xpToNext: next ? next.minWeeklyXp - weeklyXp : 0,
  };
}

// ---------- titles ----------

export interface Metrics {
  totalCorrect: number;
  totalAnswered: number;
  accuracy: number;
  streakDays: number;
  sessions: number;
  commuteSessions: number;
  masteredMistakes: number;
  challengeEntries: number;
  challengeWins: number;
  perfectSessions: number;
  skillCorrect: Record<string, number>;
  accountLevel: number;
  cardsOwned: number;
  bossClears: number;
}

export interface TitleDef {
  id: string;
  zh: string;
  rarity: Rarity;
  how: string;
  metric: (m: Metrics) => number;
  target: number;
}

export const TITLES: TitleDef[] = [
  { id: "first-steps", zh: "初出茅廬", rarity: "common", how: "完成第一組練習", target: 1, metric: (m) => m.sessions },
  { id: "commute-warrior", zh: "通勤戰士", rarity: "rare", how: "完成 10 組通勤練習", target: 10, metric: (m) => m.commuteSessions },
  { id: "vocab-collector", zh: "詞彙收藏家", rarity: "rare", how: "生字題答啱 50 條", target: 50, metric: (m) => m.skillCorrect.vocab ?? 0 },
  { id: "grammar-hunter", zh: "文法獵人", rarity: "rare", how: "文法題答啱 50 條", target: 50, metric: (m) => m.skillCorrect.grammar ?? 0 },
  { id: "reading-gale", zh: "閱讀疾風", rarity: "rare", how: "閱讀題答啱 40 條", target: 40, metric: (m) => m.skillCorrect.reading ?? 0 },
  { id: "listening-radar", zh: "聆聽雷達", rarity: "rare", how: "聆聽題答啱 30 條", target: 30, metric: (m) => m.skillCorrect.listening ?? 0 },
  { id: "writing-craftsman", zh: "作文工匠", rarity: "epic", how: "寫作題完成 15 條", target: 15, metric: (m) => m.skillCorrect.writing ?? 0 },
  { id: "mistake-ender", zh: "錯題終結者", rarity: "epic", how: "令 20 條錯題畢業", target: 20, metric: (m) => m.masteredMistakes },
  { id: "streak-king", zh: "連勝王", rarity: "epic", how: "連續學習 14 日", target: 14, metric: (m) => m.streakDays },
  { id: "seven-unbeaten", zh: "七日不敗", rarity: "rare", how: "連續學習 7 日", target: 7, metric: (m) => m.streakDays },
  { id: "hundred-slash", zh: "百題斬", rarity: "rare", how: "累計答啱 100 條題", target: 100, metric: (m) => m.totalCorrect },
  { id: "thousand-slash", zh: "千題斬", rarity: "legendary", how: "累計答啱 1000 條題", target: 1000, metric: (m) => m.totalCorrect },
  { id: "perfect-week", zh: "完美一組", rarity: "epic", how: "一組練習全對 5 次", target: 5, metric: (m) => m.perfectSessions },
  { id: "duel-champion", zh: "對戰冠軍", rarity: "epic", how: "挑戰排行榜攞第一 5 次", target: 5, metric: (m) => m.challengeWins },
  { id: "all-rounder", zh: "全能挑戰者", rarity: "epic", how: "六個技能各答啱 20 條", target: 6, metric: (m) => Object.values(m.skillCorrect).filter((n) => n >= 20).length },
  { id: "card-master", zh: "圖鑑收藏家", rarity: "epic", how: "收集 24 張知識卡", target: 24, metric: (m) => m.cardsOwned },
  { id: "boss-slayer", zh: "Boss 剋星", rarity: "legendary", how: "擊敗 12 個章節 Boss", target: 12, metric: (m) => m.bossClears },
  { id: "dse-conqueror", zh: "DSE 征服者", rarity: "legendary", how: "帳戶達到 Lv15 大師", target: 15, metric: (m) => m.accountLevel },
];

// ---------- items & cosmetics ----------

export type ItemKind = "consumable" | "frame" | "background" | "mascot" | "effect";

export interface ItemDef {
  id: string;
  zh: string;
  kind: ItemKind;
  rarity: Rarity;
  desc: string;
  price: number; // coins; 0 = not sold in shop (chest / unlock only)
  icon: string; // lucide icon key resolved on the client
}

export const ITEMS: ItemDef[] = [
  // consumables
  { id: "streak_shield", zh: "Streak 護盾", kind: "consumable", rarity: "rare", desc: "漏咗一日都唔斷連續紀錄，自動使用", price: 60, icon: "shield" },
  { id: "double_xp", zh: "雙倍 XP 卡", kind: "consumable", rarity: "rare", desc: "下一組練習 XP 雙倍", price: 80, icon: "zap" },
  { id: "hint_scroll", zh: "提示卷", kind: "consumable", rarity: "common", desc: "練習時俾提示，嗰題 XP 減半（對戰唔可以用）", price: 25, icon: "lightbulb" },
  { id: "revive_card", zh: "復活卡", kind: "consumable", rarity: "epic", desc: "連勝挑戰答錯一次唔即刻出局", price: 100, icon: "heart" },
  { id: "challenge_ticket", zh: "挑戰券", kind: "consumable", rarity: "common", desc: "發起偷襲／復仇特別對戰", price: 30, icon: "ticket" },
  { id: "title_fragment", zh: "稱號碎片", kind: "consumable", rarity: "rare", desc: "集齊 5 塊可以換一個未擁有嘅稱號", price: 0, icon: "puzzle" },
  // avatar frames
  { id: "frame_bronze", zh: "青銅頭像框", kind: "frame", rarity: "common", desc: "低調嘅青銅光澤", price: 120, icon: "frame" },
  { id: "frame_silver", zh: "白銀頭像框", kind: "frame", rarity: "rare", desc: "閃亮白銀邊框", price: 250, icon: "frame" },
  { id: "frame_gold", zh: "黃金頭像框", kind: "frame", rarity: "epic", desc: "王者專屬金框", price: 500, icon: "crown" },
  { id: "frame_rainbow", zh: "彩虹頭像框", kind: "frame", rarity: "legendary", desc: "寶箱限定彩虹框", price: 0, icon: "rainbow" },
  // profile backgrounds
  { id: "bg_forest", zh: "詞彙森林背景", kind: "background", rarity: "common", desc: "清新綠色森林", price: 150, icon: "trees" },
  { id: "bg_harbor", zh: "閱讀海港背景", kind: "background", rarity: "rare", desc: "黃昏海港色調", price: 300, icon: "waves" },
  { id: "bg_night", zh: "星空電台背景", kind: "background", rarity: "epic", desc: "深夜星空", price: 450, icon: "moon" },
  // mascot outfits （小Q — Quizlingo's own book sprite)
  { id: "mascot_scarf", zh: "小Q 紅圍巾", kind: "mascot", rarity: "common", desc: "俾吉祥物小Q戴條圍巾", price: 100, icon: "shirt" },
  { id: "mascot_cap", zh: "小Q 棒球帽", kind: "mascot", rarity: "rare", desc: "運動風棒球帽", price: 220, icon: "hardhat" },
  { id: "mascot_cape", zh: "小Q 英雄斗篷", kind: "mascot", rarity: "epic", desc: "Boss 剋星斗篷", price: 480, icon: "sparkles" },
  // answer effects
  { id: "effect_sparkle", zh: "閃閃答題特效", kind: "effect", rarity: "common", desc: "答啱時閃閃發光", price: 90, icon: "sparkle" },
  { id: "effect_confetti", zh: "彩紙答題特效", kind: "effect", rarity: "rare", desc: "答啱時彩紙紛飛", price: 240, icon: "party" },
  { id: "effect_stars", zh: "星星答題特效", kind: "effect", rarity: "epic", desc: "答啱時星星環繞", price: 420, icon: "star" },
];

export const itemById = (id: string): ItemDef | undefined => ITEMS.find((i) => i.id === id);

// ---------- knowledge cards & badges ----------

export interface CardDef {
  id: string;
  skill: string;
  zh: string;
  en: string;
  fact: string;
  rarity: Rarity;
}

const CARD_SETS: Record<string, [string, string, string][]> = {
  vocab: [
    ["片語動詞卡", "Phrasal Verbs", "put off = 延期；look forward to = 期待"],
    ["同義詞卡", "Synonyms", "essential ≈ necessary；rapid ≈ fast"],
    ["反義詞卡", "Antonyms", "generous ↔ mean；ancient ↔ modern"],
    ["字根卡", "Word Roots", "port = 攜帶（transport, import）"],
    ["搭配詞卡", "Collocations", "make a decision；take a photo"],
    ["學術詞彙卡", "Academic Words", "analyse, evidence, significant"],
  ],
  grammar: [
    ["時態卡", "Tenses", "過去完成式：had + past participle"],
    ["被動語態卡", "Passive Voice", "be + past participle"],
    ["條件句卡", "Conditionals", "If + past, would + verb"],
    ["關係子句卡", "Relative Clauses", "who / which / that / whose"],
    ["情態動詞卡", "Modals", "must 後面用動詞原形"],
    ["倒裝句卡", "Inversion", "Never have I seen such a thing."],
  ],
  reading: [
    ["主旨卡", "Main Idea", "先睇首尾段搵中心思想"],
    ["推論卡", "Inference", "答案要由文本證據推斷"],
    ["詞義猜測卡", "Word Guessing", "用上下文估生字意思"],
    ["作者態度卡", "Tone", "留意形容詞判斷立場"],
    ["細節定位卡", "Detail Hunt", "用關鍵字返文本定位"],
    ["段落功能卡", "Paragraph Purpose", "每段都有佢嘅任務"],
  ],
  writing: [
    ["開首卡", "Openings", "用問題或者驚人事實開頭"],
    ["連接詞卡", "Linking Words", "however, moreover, therefore"],
    ["段落結構卡", "PEEL", "Point → Evidence → Explain → Link"],
    ["結尾卡", "Conclusions", "重申立場 + 展望"],
    ["句式變化卡", "Sentence Variety", "長短句交替更有節奏"],
    ["正式語氣卡", "Formal Tone", "避免縮寫同俚語"],
  ],
  listening: [
    ["數字陷阱卡", "Number Traps", "留意改口：原本…改為…"],
    ["地點線索卡", "Place Clues", "背景聲同稱呼透露地點"],
    ["態度語調卡", "Intonation", "升調多數係疑問或驚訝"],
    ["同義轉換卡", "Paraphrase", "題目用字同錄音唔會完全一樣"],
    ["次序卡", "Sequence", "first, then, finally 標示流程"],
    ["重點預測卡", "Prediction", "聽之前先估答案類型"],
  ],
  integrated: [
    ["資料整合卡", "Data File", "先分清邊啲資料有用"],
    ["格式卡", "Formats", "電郵、報告、文章格式各不同"],
    ["語氣配對卡", "Register", "讀者決定語氣正式程度"],
    ["抄襲陷阱卡", "Paraphrasing", "要用自己文字改寫"],
    ["圖表解讀卡", "Charts", "先睇標題、單位、趨勢"],
    ["綜合寫作卡", "Synthesis", "合併多份資料成一篇"],
  ],
};

export const CARDS: CardDef[] = Object.entries(CARD_SETS).flatMap(([skill, cards]) =>
  cards.map(([zh, en, fact], i) => ({
    id: `card-${skill}-${i + 1}`,
    skill,
    zh,
    en,
    fact,
    rarity: (i >= 5 ? "epic" : i >= 3 ? "rare" : "common") as Rarity,
  })),
);

// A new card in a skill set unlocks every 4 correct answers in that skill.
export const CARD_EVERY = 4;

// Grammar badge wall milestones (grammar correct count).
export const BADGES: { id: string; zh: string; target: number }[] = [
  { id: "badge-grammar-10", zh: "文法新星", target: 10 },
  { id: "badge-grammar-25", zh: "文法能手", target: 25 },
  { id: "badge-grammar-50", zh: "文法達人", target: 50 },
  { id: "badge-grammar-100", zh: "文法宗師", target: 100 },
  { id: "badge-grammar-200", zh: "文法傳說", target: 200 },
];

// ---------- adventure map: 12 chapters, one original boss each ----------
//
// Chapters run shallow to deep across the six skills, then a second,
// harder lap, ending at the DSE tower. The original six zone ids
// (forest/castle/harbor/radio/workshop/tower) keep their ids and
// skills so existing progress maps onto the new chapters untouched;
// canyon/swamp/maze/library/station/arena are the new chapters woven
// between them. Boss portraits are original generated artwork shipped
// as client assets (boss-<id>.webp).

export interface ZoneDef {
  id: string;
  chapter: number;
  skill: string;
  zh: string;
  bossZh: string;
  bossPersonality: string;
  bossHp: number;
  desc: string;
  icon: string;
  // correct answers in the skill needed to reach each of 5 stages
  stageTargets: number[];
  // first-clear coin bonus (on top of the fragment + knowledge card)
  rewardCoins: number;
}

export const ZONES: ZoneDef[] = [
  { id: "forest", chapter: 1, skill: "vocab", zh: "詞彙森林", bossZh: "古樹守衛", bossPersonality: "溫和但固執，最鍾意考你生字嘅根源。", bossHp: 110, desc: "收集生字，穿越森林", icon: "trees", stageTargets: [5, 15, 30, 50, 80], rewardCoins: 50 },
  { id: "castle", chapter: 2, skill: "grammar", zh: "文法城堡", bossZh: "時態騎士", bossPersonality: "講究秩序，時態錯一格都唔會放過。", bossHp: 130, desc: "攻克文法規則嘅城牆", icon: "castle", stageTargets: [5, 15, 30, 50, 80], rewardCoins: 60 },
  { id: "harbor", chapter: 3, skill: "reading", zh: "閱讀海港", bossZh: "迷霧船長", bossPersonality: "神出鬼沒，要喺迷霧入面搵到線索。", bossHp: 150, desc: "喺文章大海航行", icon: "ship", stageTargets: [4, 12, 24, 40, 64], rewardCoins: 70 },
  { id: "radio", chapter: 4, skill: "listening", zh: "聆聽電台", bossZh: "雜音 DJ", bossPersonality: "節奏感極強，專登放雜音干擾你。", bossHp: 160, desc: "捕捉每一個聲音細節", icon: "radio", stageTargets: [3, 9, 18, 30, 48], rewardCoins: 80 },
  { id: "workshop", chapter: 5, skill: "writing", zh: "作文工房", bossZh: "墨水魔像", bossPersonality: "沉默寡言，但一出手就係滿紙墨水。", bossHp: 170, desc: "鍛造你嘅英文寫作", icon: "pen", stageTargets: [2, 6, 12, 20, 32], rewardCoins: 90 },
  { id: "canyon", chapter: 6, skill: "integrated", zh: "綜合峽谷", bossZh: "雙頭巨魔", bossPersonality: "兩個頭成日意見不合，要同時應付兩邊。", bossHp: 190, desc: "整合資料，穿越峽谷", icon: "mountain", stageTargets: [3, 9, 18, 30, 48], rewardCoins: 110 },
  { id: "swamp", chapter: 7, skill: "vocab", zh: "同義詞沼澤", bossZh: "變色蜥蜴王", bossPersonality: "擅長變色偽裝，同義詞真假難分。", bossHp: 210, desc: "進階生字，分辨近義詞", icon: "leaf", stageTargets: [90, 110, 135, 165, 200], rewardCoins: 130 },
  { id: "maze", chapter: 8, skill: "grammar", zh: "句子迷宮", bossZh: "標點蜘蛛后", bossPersonality: "優雅而危險，成個迷宮都係佢織嘅。", bossHp: 230, desc: "進階文法，走出句子迷宮", icon: "bug", stageTargets: [90, 110, 135, 165, 200], rewardCoins: 150 },
  { id: "library", chapter: 9, skill: "reading", zh: "推理圖書館", bossZh: "謎語貓頭鷹", bossPersonality: "博學多才，只肯用謎語同人講嘢。", bossHp: 250, desc: "進階閱讀，推理作者意圖", icon: "book", stageTargets: [72, 88, 108, 132, 160], rewardCoins: 170 },
  { id: "station", chapter: 10, skill: "listening", zh: "速度車站", bossZh: "快嘴鸚鵡", bossPersonality: "講嘢快過火車，漏聽一隻字就追唔返。", bossHp: 260, desc: "進階聆聽，追上高速廣播", icon: "train", stageTargets: [56, 68, 84, 104, 128], rewardCoins: 190 },
  { id: "arena", chapter: 11, skill: "writing", zh: "議論競技場", bossZh: "辯論獅王", bossPersonality: "氣勢逼人，論點唔夠力就會被吼退。", bossHp: 280, desc: "進階寫作，議論文對決", icon: "mic", stageTargets: [40, 48, 60, 76, 96], rewardCoins: 220 },
  { id: "tower", chapter: 12, skill: "integrated", zh: "DSE 終極塔", bossZh: "終極考官魔王", bossPersonality: "集齊所有技能嘅最終考驗，冷靜而強大。", bossHp: 320, desc: "全技能綜合，登頂挑戰", icon: "tower", stageTargets: [56, 68, 84, 104, 128], rewardCoins: 300 },
];

export const zoneById = (id: string): ZoneDef | undefined => ZONES.find((z) => z.id === id);

/**
 * Legacy boss sessions stored the *skill* in `note` (the old six-zone
 * map had one boss per skill). Map those onto the original zone for
 * that skill so old clears survive the 12-chapter expansion. New
 * sessions store the zone name and record clears in `unlocks`.
 */
export const LEGACY_BOSS_ZONE_BY_SKILL: Record<string, string> = {
  vocab: "forest",
  grammar: "castle",
  reading: "harbor",
  listening: "radio",
  writing: "workshop",
  integrated: "tower",
};

// ---------- boss battle rules ----------
//
// Answering correctly damages the boss; combo streaks crit; hitting
// the boss's weakness skill deals bonus damage. A wrong answer lets
// the boss counterattack for one heart — gentle on purpose: hearts
// refill on a 4-combo, losing costs nothing but the retry, and XP /
// coins for the answers still count either way.

export const BOSS_PLAYER_HEARTS = 5;
export const BOSS_QUESTION_COUNT = 15;

export function bossDamage(questionLevel: number, combo: number, weaknessHit: boolean): number {
  let dmg = 16 + questionLevel * 4; // 20 / 24 / 28 by difficulty
  if (combo >= 5) dmg *= 2; // crit
  else if (combo >= 3) dmg *= 1.5; // crit
  if (weaknessHit) dmg *= 1.25;
  return Math.round(dmg);
}

export interface BossBattleResult {
  won: boolean;
  damageDealt: number;
  heartsLeft: number;
  stars: number; // 0 when not cleared; 1-3 by hearts remaining
}

/** Replay a graded boss set in answer order — the server's verdict. */
export function simulateBossBattle(
  zone: ZoneDef,
  graded: { level: number; skill: string; correct: boolean }[],
): BossBattleResult {
  let hp = zone.bossHp;
  let hearts = BOSS_PLAYER_HEARTS;
  let combo = 0;
  let damageDealt = 0;
  for (const g of graded) {
    if (hp <= 0 || hearts <= 0) break;
    if (g.correct) {
      combo++;
      const weaknessHit = zone.chapter === 12 || g.skill === zone.skill;
      const dmg = bossDamage(g.level, combo, weaknessHit);
      damageDealt += dmg;
      hp -= dmg;
      if (combo % 4 === 0) hearts = Math.min(BOSS_PLAYER_HEARTS, hearts + 1);
    } else {
      combo = 0;
      hearts--;
    }
  }
  const won = hp <= 0;
  return {
    won,
    damageDealt,
    heartsLeft: Math.max(0, hearts),
    stars: won ? (hearts >= 4 ? 3 : hearts >= 2 ? 2 : 1) : 0,
  };
}

// ---------- daily missions ----------

export interface MissionDef {
  id: string;
  zh: string;
  target: number;
  rewardCoins: number;
  // progress key computed from today's activity
  metric: "correct" | "answered" | "reviewFixed" | "listening" | "challenge" | "combo" | "skillCorrect" | "sessions";
  skill?: string;
}

const MISSION_POOL: MissionDef[] = [
  { id: "correct-20", zh: "今日答啱 20 題", target: 20, rewardCoins: 40, metric: "correct" },
  { id: "correct-12", zh: "今日答啱 12 題", target: 12, rewardCoins: 25, metric: "correct" },
  { id: "answered-25", zh: "今日完成 25 題", target: 25, rewardCoins: 35, metric: "answered" },
  { id: "review-5", zh: "修正 5 條舊錯題", target: 5, rewardCoins: 45, metric: "reviewFixed" },
  { id: "listening-2", zh: "完成 2 條聆聽題", target: 2, rewardCoins: 30, metric: "listening" },
  { id: "challenge-1", zh: "向朋友挑戰一次", target: 1, rewardCoins: 40, metric: "challenge" },
  { id: "combo-8", zh: "一組入面連續答啱 8 題", target: 8, rewardCoins: 50, metric: "combo" },
  { id: "vocab-8", zh: "生字題答啱 8 條", target: 8, rewardCoins: 30, metric: "skillCorrect", skill: "vocab" },
  { id: "grammar-8", zh: "文法題答啱 8 條", target: 8, rewardCoins: 30, metric: "skillCorrect", skill: "grammar" },
  { id: "reading-6", zh: "閱讀題答啱 6 條", target: 6, rewardCoins: 30, metric: "skillCorrect", skill: "reading" },
  { id: "sessions-2", zh: "完成 2 組練習", target: 2, rewardCoins: 35, metric: "sessions" },
];

function seededPick<T>(items: T[], seed: string, count: number): T[] {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i++) {
    h ^= seed.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  let state = h >>> 0;
  const rng = () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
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
  return arr.slice(0, count);
}

/** Exactly three personalised missions a day — no overwhelming list. */
export function dailyMissions(ownerKey: string, localDate: string, weakSkills: string[]): MissionDef[] {
  const picked = seededPick(MISSION_POOL, `missions-${ownerKey}-${localDate}`, 3);
  // Make sure at least one mission targets a weak skill when possible.
  const weak = weakSkills[0];
  if (weak && !picked.some((m) => m.skill === weak)) {
    const weakMission = MISSION_POOL.find((m) => m.skill === weak);
    if (weakMission) picked[2] = weakMission;
  }
  return picked;
}

// ---------- events ----------

export interface GameEvent {
  id: string;
  zh: string;
  desc: string;
  xpMultiplier: number;
  skill?: string;
}

export function activeEvents(localDate: string, examDate: string | null): GameEvent[] {
  const events: GameEvent[] = [];
  const date = new Date(`${localDate}T00:00:00Z`);
  const dow = date.getUTCDay();
  const month = date.getUTCMonth() + 1;
  if (dow === 0 || dow === 6) {
    events.push({ id: "weekend-double", zh: "週末雙倍 XP", desc: "星期六日所有練習 XP 雙倍", xpMultiplier: 2 });
  }
  if (examDate) {
    const days = Math.round(
      (new Date(`${examDate}T00:00:00Z`).getTime() - date.getTime()) / 86400000,
    );
    if (days >= 0 && days <= 30) {
      events.push({
        id: "exam-countdown",
        zh: `考試倒數 ${days} 日`,
        desc: "衝刺期 XP +50%，每日解鎖一個複習重點",
        xpMultiplier: 1.5,
      });
    }
  }
  if (month === 12) {
    events.push({ id: "christmas-vocab", zh: "聖誕詞彙戰", desc: "12 月生字題 XP 雙倍", xpMultiplier: 2, skill: "vocab" });
  } else if (month === 1) {
    events.push({ id: "new-year-writing", zh: "新年作文挑戰", desc: "1 月寫作題 XP 雙倍", xpMultiplier: 2, skill: "writing" });
  } else if (month === 4 || month === 5) {
    events.push({ id: "dse-sprint", zh: "DSE 衝刺月", desc: "綜合能力題 XP 雙倍", xpMultiplier: 2, skill: "integrated" });
  }
  return events;
}

/** Combined XP multiplier for one answer (events stack multiplicatively, capped). */
export function eventMultiplier(events: GameEvent[], skill: string): number {
  let mult = 1;
  for (const e of events) {
    if (!e.skill || e.skill === skill) mult *= e.xpMultiplier;
  }
  return Math.min(mult, 4);
}

// ---------- reward chest ----------

// Published odds. The chest is earned by finishing daily missions or
// bought with in-game coins only — never real money. Pity: the 10th
// chest since the last rare-or-better reward is guaranteed rare+.
export const CHEST_ODDS: { rarity: Rarity; pct: number; zh: string }[] = [
  { rarity: "common", pct: 55, zh: "金幣或普通道具" },
  { rarity: "rare", pct: 30, zh: "稀有道具、稱號碎片或外觀" },
  { rarity: "epic", pct: 12, zh: "史詩道具或外觀" },
  { rarity: "legendary", pct: 3, zh: "傳奇外觀或大量金幣" },
];
export const CHEST_COIN_PRICE = 100;
export const CHEST_PITY_LIMIT = 10;

export function rollChestRarity(pityCount: number, rand: number): Rarity {
  if (pityCount + 1 >= CHEST_PITY_LIMIT) {
    // guaranteed rare or better, weighted within rare+
    return rand < 0.07 ? "legendary" : rand < 0.33 ? "epic" : "rare";
  }
  if (rand < 0.03) return "legendary";
  if (rand < 0.15) return "epic";
  if (rand < 0.45) return "rare";
  return "common";
}
