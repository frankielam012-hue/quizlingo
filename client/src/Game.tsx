// Quizlingo game layer UI: mascot, skill icons, level bar, missions,
// chest, league, adventure map, titles, backpack/shop and collection.
// Visual-first: icons, rings and bars carry the information; copy stays
// to a title plus at most one short line. Coins/chests are earned by
// playing only — never real money.

import { useState, type ReactNode } from "react";
import { useMutation, useQueryClient } from "@tanstack/react-query";
import {
  Backpack,
  Book,
  BookOpen,
  Bug,
  Castle,
  Check,
  Coins,
  Crown,
  Eye,
  Flame,
  Frame,
  Gem,
  Gift,
  HardHat,
  Headphones,
  Heart,
  Leaf,
  Lightbulb,
  Lock,
  Medal,
  Mic,
  Moon,
  Mountain,
  PackageOpen,
  PartyPopper,
  PenLine,
  Puzzle,
  Radio,
  Rainbow,
  Shield,
  Ship,
  Shirt,
  Sparkle,
  Sparkles,
  Star,
  Swords,
  Ticket,
  TrainFront,
  Trees,
  Trophy,
  Waves,
  X,
  Zap,
} from "lucide-react";
import { api } from "./api";
import adventureMap from "./assets/adventure-map.webp";
import bossForest from "./assets/boss-forest.webp";
import bossCastle from "./assets/boss-castle.webp";
import bossHarbor from "./assets/boss-harbor.webp";
import bossRadio from "./assets/boss-radio.webp";
import bossWorkshop from "./assets/boss-workshop.webp";
import bossCanyon from "./assets/boss-canyon.webp";
import bossSwamp from "./assets/boss-swamp.webp";
import bossMaze from "./assets/boss-maze.webp";
import bossLibrary from "./assets/boss-library.webp";
import bossStation from "./assets/boss-station.webp";
import bossArena from "./assets/boss-arena.webp";
import bossTower from "./assets/boss-tower.webp";

/** Original generated portrait per chapter boss, keyed by zone id. */
export const BOSS_IMAGES: Record<string, string> = {
  forest: bossForest,
  castle: bossCastle,
  harbor: bossHarbor,
  radio: bossRadio,
  workshop: bossWorkshop,
  canyon: bossCanyon,
  swamp: bossSwamp,
  maze: bossMaze,
  library: bossLibrary,
  station: bossStation,
  arena: bossArena,
  tower: bossTower,
};
import {
  LEAGUE_COLOR,
  RARITY_COLOR,
  RARITY_ZH,
  SKILL_COLOR,
  SKILL_ZH,
  localToday,
  playChest,
  type Game,
  type State,
  type Zone,
} from "./lib";

const ITEM_ICONS: Record<string, ReactNode> = {
  shield: <Shield size={22} />,
  zap: <Zap size={22} />,
  lightbulb: <Lightbulb size={22} />,
  heart: <Heart size={22} />,
  ticket: <Ticket size={22} />,
  puzzle: <Puzzle size={22} />,
  frame: <Frame size={22} />,
  crown: <Crown size={22} />,
  rainbow: <Rainbow size={22} />,
  trees: <Trees size={22} />,
  waves: <Waves size={22} />,
  moon: <Moon size={22} />,
  shirt: <Shirt size={22} />,
  hardhat: <HardHat size={22} />,
  sparkles: <Sparkles size={22} />,
  sparkle: <Sparkle size={22} />,
  party: <PartyPopper size={22} />,
  star: <Star size={22} />,
};

/** One icon per skill — the same glyph everywhere the skill appears. */
export function SkillIcon({ skill, size = 22 }: { skill: string; size?: number }) {
  const props = { size, "aria-hidden": true } as const;
  switch (skill) {
    case "vocab":
      return <BookOpen {...props} />;
    case "grammar":
      return <Puzzle {...props} />;
    case "reading":
      return <Eye {...props} />;
    case "writing":
      return <PenLine {...props} />;
    case "listening":
      return <Headphones {...props} />;
    default:
      return <Star {...props} />;
  }
}

/** Skill glyph in its colour disc. */
export function SkillBadge({ skill, size = 44 }: { skill: string; size?: number }) {
  const color = SKILL_COLOR[skill] ?? "var(--accent)";
  return (
    <span
      className="flex shrink-0 items-center justify-center rounded-2xl text-white"
      style={{ width: size, height: size, background: color }}
      aria-hidden="true"
    >
      <SkillIcon skill={skill} size={Math.round(size * 0.52)} />
    </span>
  );
}

/** Ring progress with a centre label — replaces "x / y 分鐘" paragraphs. */
export function ProgressRing({
  pct,
  size = 104,
  stroke = 10,
  color = "var(--mint)",
  label,
  sub,
}: {
  pct: number;
  size?: number;
  stroke?: number;
  color?: string;
  label: string;
  sub?: string;
}) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const clamped = Math.max(0, Math.min(100, pct));
  return (
    <div
      className="relative shrink-0"
      style={{ width: size, height: size }}
      role="img"
      aria-label={`${label}${sub ? ` ${sub}` : ""}，${clamped}%`}
    >
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="var(--surface-alt)" strokeWidth={stroke} />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={color}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c - (clamped / 100) * c}
          style={{ transition: "stroke-dashoffset 0.6s ease" }}
        />
      </svg>
      <div className="absolute inset-0 flex flex-col items-center justify-center leading-tight">
        <span className="font-round text-xl font-black">{label}</span>
        {sub ? <span className="text-[11px] font-bold text-[var(--dim)]">{sub}</span> : null}
      </div>
    </div>
  );
}

export function RarityBadge({ rarity }: { rarity: string }) {
  return (
    <span
      className="rounded-full px-2 py-0.5 text-[11px] font-black text-white"
      style={{ background: RARITY_COLOR[rarity] ?? "var(--dim)" }}
    >
      {RARITY_ZH[rarity] ?? rarity}
    </span>
  );
}

/** 小Q — Quizlingo's own book sprite mascot (original design). */
export function Mascot({ outfit, size = 72 }: { outfit: string; size?: number }) {
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 100 100"
      role="img"
      aria-label="吉祥物小Q"
      className="floaty shrink-0"
    >
      {outfit === "mascot_cape" ? <path d="M22 38 L8 88 L38 80 L30 44 Z" fill="#d63d29" /> : null}
      {outfit === "mascot_cape" ? <path d="M78 38 L92 88 L62 80 L70 44 Z" fill="#d63d29" /> : null}
      <rect x="22" y="18" width="56" height="66" rx="10" fill="#3b2fb8" />
      <rect x="28" y="24" width="44" height="54" rx="7" fill="#fff7e6" />
      <rect x="22" y="18" width="10" height="66" rx="5" fill="#2a1f8a" />
      <circle cx="44" cy="46" r="4.5" fill="#191430" />
      <circle cx="62" cy="46" r="4.5" fill="#191430" />
      <circle cx="45.5" cy="44.5" r="1.6" fill="#fff" />
      <circle cx="63.5" cy="44.5" r="1.6" fill="#fff" />
      <circle cx="36" cy="55" r="4" fill="#ffb3a7" opacity="0.8" />
      <circle cx="70" cy="55" r="4" fill="#ffb3a7" opacity="0.8" />
      <path d="M46 57 Q53 64 60 57" stroke="#191430" strokeWidth="3" fill="none" strokeLinecap="round" />
      <path d="M64 18 L64 34 L69 29 L74 34 L74 18 Z" fill="#ff5d47" />
      {outfit === "mascot_scarf" ? (
        <>
          <rect x="30" y="72" width="46" height="9" rx="4.5" fill="#ff5d47" />
          <rect x="62" y="78" width="10" height="16" rx="3" fill="#d63d29" />
        </>
      ) : null}
      {outfit === "mascot_cap" ? (
        <>
          <path d="M30 24 A23 16 0 0 1 76 24 Z" fill="#17b890" />
          <rect x="68" y="20" width="22" height="6" rx="3" fill="#0e8a6c" />
        </>
      ) : null}
      {outfit === "mascot_cape" ? <circle cx="53" cy="72" r="5" fill="#f5a623" /> : null}
    </svg>
  );
}

/** Empty state: mascot + one line + optional action. Never text-only. */
export function EmptyState({
  text,
  actionLabel,
  onAction,
}: {
  text: string;
  actionLabel?: string;
  onAction?: () => void;
}) {
  return (
    <div className="panel flex flex-col items-center gap-2 px-5 py-6 text-center">
      <Mascot outfit="" size={64} />
      <p className="text-sm font-bold text-[var(--dim)]">{text}</p>
      {actionLabel && onAction ? (
        <button type="button" className="chunky mt-1 px-5 py-2.5 text-sm" onClick={onAction}>
          {actionLabel}
        </button>
      ) : null}
    </div>
  );
}

export function LevelBar({ game }: { game: Game }) {
  const { account } = game;
  return (
    <div>
      <div className="flex items-center justify-between gap-2">
        <span className="font-round font-black">
          Lv{account.level} {account.rank}
        </span>
        <span className="text-xs font-bold text-[var(--dim)]">
          {account.xpIntoLevel} / {account.xpForNext} XP
        </span>
      </div>
      <div className="mt-1.5 h-3 overflow-hidden rounded-full bg-[var(--surface-alt)]">
        <div
          className="h-full rounded-full bg-[var(--amber)] transition-all duration-500"
          style={{ width: `${account.progressPct}%` }}
        />
      </div>
    </div>
  );
}

export function EventBanner({ game }: { game: Game }) {
  if (game.events.length === 0) return null;
  return (
    <div className="grid gap-2">
      {game.events.map((event) => (
        <div
          key={event.id}
          className="flex items-center gap-3 rounded-2xl border-2 border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_12%,var(--surface))] px-4 py-3"
        >
          <Zap className="shrink-0 text-[var(--amber)]" size={22} />
          <p className="text-sm">
            <span className="font-black">{event.zh}</span>
            <span className="text-[var(--dim)]"> · {event.desc}</span>
          </p>
        </div>
      ))}
    </div>
  );
}

export function MissionList({
  data,
  onNotice,
}: {
  data: State;
  onNotice: (text: string) => void;
}) {
  const queryClient = useQueryClient();
  const today = localToday();
  const claim = useMutation({
    mutationFn: (missionId: string) => api.claimMission({ missionId, localDate: today }),
    onSuccess: async (res) => {
      onNotice(`+${res.coinsEarned} 金幣！`);
      await queryClient.invalidateQueries({ queryKey: ["state"] });
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "領取唔到獎勵，請再試一次。"),
  });
  const missions = data.game.missions;
  const doneCount = missions.filter((m) => m.done).length;

  return (
    <section aria-label="每日任務" className="panel p-4">
      <div className="flex items-center justify-between">
        <h2 className="flex items-center gap-2 font-black">
          <Gift className="text-[var(--coral)]" size={20} /> 今日任務
        </h2>
        <span className="flex items-center gap-1" aria-label={`完成 ${doneCount} / 3`}>
          {[0, 1, 2].map((i) => (
            <span
              key={i}
              className={`h-2.5 w-2.5 rounded-full ${i < doneCount ? "bg-[var(--mint)]" : "bg-[var(--surface-alt)]"}`}
            />
          ))}
          <span className="ml-1 text-sm font-black text-[var(--dim)]">{doneCount}/3</span>
        </span>
      </div>
      <div className="mt-3 grid gap-2">
        {missions.map((mission) => (
          <div
            key={mission.id}
            className={`flex items-center gap-3 rounded-2xl border-2 px-3.5 py-3 ${
              mission.done
                ? "border-[var(--mint)] bg-[color-mix(in_srgb,var(--mint)_8%,var(--surface))]"
                : "border-[var(--border)]"
            }`}
          >
            {mission.done ? (
              <span
                className="flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-[var(--mint)] text-white"
                aria-hidden="true"
              >
                <Check size={18} />
              </span>
            ) : (
              <MissionIcon id={mission.id} />
            )}
            <div className="min-w-0 flex-1">
              <p className="truncate text-sm font-bold">{mission.zh}</p>
              <div className="mt-1.5 flex items-center gap-2">
                <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                  <div
                    className="h-full rounded-full transition-all"
                    style={{
                      width: `${Math.min(100, Math.round((mission.progress / mission.target) * 100))}%`,
                      background:
                        SKILL_COLOR[
                          ["vocab", "grammar", "reading", "writing", "listening"].find((k) =>
                            mission.id.startsWith(k),
                          ) ?? ""
                        ] ?? "var(--mint)",
                    }}
                  />
                </div>
                <span className="text-xs font-bold text-[var(--dim)]">
                  {mission.progress}/{mission.target}
                </span>
              </div>
            </div>
            {mission.done && !mission.claimed ? (
              <button
                type="button"
                className="chunky chunky-mint shrink-0 px-3.5 py-2 text-sm"
                disabled={claim.isPending}
                onClick={() => claim.mutate(mission.id)}
              >
                領獎
              </button>
            ) : (
              <span className="flex shrink-0 items-center gap-1 text-sm font-black text-[var(--amber)]">
                <Coins size={15} /> {mission.rewardCoins}
              </span>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}

/** Mission glyph: the skill's own icon/colour when the mission is skill-based. */
function MissionIcon({ id }: { id: string }) {
  const skill = ["vocab", "grammar", "reading", "writing", "listening", "integrated"].find((k) =>
    id.startsWith(k),
  );
  if (skill) return <SkillBadge skill={skill} size={36} />;
  const [Icon, color] = id.startsWith("listening")
    ? [Headphones, SKILL_COLOR.listening]
    : id.startsWith("review")
      ? [Shield, "var(--mint)"]
      : id.startsWith("challenge")
        ? [Swords, "var(--coral)"]
        : id.startsWith("combo")
          ? [Flame, "var(--coral)"]
          : id.startsWith("sessions")
            ? [Zap, "var(--amber)"]
            : [Star, "var(--accent)"];
  return (
    <span
      className="flex h-9 w-9 shrink-0 items-center justify-center rounded-2xl text-white"
      style={{ background: color }}
      aria-hidden="true"
    >
      <Icon size={18} />
    </span>
  );
}

interface ChestReward {
  rarity: string;
  rewardZh: string;
  rewardDesc: string;
  pityTriggered: boolean;
}

export function ChestCard({ data, onNotice }: { data: State; onNotice: (text: string) => void }) {
  const queryClient = useQueryClient();
  const today = localToday();
  const [reward, setReward] = useState<ChestReward | null>(null);
  const [shaking, setShaking] = useState(false);
  const chest = data.game.chest;

  const open = useMutation({
    mutationFn: (source: "daily" | "coins") => api.openChest({ source, localDate: today }),
    onSuccess: async (res) => {
      playChest();
      setReward(res);
      await queryClient.invalidateQueries({ queryKey: ["state"] });
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "開唔到寶箱，請再試一次。"),
  });

  const startOpen = (source: "daily" | "coins") => {
    setReward(null);
    setShaking(true);
    window.setTimeout(() => {
      setShaking(false);
      open.mutate(source);
    }, 720);
  };

  return (
    <section aria-label="獎勵寶箱" className="panel border-[var(--amber)] p-4">
      <div className="flex items-center gap-4">
        <div
          className={`flex h-[72px] w-[72px] shrink-0 items-center justify-center rounded-3xl bg-[color-mix(in_srgb,var(--amber)_16%,var(--surface))] ${shaking ? "chest-shake" : ""}`}
          aria-hidden="true"
        >
          <Gift size={42} className="text-[var(--amber)]" />
        </div>
        <div className="min-w-0 flex-1">
          <h2 className="flex items-center gap-2 font-black">
            <PackageOpen className="text-[var(--amber)]" size={19} /> 獎勵寶箱
          </h2>
          {reward ? (
            <div className="pop-in mt-0.5" role="status">
              <p className="flex flex-wrap items-center gap-2 font-black">
                {reward.rewardZh} <RarityBadge rarity={reward.rarity} />
              </p>
              <p className="text-sm text-[var(--dim)]">{reward.rewardDesc}</p>
              {reward.pityTriggered ? (
                <p className="text-sm font-bold text-[var(--mint)]">保底觸發！</p>
              ) : null}
            </div>
          ) : (
            <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">
              {chest.dailyAvailable
                ? "任務完成，免費寶箱等緊你！"
                : chest.dailyOpened
                  ? "今日已開，聽日再嚟。"
                  : "完成今日 3 個任務免費開。"}
            </p>
          )}
          <div className="mt-2 flex items-center gap-2" aria-label={`保底 ${chest.pity} / ${chest.pityLimit}`}>
            <div className="flex gap-1">
              {Array.from({ length: chest.pityLimit }, (_, i) => (
                <span
                  key={i}
                  className={`h-2 w-2 rounded-full ${i < chest.pity ? "bg-[var(--amber)]" : "bg-[var(--surface-alt)]"}`}
                />
              ))}
            </div>
            <span className="text-xs font-bold text-[var(--dim)]">
              保底 {chest.pity}/{chest.pityLimit}
            </span>
          </div>
        </div>
      </div>
      <div className="mt-4 grid gap-2.5 sm:grid-cols-2">
        <button
          type="button"
          className="chunky py-3.5"
          disabled={!chest.dailyAvailable || open.isPending || shaking}
          onClick={() => startOpen("daily")}
        >
          {chest.dailyOpened ? "每日寶箱已開" : "免費開箱"}
        </button>
        <button
          type="button"
          className="chunky chunky-ghost flex items-center justify-center gap-1.5 py-3.5"
          disabled={data.game.coins < chest.coinPrice || open.isPending || shaking}
          onClick={() => startOpen("coins")}
        >
          <Coins size={18} className="text-[var(--amber)]" /> {chest.coinPrice} 金幣開一箱
        </button>
      </div>
      <details className="mt-3">
        <summary className="cursor-pointer text-sm font-bold text-[var(--accent)]">機率公開</summary>
        <ul className="mt-2 grid gap-1 text-sm text-[var(--dim)]">
          {chest.odds.map((odd) => (
            <li key={odd.rarity} className="flex items-center justify-between">
              <span className="flex items-center gap-2">
                <RarityBadge rarity={odd.rarity} /> {odd.zh}
              </span>
              <span className="font-bold">{odd.pct}%</span>
            </li>
          ))}
        </ul>
        <p className="mt-2 text-xs font-bold text-[var(--dim)]">金幣只靠玩賺，唔可以用真錢買。</p>
      </details>
    </section>
  );
}

export function LeagueCard({ data }: { data: State }) {
  const league = data.game.league;
  const color = LEAGUE_COLOR[league.tierId] ?? "var(--accent)";
  const pct = league.nextZh
    ? Math.min(100, Math.round((league.weeklyXp / Math.max(1, league.weeklyXp + league.xpToNext)) * 100))
    : 100;
  return (
    <section aria-label="每週聯賽" className="panel p-4">
      <div className="flex items-center gap-3">
        <span
          className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl text-white"
          style={{ background: color }}
          aria-hidden="true"
        >
          <Trophy size={24} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="font-black">
            {league.tierZh}聯賽
            <span className="ml-2 text-sm font-bold text-[var(--dim)]">今週 {league.weeklyXp} XP</span>
          </h2>
          <div className="mt-1.5 h-2.5 overflow-hidden rounded-full bg-[var(--surface-alt)]">
            <div className="h-full rounded-full transition-all" style={{ width: `${pct}%`, background: color }} />
          </div>
          <p className="mt-1 text-xs font-bold text-[var(--dim)]">
            {league.nextZh ? `再 ${league.xpToNext} XP 升${league.nextZh}` : "最高王者聯賽！"}
          </p>
        </div>
      </div>
      {league.standings.length > 0 ? (
        <ol className="mt-3 grid gap-1.5">
          {league.standings.map((row, i) => (
            <li
              key={`${row.playerName}-${i}`}
              className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-bold ${
                row.isSelf ? "bg-[var(--surface-alt)] text-[var(--accent)]" : "text-[var(--dim)]"
              }`}
            >
              <span className="flex items-center gap-1.5">
                {i === 0 ? <Crown size={15} className="text-[var(--amber)]" /> : <span>{i + 1}.</span>}
                {row.playerName}
                {row.titleZh ? <span className="text-xs">「{row.titleZh}」</span> : null}
                {row.isSelf ? "（你）" : ""}
              </span>
              <span>
                {row.tierZh} · {row.weeklyXp} XP
              </span>
            </li>
          ))}
        </ol>
      ) : null}
    </section>
  );
}

const ZONE_ICONS: Record<string, ReactNode> = {
  trees: <Trees size={30} />,
  castle: <Castle size={30} />,
  ship: <Ship size={30} />,
  radio: <Radio size={30} />,
  pen: <PenLine size={30} />,
  mountain: <Mountain size={30} />,
  leaf: <Leaf size={30} />,
  bug: <Bug size={30} />,
  book: <Book size={30} />,
  train: <TrainFront size={30} />,
  mic: <Mic size={30} />,
  tower: <Castle size={34} />,
};

const ZONE_TINT: Record<string, string> = {
  forest: "#0e9f7a",
  castle: "#8b46d6",
  harbor: "#2f7fe0",
  radio: "#d98a00",
  workshop: "#e0523c",
  canyon: "#c2611d",
  swamp: "#3d9970",
  maze: "#7c3aed",
  library: "#b7791f",
  station: "#e11d63",
  arena: "#d97706",
  tower: "#3b2fb8",
};

/**
 * Node positions within one map segment (percent of width / height),
 * bottom chapter to top, winding left-right up the painted path.
 * `label` says which side the name pill sits on so it never runs off
 * the map edge. Each segment holds six chapters over the illustrated
 * map artwork; the second segment mirrors and re-tints it as dusk
 * lands so the journey visibly continues.
 */
const SEGMENT_SPOTS: { x: number; y: number; label: "left" | "right" }[] = [
  { x: 42, y: 89, label: "right" },
  { x: 64, y: 76.5, label: "left" },
  { x: 36, y: 63, label: "right" },
  { x: 65, y: 49.5, label: "left" },
  { x: 35, y: 35.5, label: "right" },
  { x: 50, y: 20.5, label: "right" },
];

const MAP_SEGMENTS: { title: string; sub: string; chapters: [number, number]; dusk: boolean }[] = [
  { title: "第一部 · 基礎篇", sub: "第 1–6 章", chapters: [1, 6], dusk: false },
  { title: "第二部 · 進階篇", sub: "第 7–12 章", chapters: [7, 12], dusk: true },
];

function BossStars({ stars, size = 12 }: { stars: number; size?: number }) {
  return (
    <span className="flex items-center gap-0.5" aria-label={`Boss 星星 ${stars} / 3`}>
      {[0, 1, 2].map((s) => (
        <Star
          key={s}
          size={size}
          className={s < stars ? "fill-[#f5a623] text-[#f5a623]" : "fill-[#ddd8f2] text-[#ddd8f2]"}
          aria-hidden="true"
        />
      ))}
    </span>
  );
}

export function AdventureTab({
  data,
  launching,
  onBoss,
  onNotice,
}: {
  data: State;
  launching: boolean;
  onBoss: (zone: Zone) => void;
  onNotice: (text: string) => void;
}) {
  const game = data.game;
  const currentId = game.zones.find((z) => z.unlocked && !z.bossCleared)?.id;
  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [sheetOpen, setSheetOpen] = useState(false);
  const [mapOk, setMapOk] = useState(true);
  const selected =
    game.zones.find((z) => z.id === selectedId) ??
    game.zones.find((z) => z.id === currentId) ??
    game.zones[game.zones.length - 1];
  const clearedCount = game.zones.filter((z) => z.bossCleared).length;
  const totalStars = game.zones.reduce((sum, z) => sum + z.stars, 0);

  return (
    <div>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h1 className="font-round text-2xl font-black">冒險地圖</h1>
        <span className="flex items-center gap-2">
          <span className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm font-black text-[var(--accent)]">
            <Swords size={15} /> Boss {clearedCount}/12
          </span>
          <span className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm font-black text-[var(--amber)]">
            <Star size={15} className="fill-[var(--amber)]" /> {totalStars}/36
          </span>
        </span>
      </div>
      <p className="mt-1 text-sm font-bold text-[var(--dim)]">
        12 個章節、12 位 Boss：擊敗上一章 Boss 解鎖下一章。
      </p>

      <div className="mt-4 grid gap-3">
        <EventBanner game={game} />
        <ChestCard data={data} onNotice={onNotice} />
      </div>

      {MAP_SEGMENTS.map((segment) => {
        const zones = game.zones.filter(
          (z) => z.chapter >= segment.chapters[0] && z.chapter <= segment.chapters[1],
        );
        // Footprint trail through this segment's node spots; the SVG
        // viewBox matches the illustration's 1024×1792 aspect (100×175).
        const trailPoints = zones.map((_, i) => {
          const spot = SEGMENT_SPOTS[i] ?? { x: 50, y: 50 };
          return { x: spot.x, y: (spot.y / 100) * 175 };
        });
        const trailPath = trailPoints
          .map((p, i) => {
            if (i === 0) return `M ${p.x} ${p.y}`;
            const prev = trailPoints[i - 1] ?? p;
            const midY = (prev.y + p.y) / 2;
            return `C ${prev.x} ${midY}, ${p.x} ${midY}, ${p.x} ${p.y}`;
          })
          .join(" ");
        return (
          <div key={segment.title} className="mt-6">
            <h2 className="flex items-baseline gap-2 font-black">
              {segment.title}
              <span className="text-sm font-bold text-[var(--dim)]">{segment.sub}</span>
            </h2>
            <section
              aria-label={`${segment.title}冒險地區`}
              className="relative mt-2.5 overflow-hidden rounded-[28px] border-4 border-[#e8d9b0] shadow-[0_10px_30px_rgb(25_20_48/0.18)]"
              style={{
                aspectRatio: "1024 / 1792",
                background:
                  "linear-gradient(180deg, #aee3ff 0%, #cdeeb0 34%, #8fd66a 68%, #6fbf4e 100%)",
              }}
            >
              {mapOk ? (
                <img
                  src={adventureMap}
                  alt={
                    segment.dusk
                      ? "卡通冒險地圖第二部：黃昏色調嘅進階地區，路徑蜿蜒上升到 DSE 終極塔"
                      : "卡通冒險地圖第一部：由詞彙森林蜿蜒上升，經過城堡、海港、電台同工房去到綜合峽谷"
                  }
                  className="absolute inset-0 h-full w-full object-cover"
                  style={
                    segment.dusk
                      ? { transform: "scaleX(-1)", filter: "hue-rotate(-24deg) saturate(1.15) brightness(0.94)" }
                      : undefined
                  }
                  draggable={false}
                  onError={() => setMapOk(false)}
                />
              ) : null}

              <svg
                className="pointer-events-none absolute inset-0 h-full w-full"
                viewBox="0 0 100 175"
                preserveAspectRatio="none"
                aria-hidden="true"
              >
                <path
                  d={trailPath}
                  fill="none"
                  stroke="#8a5a2b"
                  strokeWidth="1.7"
                  strokeDasharray="0.1 3.4"
                  strokeLinecap="round"
                  opacity="0.55"
                />
                <path
                  d={trailPath}
                  fill="none"
                  stroke="#fff7e0"
                  strokeWidth="1.15"
                  strokeDasharray="0.1 3.4"
                  strokeLinecap="round"
                  opacity="0.95"
                />
              </svg>

              {zones.map((zone, i) => {
                const spot = SEGMENT_SPOTS[i] ?? { x: 50, y: 50, label: "right" as const };
                const tint = ZONE_TINT[zone.id] ?? "var(--accent)";
                const isCurrent = zone.id === currentId;
                const isSelected = selected?.id === zone.id;
                const big = zone.chapter === 12;
                const bossImg = BOSS_IMAGES[zone.id];
                return (
                  <button
                    key={zone.id}
                    type="button"
                    aria-label={`第 ${zone.chapter} 章 ${zone.zh}，Boss ${
                      zone.unlocked ? zone.bossZh : "未解鎖"
                    }${zone.bossCleared ? `，已擊敗，${zone.stars} 星` : isCurrent ? "，而家喺度" : ""}`}
                    aria-pressed={isSelected}
                    className="absolute z-10 -translate-x-1/2 -translate-y-1/2"
                    style={{ left: `${spot.x}%`, top: `${spot.y}%` }}
                    onClick={() => {
                      setSelectedId(zone.id);
                      setSheetOpen(true);
                    }}
                  >
                    {isCurrent ? (
                      <span className="pointer-events-none absolute -top-11 left-1/2 z-20 -translate-x-1/2 drop-shadow-[0_3px_4px_rgb(25_20_48/0.35)]">
                        <Mascot outfit={data.profile.equippedMascot} size={44} />
                      </span>
                    ) : null}
                    <span
                      className={`relative flex items-center justify-center overflow-hidden rounded-full border-4 shadow-[0_5px_12px_rgb(25_20_48/0.35)] ${
                        big ? "h-[76px] w-[76px]" : "h-16 w-16"
                      } ${isCurrent ? "node-glow" : ""} ${isSelected ? "ring-4 ring-white/90" : ""}`}
                      style={{
                        borderColor: zone.bossCleared ? "#f5a623" : zone.unlocked ? "#ffffff" : "rgb(255 255 255 / 0.75)",
                        background: tint,
                      }}
                      aria-hidden="true"
                    >
                      {bossImg ? (
                        <img
                          src={bossImg}
                          alt=""
                          className="h-full w-full object-cover"
                          style={
                            zone.unlocked
                              ? undefined
                              : { filter: "brightness(0) opacity(0.55)" }
                          }
                          draggable={false}
                        />
                      ) : (
                        (ZONE_ICONS[zone.icon] ?? <Star size={28} />)
                      )}
                      {!zone.unlocked ? (
                        <span className="absolute inset-0 flex items-center justify-center text-white">
                          <Lock size={24} />
                        </span>
                      ) : zone.bossCleared ? (
                        <span className="absolute bottom-0.5 right-0.5 flex h-5 w-5 items-center justify-center rounded-full bg-[#17b890] text-white ring-2 ring-white">
                          <Check size={12} strokeWidth={3.5} />
                        </span>
                      ) : null}
                    </span>
                    <span
                      className={`absolute z-10 whitespace-nowrap rounded-xl bg-white px-2 py-1 shadow-[0_4px_10px_rgb(25_20_48/0.28)] ${
                        spot.label === "right"
                          ? "left-full top-1/2 ml-2 -translate-y-1/2 text-left"
                          : "right-full top-1/2 mr-2 -translate-y-1/2 text-left"
                      } ${!zone.unlocked ? "opacity-85" : ""}`}
                      aria-hidden="true"
                    >
                      <span className="block text-[12px] font-black leading-tight text-[#241d4d]">
                        第{zone.chapter}章 {zone.zh}
                      </span>
                      <span className="mt-0.5 flex items-center gap-1">
                        {zone.unlocked ? (
                          <BossStars stars={zone.stars} size={10} />
                        ) : (
                          <span className="flex items-center gap-0.5 text-[10px] font-black text-[#6f6a8a]">
                            <Lock size={10} /> 未解鎖
                          </span>
                        )}
                        {zone.bossCleared ? (
                          <span className="rounded-full bg-[#17b890] px-1.5 py-px text-[10px] font-black text-white">
                            已擊敗
                          </span>
                        ) : isCurrent ? (
                          <span className="rounded-full bg-[#ff5d47] px-1.5 py-px text-[10px] font-black text-white">
                            而家喺度
                          </span>
                        ) : null}
                      </span>
                    </span>
                  </button>
                );
              })}
            </section>
          </div>
        );
      })}

      <p className="mt-3 text-center text-sm font-bold text-[var(--dim)]">
        撳地圖上嘅 Boss 頭像，睇詳情同開戰
      </p>

      {/* Tapping a node pops this sheet up immediately — no scrolling
          past the whole map to reach the Boss entry. */}
      {sheetOpen && selected ? (
        <>
          <button
            type="button"
            aria-label="關閉章節面板"
            className="fixed inset-0 z-40 bg-[#191430]/45"
            onClick={() => setSheetOpen(false)}
          />
          <div
            className="pop-in fixed inset-x-3 bottom-3 z-50 mx-auto max-h-[86dvh] max-w-md overflow-y-auto rounded-[24px] border-2 border-[var(--border)] bg-[var(--surface)] p-4 pb-safe shadow-[0_16px_40px_rgb(25_20_48/0.35)]"
            role="dialog"
            aria-label={`第 ${selected.chapter} 章 ${selected.zh}詳情`}
          >
            <button
              type="button"
              aria-label="關閉"
              className="absolute right-3 top-3 z-10 flex h-9 w-9 items-center justify-center rounded-full bg-[var(--surface-alt)] text-[var(--dim)]"
              onClick={() => setSheetOpen(false)}
            >
              <X size={18} />
            </button>
            <div className="flex gap-3.5">
              <span
                className="relative h-28 w-28 shrink-0 overflow-hidden rounded-3xl border-4 shadow-[0_6px_16px_rgb(25_20_48/0.25)]"
                style={{
                  borderColor: selected.bossCleared
                    ? "#f5a623"
                    : (ZONE_TINT[selected.id] ?? "var(--accent)"),
                }}
                aria-hidden="true"
              >
                {BOSS_IMAGES[selected.id] ? (
                  <img
                    src={BOSS_IMAGES[selected.id]}
                    alt=""
                    className="h-full w-full object-cover"
                    style={selected.unlocked ? undefined : { filter: "brightness(0) opacity(0.55)" }}
                    draggable={false}
                  />
                ) : null}
                {!selected.unlocked ? (
                  <span className="absolute inset-0 flex items-center justify-center text-white">
                    <Lock size={34} />
                  </span>
                ) : null}
              </span>
              <div className="min-w-0 flex-1 pr-8">
                <p className="text-xs font-black text-[var(--dim)]">
                  第 {selected.chapter} 章 · {selected.zh}
                </p>
                <h3 className="font-round text-xl font-black leading-tight">
                  {selected.unlocked ? selected.bossZh : "？？？神秘 Boss"}
                </h3>
                <p className="mt-1 text-sm leading-snug text-[var(--dim)]">
                  {selected.unlocked
                    ? selected.bossPersonality
                    : "擊敗上一章 Boss，先會揭曉佢嘅真面目。"}
                </p>
                <div className="mt-1.5">
                  <BossStars stars={selected.stars} size={16} />
                </div>
              </div>
            </div>

            <div className="mt-3.5 grid gap-2">
              <div>
                <p className="flex items-center justify-between text-sm font-black">
                  <span className="flex items-center gap-1.5">
                    <Heart size={15} className="fill-[var(--coral)] text-[var(--coral)]" /> Boss 血量
                  </span>
                  <span>HP {selected.bossHp}</span>
                </p>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                  <div className="h-full w-full rounded-full bg-[var(--coral)]" />
                </div>
              </div>
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold">
                <span className="text-[var(--dim)]">弱點</span>
                <span
                  className="flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-black text-white"
                  style={{ background: SKILL_COLOR[selected.skill] ?? "var(--accent)" }}
                >
                  <SkillIcon skill={selected.skill} size={13} />
                  {selected.weaknessZh}
                </span>
                <span className="text-[var(--dim)]">答啱弱點題傷害 +25%，連擊暴擊</span>
              </p>
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-[var(--dim)]">
                <Gift size={15} className="text-[var(--amber)]" />
                {selected.bossCleared
                  ? "首勝獎勵已領取，再戰可以刷三星"
                  : `首勝獎勵：寶箱 +${selected.rewardCoins} 金幣 · 稱號碎片 · 知識卡`}
              </p>
              <p className="text-xs font-bold text-[var(--dim)]">
                本章進度：{selected.skillCorrect}/{selected.stageTarget} 題（{selected.stage}/5 關）·
                答錯扣 1 心，4 連擊回 1 心，輸咗唔扣任何嘢
              </p>
            </div>

            {selected.unlocked ? (
              <button
                type="button"
                className={`chunky mt-3.5 flex w-full items-center justify-center gap-2 py-3.5 ${
                  !selected.bossCleared ? "chunky-coral" : ""
                }`}
                disabled={launching}
                onClick={() => {
                  setSheetOpen(false);
                  onBoss(selected);
                }}
              >
                <Swords size={17} />
                {launching ? "準備戰鬥緊…" : `挑戰 Boss「${selected.bossZh}」`}
              </button>
            ) : (
              <p className="mt-3.5 flex items-center justify-center gap-1.5 rounded-2xl bg-[var(--surface-alt)] px-3 py-3 text-center text-sm font-bold text-[var(--dim)]">
                <Lock size={15} /> {selected.unlockHint || "擊敗上一章 Boss 解鎖"}
              </p>
            )}
          </div>
        </>
      ) : null}

      <div className="mt-5">
        <LeagueCard data={data} />
      </div>
    </div>
  );
}

export function TitlesSection({
  data,
  onNotice,
}: {
  data: State;
  onNotice: (text: string) => void;
}) {
  const queryClient = useQueryClient();
  const equip = useMutation({
    mutationFn: (refId: string) => api.equip({ kind: "title", refId }),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: ["state"] });
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "裝備唔到稱號。"),
  });
  const fragments = data.game.items.find((i) => i.id === "title_fragment")?.qty ?? 0;
  const exchange = useMutation({
    mutationFn: () => api.exchangeFragments({}),
    onSuccess: async (res) => {
      onNotice(`換到稱號「${res.titleZh}」！`);
      await queryClient.invalidateQueries({ queryKey: ["state"] });
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "兌換唔到。"),
  });
  const ownedCount = data.game.titles.filter((t) => t.owned).length;

  return (
    <section aria-label="稱號">
      <div className="flex items-center justify-between gap-2">
        <p className="text-sm font-black text-[var(--dim)]">
          已擁有 {ownedCount}/{data.game.titles.length}
        </p>
        <span className="flex items-center gap-1.5 rounded-full bg-[var(--surface-alt)] px-3 py-1.5 text-sm font-black text-[var(--accent)]">
          <Puzzle size={15} /> 碎片 {fragments}/5
        </span>
      </div>
      {fragments >= 5 ? (
        <button
          type="button"
          className="chunky mt-3 w-full py-3"
          disabled={exchange.isPending}
          onClick={() => exchange.mutate()}
        >
          用 5 塊碎片換稱號
        </button>
      ) : null}
      <div className="mt-3 grid grid-cols-2 gap-2.5">
        {data.game.titles.map((title) => (
          <div
            key={title.id}
            className={`panel p-3.5 ${title.equipped ? "border-[var(--amber)]" : ""} ${
              title.owned ? "" : "opacity-70"
            }`}
            style={title.owned ? { borderTop: `4px solid ${RARITY_COLOR[title.rarity] ?? "var(--border)"}` } : undefined}
          >
            <span
              className="flex h-11 w-11 items-center justify-center rounded-full"
              style={{
                background: title.owned
                  ? `color-mix(in srgb, ${RARITY_COLOR[title.rarity] ?? "var(--accent)"} 16%, var(--surface))`
                  : "var(--surface-alt)",
                color: title.owned ? (RARITY_COLOR[title.rarity] ?? "var(--accent)") : "var(--dim)",
              }}
              aria-hidden="true"
            >
              {title.owned ? <Medal size={22} /> : <Lock size={20} />}
            </span>
            <p className="mt-2 flex flex-wrap items-center gap-1.5 font-black">
              {title.owned ? title.zh : "？？？"}
              <RarityBadge rarity={title.rarity} />
            </p>
            <p className="mt-0.5 text-xs font-bold text-[var(--dim)]">{title.how}</p>
            <div className="mt-2 flex items-center gap-2">
              <div className="h-2 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                <div
                  className="h-full rounded-full"
                  style={{
                    width: `${Math.min(100, Math.round((title.progress / title.target) * 100))}%`,
                    background: RARITY_COLOR[title.rarity] ?? "var(--accent)",
                  }}
                />
              </div>
              <span className="text-xs font-bold text-[var(--dim)]">
                {title.progress}/{title.target}
              </span>
            </div>
            {title.owned ? (
              <button
                type="button"
                className={`mt-2.5 w-full py-2 text-sm ${title.equipped ? "chunky chunky-ghost" : "chunky"}`}
                disabled={equip.isPending}
                onClick={() => equip.mutate(title.equipped ? "" : title.id)}
              >
                {title.equipped ? "已裝備 · 除下" : "裝備"}
              </button>
            ) : null}
          </div>
        ))}
      </div>
    </section>
  );
}

const KIND_ZH: Record<string, string> = {
  consumable: "道具",
  frame: "頭像框",
  background: "背景",
  mascot: "小Q服裝",
  effect: "答題特效",
};

export function BackpackSection({
  data,
  onNotice,
}: {
  data: State;
  onNotice: (text: string) => void;
}) {
  const queryClient = useQueryClient();
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });
  const buy = useMutation({
    mutationFn: (itemId: string) => api.buyItem({ itemId }),
    onSuccess: async () => {
      onNotice("買咗啦！");
      await invalidate();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "買唔到。"),
  });
  const use = useMutation({
    mutationFn: (itemId: "double_xp") => api.useItem({ itemId }),
    onSuccess: async () => {
      onNotice("雙倍 XP 已啟動！");
      await invalidate();
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "用唔到道具。"),
  });
  const equip = useMutation({
    mutationFn: (args: { kind: "frame" | "background" | "mascot" | "effect"; refId: string }) =>
      api.equip(args),
    onSuccess: invalidate,
    onError: (e) => onNotice(e instanceof Error ? e.message : "裝備唔到。"),
  });

  const owned = data.game.items.filter((i) => i.qty > 0);
  const shop = data.game.items.filter((i) => i.price > 0 && (i.kind === "consumable" || i.qty === 0));

  const itemCard = (item: Game["items"][number], mode: "owned" | "shop") => (
    <div
      key={item.id}
      className="panel p-3.5"
      style={{ borderTop: `4px solid ${RARITY_COLOR[item.rarity] ?? "var(--border)"}` }}
    >
      <div className="flex items-start gap-3">
        <span
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
          style={{
            background: `color-mix(in srgb, ${RARITY_COLOR[item.rarity] ?? "var(--accent)"} 14%, var(--surface))`,
            color: RARITY_COLOR[item.rarity] ?? "var(--accent)",
          }}
          aria-hidden="true"
        >
          {ITEM_ICONS[item.icon] ?? <Gem size={22} />}
        </span>
        <div className="min-w-0 flex-1">
          <p className="flex flex-wrap items-center gap-1.5 font-black">
            {item.zh}
            {mode === "owned" && item.kind === "consumable" ? (
              <span className="text-[var(--accent)]">×{item.qty}</span>
            ) : null}
          </p>
          <p className="text-xs font-bold text-[var(--dim)]">
            {KIND_ZH[item.kind] ?? item.kind} · {RARITY_ZH[item.rarity] ?? item.rarity}
          </p>
          <p className="mt-0.5 text-sm text-[var(--dim)]">{item.desc}</p>
        </div>
      </div>
      {mode === "owned" ? (
        item.id === "double_xp" ? (
          <button
            type="button"
            className="chunky mt-2.5 w-full py-2 text-sm"
            disabled={use.isPending}
            onClick={() => use.mutate("double_xp")}
          >
            使用
          </button>
        ) : item.kind !== "consumable" ? (
          <button
            type="button"
            className={`mt-2.5 w-full py-2 text-sm ${item.equipped ? "chunky chunky-ghost" : "chunky"}`}
            disabled={equip.isPending}
            onClick={() =>
              equip.mutate({
                kind: item.kind as "frame" | "background" | "mascot" | "effect",
                refId: item.equipped ? "" : item.id,
              })
            }
          >
            {item.equipped ? "已裝備 · 除下" : "裝備"}
          </button>
        ) : (
          <p className="mt-2.5 text-center text-xs font-bold text-[var(--dim)]">
            {item.id === "streak_shield"
              ? "漏一日自動使用"
              : item.id === "hint_scroll"
                ? "練習時使用"
                : item.id === "revive_card"
                  ? "連勝答錯時使用"
                  : item.id === "challenge_ticket"
                    ? "偷襲／復仇時使用"
                    : "集齊 5 塊換稱號"}
          </p>
        )
      ) : (
        <button
          type="button"
          className="chunky chunky-ghost mt-2.5 flex w-full items-center justify-center gap-1.5 py-2 text-sm"
          disabled={buy.isPending || data.game.coins < item.price}
          onClick={() => buy.mutate(item.id)}
        >
          <Coins size={16} className="text-[var(--amber)]" /> {item.price}
        </button>
      )}
    </div>
  );

  return (
    <div className="grid gap-5">
      <section aria-label="道具背包">
        <h2 className="flex items-center gap-2 font-black">
          <Backpack className="text-[var(--accent)]" size={20} /> 背包
          <span className="ml-auto flex items-center gap-1 text-[var(--amber)]">
            <Coins size={17} /> {data.game.coins}
          </span>
        </h2>
        {data.profile.doubleXpSessions > 0 ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-sm font-black text-[var(--amber)]">
            <Zap size={15} /> 雙倍 XP 生效中（剩 {data.profile.doubleXpSessions} 組）
          </p>
        ) : null}
        {owned.length === 0 ? (
          <div className="mt-3">
            <EmptyState text="背包係空嘅，去開寶箱啦。" />
          </div>
        ) : (
          <div className="mt-3 grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2">
            {owned.map((i) => itemCard(i, "owned"))}
          </div>
        )}
      </section>

      <section aria-label="金幣商店">
        <h2 className="flex items-center gap-2 font-black">
          <Coins className="text-[var(--amber)]" size={20} /> 商店
          <span className="text-xs font-bold text-[var(--dim)]">只收遊戲金幣</span>
        </h2>
        <div className="mt-3 grid grid-cols-1 gap-2.5 min-[480px]:grid-cols-2">
          {shop.map((i) => itemCard(i, "shop"))}
        </div>
      </section>
    </div>
  );
}

export function CollectionSection({ data }: { data: State }) {
  const game = data.game;
  const ownedCards = game.cards.filter((c) => c.owned).length;
  const remaining = game.cards.length - ownedCards;
  const skills = [...new Set(game.cards.map((c) => c.skill))];
  return (
    <section aria-label="收集圖鑑">
      <div className="panel flex items-center gap-4 p-4">
        <ProgressRing
          pct={game.collectionPct}
          size={88}
          stroke={9}
          color="var(--accent)"
          label={`${ownedCards}/${game.cards.length}`}
          sub="知識卡"
        />
        <div className="min-w-0 flex-1">
          <h2 className="font-black">
            {remaining === 0 ? "圖鑑集齊晒！" : `差 ${remaining} 張集齊`}
          </h2>
          <p className="mt-0.5 text-sm text-[var(--dim)]">每個技能答啱 4 條解鎖一張卡。</p>
          <p className="mt-1.5 flex items-center gap-1.5 text-sm font-black text-[var(--coral)]">
            <Flame size={16} /> 連續 {data.profile.streakDays} 日
          </p>
        </div>
        <Mascot outfit={data.profile.equippedMascot} size={64} />
      </div>

      {skills.map((skill) => {
        const cards = game.cards.filter((c) => c.skill === skill);
        const owned = cards.filter((c) => c.owned).length;
        return (
          <div key={skill} className="mt-5">
            <h3 className="flex items-center gap-2 font-black">
              <SkillBadge skill={skill} size={30} />
              {SKILL_ZH[skill] ?? skill}
              <span className="text-sm font-bold text-[var(--dim)]">
                {owned}/{cards.length}
              </span>
            </h3>
            <div className="mt-2.5 grid grid-cols-2 gap-2.5 min-[560px]:grid-cols-3">
              {cards.map((card) =>
                card.owned ? (
                  <div
                    key={card.id}
                    className="panel p-3"
                    style={{ borderTop: `4px solid ${RARITY_COLOR[card.rarity] ?? "var(--border)"}` }}
                  >
                    <p className="font-black leading-snug">{card.zh}</p>
                    <p className="text-xs font-bold capitalize text-[var(--dim)]">{card.en}</p>
                    <p className="mt-1.5 text-[13px] leading-relaxed">{card.fact}</p>
                    <p className="mt-2">
                      <RarityBadge rarity={card.rarity} />
                    </p>
                  </div>
                ) : (
                  <div
                    key={card.id}
                    className="flex min-h-[104px] flex-col items-center justify-center gap-1.5 rounded-3xl border-2 border-dashed border-[var(--border)] bg-[var(--surface-alt)] p-3 text-center opacity-75"
                    aria-label={`未解鎖知識卡，${RARITY_ZH[card.rarity] ?? card.rarity}`}
                  >
                    <Lock size={24} className="text-[var(--dim)]" aria-hidden="true" />
                    <span className="text-xs font-black text-[var(--dim)]">？？？</span>
                    <RarityBadge rarity={card.rarity} />
                  </div>
                ),
              )}
            </div>
          </div>
        );
      })}

      <h3 className="mt-6 flex items-center gap-2 font-black">
        <Medal className="text-[var(--amber)]" size={20} /> 文法徽章
      </h3>
      <div className="mt-2.5 flex flex-wrap gap-2.5">
        {game.badges.map((badge) => (
          <div
            key={badge.id}
            className={`flex items-center gap-2 rounded-2xl border-2 px-3.5 py-2.5 font-bold ${
              badge.owned
                ? "border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_12%,var(--surface))]"
                : "border-dashed border-[var(--border)] text-[var(--dim)] opacity-75"
            }`}
          >
            {badge.owned ? (
              <Medal size={20} className="text-[var(--amber)]" aria-hidden="true" />
            ) : (
              <Lock size={18} aria-hidden="true" />
            )}
            <span>
              {badge.owned ? badge.zh : "？？？"}
              <span className="block text-xs font-bold text-[var(--dim)]">
                文法答啱 {badge.progress}/{badge.target}
              </span>
            </span>
          </div>
        ))}
      </div>

      <h3 className="mt-6 font-black">技能等級</h3>
      <div className="panel mt-2.5 grid gap-3.5 p-4">
        {game.skillLevels.map((s) => (
          <div key={s.skill} className="flex items-center gap-3">
            <SkillBadge skill={s.skill} size={36} />
            <div className="min-w-0 flex-1">
              <div className="flex justify-between text-sm font-bold">
                <span>
                  {SKILL_ZH[s.skill] ?? s.skill} Lv{s.level}
                </span>
                <span className="text-[var(--dim)]">
                  {s.xpIntoLevel}/{s.xpForNext} XP
                </span>
              </div>
              <div className="mt-1 h-2.5 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                <div
                  className="h-full rounded-full transition-all"
                  style={{
                    width: `${s.progressPct}%`,
                    background: SKILL_COLOR[s.skill] ?? "var(--accent)",
                  }}
                />
              </div>
            </div>
          </div>
        ))}
      </div>
    </section>
  );
}
