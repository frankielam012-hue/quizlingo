import type { ApiResponse } from "./api";
import type { api } from "./api";

export type State = ApiResponse<typeof api, "getState">;
export type Profile = State["profile"];
export type Question = ApiResponse<typeof api, "startSession">["questions"][number];
export type Challenge = State["challenges"][number];
export type Material = State["materials"][number];

export interface AnswerRecord {
  qkey: string;
  answer: string;
  writingScore?: number;
}

export function localToday(): string {
  const d = new Date();
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${y}-${m}-${day}`;
}

export const SKILL_ZH: Record<string, string> = {
  vocab: "生字",
  grammar: "文法",
  reading: "閱讀",
  writing: "寫作",
  listening: "聆聽",
  integrated: "綜合能力",
};

/** One colour per skill, used everywhere the skill appears. */
export const SKILL_COLOR: Record<string, string> = {
  vocab: "#0e9f7a",
  grammar: "#8b46d6",
  reading: "#2f7fe0",
  writing: "#e0523c",
  listening: "#d98a00",
  integrated: "#3b2fb8",
};

export const QTYPE_ZH: Record<string, string> = {
  mcq: "選擇題",
  fill: "填空",
  cloze: "完形填空",
  error: "改錯",
  matching: "配對",
  ordering: "排序",
  short: "短答",
  writing: "寫作",
  listening: "聆聽",
};

export const MODE_ZH: Record<string, string> = {
  commute: "通勤模式",
  deep: "深造模式",
  exam: "考試模式",
  review: "錯題重溫",
  placement: "程度測試",
  skill: "專項練習",
  challenge: "朋友對戰",
  boss: "Boss 關",
  assistant: "聊天記錄",
};

export const LEVEL_ZH: Record<number, string> = {
  1: "初級",
  2: "中級",
  3: "高級",
};

export function explanationFor(
  q: { explanationEn: string; explanationZh: string },
  lang: string,
): string {
  if (lang === "en") return q.explanationEn || q.explanationZh;
  if (lang === "zh") return q.explanationZh || q.explanationEn;
  return [q.explanationZh, q.explanationEn].filter(Boolean).join("\n");
}

function normalize(s: string): string {
  return s.toLowerCase().trim().replace(/[.!?,;:'"]/g, "").replace(/\s+/g, " ");
}

/** Mirror of the server grader, for instant feedback during a session. */
export function gradeLocal(q: Question, userAnswer: string, writingScore?: number): boolean {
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
        return q.pairs.every((pair) => pair[0] !== undefined && given[pair[0]] === pair[1]);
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

/** Stable per-question shuffle so option order varies but never jumps around. */
export function seededShuffle<T>(items: T[], seed: string): T[] {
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
  return arr;
}

/** Boss battle hearts; wrong answers cost one, a 4-combo refills one. */
export const BOSS_PLAYER_HEARTS = 5;

/**
 * Damage one correct answer deals to a boss. Mirror of
 * `bossDamage` in server/src/game.ts — the server replays the same
 * formula to decide the verdict, so keep the two in sync.
 */
export function bossDamage(questionLevel: number, combo: number, weaknessHit: boolean): number {
  let dmg = 16 + questionLevel * 4;
  if (combo >= 5) dmg *= 2;
  else if (combo >= 3) dmg *= 1.5;
  if (weaknessHit) dmg *= 1.25;
  return Math.round(dmg);
}

export function formatClock(totalSec: number): string {
  const m = Math.floor(totalSec / 60);
  const s = totalSec % 60;
  return `${m}:${String(s).padStart(2, "0")}`;
}

export type Game = State["game"];
export type GameItem = Game["items"][number];
export type GameTitle = Game["titles"][number];
export type Mission = Game["missions"][number];
export type Zone = Game["zones"][number];
export type GameSummary = ApiResponse<typeof api, "submitSession">["game"];

export const RARITY_ZH: Record<string, string> = {
  common: "普通",
  rare: "稀有",
  epic: "史詩",
  legendary: "傳奇",
};

export const RARITY_COLOR: Record<string, string> = {
  common: "var(--dim)",
  rare: "#2f7fe0",
  epic: "#8b46d6",
  legendary: "#e08a00",
};

export const LEAGUE_COLOR: Record<string, string> = {
  bronze: "#b0763c",
  silver: "#8d99ae",
  gold: "#e0a800",
  platinum: "#17b890",
  diamond: "#2f9fe0",
  king: "#d63d29",
};

// Tiny WebAudio bleeps for instant feedback — no audio assets needed.
let audioCtx: AudioContext | null = null;
function tone(freq: number, startOffset: number, duration: number, type: OscillatorType = "sine") {
  try {
    audioCtx ??= new AudioContext();
    const ctx = audioCtx;
    if (ctx.state === "suspended") void ctx.resume();
    const osc = ctx.createOscillator();
    const gain = ctx.createGain();
    const t = ctx.currentTime + startOffset;
    osc.type = type;
    osc.frequency.setValueAtTime(freq, t);
    gain.gain.setValueAtTime(0.12, t);
    gain.gain.exponentialRampToValueAtTime(0.001, t + duration);
    osc.connect(gain).connect(ctx.destination);
    osc.start(t);
    osc.stop(t + duration);
  } catch {
    // Sound is a bonus; never break answering.
  }
}

export function playCorrect(combo = 1): void {
  const base = 523 + Math.min(combo, 10) * 30;
  tone(base, 0, 0.12);
  tone(base * 1.335, 0.07, 0.16);
  if (combo >= 5) tone(base * 1.6, 0.14, 0.2);
}

export function playWrong(): void {
  tone(220, 0, 0.18, "triangle");
  tone(185, 0.09, 0.22, "triangle");
}

export function playLevelUp(): void {
  [523, 659, 784, 1047].forEach((f, i) => tone(f, i * 0.11, 0.28));
}

export function playChest(): void {
  [392, 523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.08, 0.3));
}

export function buzz(pattern: number | number[]): void {
  try {
    navigator.vibrate?.(pattern);
  } catch {
    // ignore
  }
}
