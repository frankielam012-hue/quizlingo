import { useEffect, useMemo, useState, type ReactNode } from "react";
import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import {
  BookOpen,
  CalendarDays,
  Coins,
  Crown,
  Flame,
  Gem,
  Gift,
  Heart,
  Home,
  LayoutGrid,
  Lock,
  Map as MapIcon,
  Medal,
  Play,
  Plus,
  RotateCcw,
  Shield,
  Sparkles,
  Star,
  Swords,
  Target,
  Ticket,
  Timer,
  Trash2,
  TrendingUp,
  Trophy,
  User,
  Users,
  Zap,
} from "lucide-react";
import { SafeAreaTopScrim, fileToBase64, useSpaceViewer } from "@hatch/space-sdk/client";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";

const FIELDS = actionFields<typeof Actions>();
import {
  LEAGUE_COLOR,
  LEVEL_ZH,
  MODE_ZH,
  QTYPE_ZH,
  RARITY_COLOR,
  SKILL_COLOR,
  SKILL_ZH,
  explanationFor,
  formatClock,
  localToday,
  playLevelUp,
  type AnswerRecord,
  type Challenge,
  type GameSummary,
  type Question,
  type State,
  type Zone,
} from "./lib";
import { Onboarding, type OnboardingData } from "./Onboarding";
import { SessionPlayer, type BossBattleInfo, type SessionMeta } from "./SessionPlayer";
import {
  AdventureTab,
  BOSS_IMAGES,
  BackpackSection,
  CollectionSection,
  EmptyState,
  EventBanner,
  LevelBar,
  Mascot,
  MissionList,
  ProgressRing,
  RarityBadge,
  SkillBadge,
  TitlesSection,
} from "./Game";

type Tab = "home" | "adventure" | "battle" | "collection" | "me";
type MeSection = "profile" | "practice" | "library";
type CollectionSectionId = "cards" | "titles" | "backpack";
type PracticeMode = "commute" | "deep" | "exam" | "review" | "placement" | "skill" | "boss";

interface ActiveSession {
  kind: "practice" | "challenge";
  mode: PracticeMode;
  challengeId?: number;
  challengeKind?: string;
  skill?: string;
  zoneId?: string;
  boss?: BossBattleInfo;
  title: string;
  note?: string;
  questions: Question[];
  reserves?: Question[];
  timeLimitSec: number | null;
  feedback: "instant" | "none" | "sudden";
}

interface ResultState {
  title: string;
  mode: string;
  correct: number;
  total: number;
  xpEarned: number;
  streakDays?: number;
  level?: number;
  score?: number;
  rank?: number;
  game?: GameSummary;
  questions: Question[];
  answers: AnswerRecord[];
  results: {
    qkey: string;
    correct: boolean;
    modelAnswer: string;
    explanationEn: string;
    explanationZh: string;
    transcript: string | null;
  }[];
}

export function App() {
  const queryClient = useQueryClient();
  const today = localToday();
  const [tab, setTab] = useState<Tab>("home");
  const [meSection, setMeSection] = useState<MeSection>("profile");
  const [collectionSection, setCollectionSection] = useState<CollectionSectionId>("cards");
  const [session, setSession] = useState<ActiveSession | null>(null);
  const [result, setResult] = useState<ResultState | null>(null);
  const [notice, setNotice] = useState("");

  const state = useQuery({
    queryKey: ["state", today],
    queryFn: () => api.getState({ localDate: today }),
  });
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const startSession = useMutation({
    mutationFn: (args: { mode: PracticeMode; skill?: string; zoneId?: string; fresh?: boolean }) =>
      api.startSession({
        mode: args.mode,
        skill: args.skill as never,
        zoneId: args.zoneId,
        localDate: today,
        fresh: args.fresh ?? false,
      }),
    onError: () => setNotice("開始唔到練習，請檢查網絡再試。"),
  });

  const launchPractice = async (
    mode: PracticeMode,
    title: string,
    opts: { skill?: string; zone?: Zone; fresh?: boolean } = {},
  ) => {
    setNotice("");
    const data = await startSession.mutateAsync({
      mode,
      skill: opts.skill,
      zoneId: opts.zone?.id,
      fresh: opts.fresh,
    });
    if (data.questions.length === 0) {
      setNotice(data.note || "暫時未有題目。");
      return;
    }
    setResult(null);
    setSession({
      kind: "practice",
      mode,
      skill: opts.skill,
      zoneId: opts.zone?.id,
      boss:
        mode === "boss" && opts.zone
          ? {
              bossZh: opts.zone.bossZh,
              bossHp: opts.zone.bossHp,
              weaknessSkill: opts.zone.chapter === 12 ? "all" : opts.zone.skill,
              img: BOSS_IMAGES[opts.zone.id],
            }
          : undefined,
      title,
      note: data.note,
      questions: data.questions,
      reserves: data.reserves,
      timeLimitSec: data.timeLimitSec,
      feedback: mode === "exam" || mode === "placement" ? "none" : "instant",
    });
  };

  const launchQuestions = (title: string, questions: Question[]) => {
    setResult(null);
    setSession({
      kind: "practice",
      mode: "skill",
      title,
      questions,
      timeLimitSec: null,
      feedback: "instant",
    });
  };

  const submitSession = useMutation({
    mutationFn: (args: {
      mode: PracticeMode; skill?: string; zoneId?: string; answers: AnswerRecord[]; durationSec: number; hintQkeys: string[];
    }) =>
      api.submitSession({
        mode: args.mode,
        skill: args.skill as never,
        zoneId: args.zoneId,
        hintQkeys: args.hintQkeys,
        localDate: today,
        answers: args.answers,
        durationSec: args.durationSec,
      }),
    onError: () => setNotice("交卷失敗，答案未儲存，請再試一次。"),
  });

  const submitChallenge = useMutation({
    mutationFn: (args: {
      challengeId: number; answers: AnswerRecord[]; durationSec: number; revivedQkeys: string[];
    }) =>
      api.submitChallenge({
        challengeId: args.challengeId,
        playerName: "",
        localDate: today,
        durationSec: args.durationSec,
        revivedQkeys: args.revivedQkeys,
        answers: args.answers.map((a) => ({ qkey: a.qkey, answer: a.answer })),
      }),
    onError: () => setNotice("交唔到挑戰成績，請再試一次。"),
  });

  const saveProfile = useMutation({
    mutationFn: (data: OnboardingData) =>
      api.saveProfile({
        nickname: data.nickname,
        grade: data.grade,
        examSystem: data.examSystem,
        examDate: data.examDate,
        target: data.target,
        level: data.level,
        dailyMinutes: data.dailyMinutes,
        explanationLang: data.explanationLang,
        weakSkills: data.weakSkills as never,
        questionTypes: data.questionTypes as never,
      }),
    onError: () => setNotice("儲存唔到你嘅設定，請再試一次。"),
  });

  const handleOnboarding = async (data: OnboardingData) => {
    await saveProfile.mutateAsync(data);
    await invalidate();
    if (data.wantsPlacement) {
      await launchPractice("placement", "程度測試");
    }
  };

  const handleFinish = async (answers: AnswerRecord[], durationSec: number, meta: SessionMeta) => {
    if (!session) return;
    const current = session;
    try {
      if (current.kind === "challenge" && current.challengeId) {
        const data = await submitChallenge.mutateAsync({
          challengeId: current.challengeId,
          answers,
          durationSec,
          revivedQkeys: meta.revivedQkeys,
        });
        setResult({
          title: current.title,
          mode: "challenge",
          correct: data.correct,
          total: data.total,
          xpEarned: data.xpEarned,
          score: data.score,
          rank: data.rank,
          game: data.game,
          questions: current.questions,
          answers,
          results: data.results,
        });
      } else {
        const data = await submitSession.mutateAsync({
          mode: current.mode,
          skill: current.skill,
          zoneId: current.zoneId,
          answers,
          durationSec,
          hintQkeys: meta.hintQkeys,
        });
        setResult({
          title: current.title,
          mode: current.mode,
          correct: data.correct,
          total: data.total,
          xpEarned: data.xpEarned,
          streakDays: data.streakDays,
          level: current.mode === "placement" ? data.level : undefined,
          game: data.game,
          questions: current.questions,
          answers,
          results: data.results,
        });
      }
      setSession(null);
      await invalidate();
    } catch {
      // Notice already set by the mutation; keep the session open to retry.
    }
  };

  if (state.isPending) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-3 bg-[var(--bg)]">
        <Mascot outfit="" size={84} />
        <p className="font-round text-lg font-bold text-[var(--dim)]">載入緊…</p>
      </div>
    );
  }
  if (state.isError || !state.data) {
    return (
      <div className="flex min-h-screen flex-col items-center justify-center gap-4 bg-[var(--bg)] px-6 text-center">
        <Mascot outfit="" size={84} />
        <p className="font-bold">載入唔到，需要連線使用。</p>
        <button type="button" className="chunky px-6 py-3" onClick={() => void state.refetch()}>
          重新載入
        </button>
      </div>
    );
  }

  const data = state.data;
  const profile = data.profile;

  if (!profile.onboarded && !session) {
    return (
      <div className="min-h-screen bg-[var(--bg)]">
        <SafeAreaTopScrim backgroundColor="var(--bg)" />
        <Onboarding
          initialNickname={profile.nickname}
          saving={saveProfile.isPending}
          onComplete={(d) => void handleOnboarding(d)}
        />
        {notice ? <NoticeBar text={notice} /> : null}
      </div>
    );
  }

  const goMe = (section: MeSection) => {
    setMeSection(section);
    setTab("me");
  };

  return (
    <div className="min-h-screen bg-[var(--bg)]">
      <SafeAreaTopScrim backgroundColor="var(--bg)" />
      <main className="mx-auto w-full max-w-3xl px-4 pb-28 pt-4">
        {tab === "home" && (
          <HomeTab
            data={data}
            launching={startSession.isPending}
            onLaunch={(mode, title, fresh) => void launchPractice(mode, title, { fresh })}
            onLaunchSkill={(skill) =>
              void launchPractice("skill", `${SKILL_ZH[skill] ?? skill}專項`, { skill, fresh: true })
            }
            onGoBattle={() => setTab("battle")}
            onGoAdventure={() => setTab("adventure")}
            onGoPractice={() => goMe("practice")}
            onNotice={setNotice}
          />
        )}
        {tab === "adventure" && (
          <AdventureTab
            data={data}
            launching={startSession.isPending}
            onNotice={setNotice}
            onBoss={(zone: Zone) =>
              void launchPractice("boss", `第 ${zone.chapter} 章 ${zone.zh} Boss 戰`, {
                skill: zone.skill,
                zone,
                fresh: true,
              })
            }
          />
        )}
        {tab === "battle" && (
          <BattleTab
            data={data}
            today={today}
            onNotice={setNotice}
            onPlay={(challenge, questions, timeLimitSec) => {
              setResult(null);
              setSession({
                kind: "challenge",
                mode: "skill",
                challengeId: challenge.id,
                challengeKind: challenge.kind,
                title: challenge.title,
                questions,
                timeLimitSec,
                feedback:
                  challenge.kind === "streak" ? "sudden" : challenge.kind === "duel" ? "none" : "instant",
              });
            }}
          />
        )}
        {tab === "collection" && (
          <div>
            <h1 className="font-round text-2xl font-black">收集</h1>
            <div className="seg mt-3" role="group" aria-label="收集分類">
              {(
                [
                  ["cards", "圖鑑"],
                  ["titles", "稱號"],
                  ["backpack", "背包"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={collectionSection === id}
                  onClick={() => setCollectionSection(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-4">
              {collectionSection === "cards" && <CollectionSection data={data} />}
              {collectionSection === "titles" && <TitlesSection data={data} onNotice={setNotice} />}
              {collectionSection === "backpack" && <BackpackSection data={data} onNotice={setNotice} />}
            </div>
          </div>
        )}
        {tab === "me" && (
          <div>
            <div className="seg" role="group" aria-label="我嘅分類">
              {(
                [
                  ["profile", "檔案"],
                  ["practice", "練習"],
                  ["library", "資料庫"],
                ] as const
              ).map(([id, label]) => (
                <button
                  key={id}
                  type="button"
                  aria-pressed={meSection === id}
                  onClick={() => setMeSection(id)}
                >
                  {label}
                </button>
              ))}
            </div>
            <div className="mt-4">
              {meSection === "profile" && (
                <MeTab
                  data={data}
                  onNotice={setNotice}
                  onRetakePlacement={() => void launchPractice("placement", "程度測試", { fresh: true })}
                />
              )}
              {meSection === "practice" && (
                <PracticeTab
                  data={data}
                  launching={startSession.isPending}
                  onLaunchSkill={(skill) =>
                    void launchPractice("skill", `${SKILL_ZH[skill] ?? skill}專項`, { skill, fresh: true })
                  }
                  onLaunchQuestions={launchQuestions}
                  onNotice={setNotice}
                />
              )}
              {meSection === "library" && <LibraryTab data={data} onNotice={setNotice} />}
            </div>
          </div>
        )}
      </main>

      {notice ? <NoticeBar text={notice} /> : null}

      <nav
        aria-label="主要導覽"
        className="pb-safe fixed inset-x-0 bottom-0 z-30 border-t border-[var(--border)] bg-[var(--surface)]"
      >
        <div className="mx-auto grid w-full max-w-3xl grid-cols-5 px-2">
          {(
            [
              ["home", "首頁", Home],
              ["adventure", "冒險", MapIcon],
              ["battle", "對戰", Swords],
              ["collection", "收集", LayoutGrid],
              ["me", "我", User],
            ] as const
          ).map(([id, label, Icon]) => (
            <button
              key={id}
              type="button"
              aria-pressed={tab === id}
              className="flex min-h-[56px] flex-col items-center justify-center gap-0.5 py-1.5 text-xs font-black"
              onClick={() => setTab(id)}
            >
              <span
                className={`flex h-8 w-14 items-center justify-center rounded-full transition-colors ${
                  tab === id ? "bg-[var(--surface-alt)] text-[var(--accent)]" : "text-[var(--dim)]"
                }`}
              >
                <Icon size={22} />
              </span>
              <span className={tab === id ? "text-[var(--accent)]" : "text-[var(--dim)]"}>{label}</span>
            </button>
          ))}
        </div>
      </nav>

      {session ? (
        <SessionPlayer
          title={session.title}
          boss={session.boss}
          note={session.note}
          questions={session.questions}
          reserves={session.kind === "practice" && !session.boss ? session.reserves : undefined}
          timeLimitSec={session.timeLimitSec}
          feedback={session.feedback}
          explanationLang={profile.explanationLang}
          submitting={submitSession.isPending || submitChallenge.isPending}
          hintCount={
            session.kind === "practice"
              ? (data.game.items.find((i) => i.id === "hint_scroll")?.qty ?? 0)
              : 0
          }
          reviveCount={
            session.challengeKind === "streak"
              ? (data.game.items.find((i) => i.id === "revive_card")?.qty ?? 0)
              : 0
          }
          effect={profile.equippedEffect}
          onUseHint={async () => {
            try {
              await api.useItem({ itemId: "hint_scroll" });
              await invalidate();
              return true;
            } catch (e) {
              setNotice(e instanceof Error ? e.message : "用唔到提示卷。");
              return false;
            }
          }}
          onUseRevive={async () => {
            try {
              await api.useItem({ itemId: "revive_card" });
              await invalidate();
              return true;
            } catch (e) {
              setNotice(e instanceof Error ? e.message : "用唔到復活卡。");
              return false;
            }
          }}
          onFinish={(answers, duration, meta) => void handleFinish(answers, duration, meta)}
          onExit={() => setSession(null)}
        />
      ) : null}

      {result && !session ? (
        <ResultScreen
          result={result}
          explanationLang={profile.explanationLang}
          onClose={() => setResult(null)}
          onReview={() => {
            setResult(null);
            void launchPractice("review", "錯題重溫", { fresh: true });
          }}
          onBattle={() => {
            setResult(null);
            setTab("battle");
          }}
        />
      ) : null}
    </div>
  );
}

function NoticeBar({ text }: { text: string }) {
  return (
    <div className="pb-safe pointer-events-none fixed inset-x-0 bottom-20 z-50 flex justify-center px-4">
      <p role="alert" className="pop-in rounded-full bg-[var(--text)] px-4 py-2.5 text-sm font-bold text-[var(--bg)] shadow-lg">
        {text}
      </p>
    </div>
  );
}

function IconChip({ icon, value, color, label }: { icon: ReactNode; value: string; color: string; label: string }) {
  return (
    <span
      className="flex items-center gap-1.5 rounded-full border-[1.5px] border-[var(--border)] bg-[var(--surface)] px-3 py-1.5 text-sm font-black"
      aria-label={`${label} ${value}`}
    >
      <span style={{ color }} aria-hidden="true">{icon}</span>
      {value}
    </span>
  );
}

function HomeTab({
  data,
  launching,
  onLaunch,
  onLaunchSkill,
  onGoBattle,
  onGoAdventure,
  onGoPractice,
  onNotice,
}: {
  data: State;
  launching: boolean;
  onLaunch: (mode: PracticeMode, title: string, fresh?: boolean) => void;
  onLaunchSkill: (skill: string) => void;
  onGoBattle: () => void;
  onGoAdventure: () => void;
  onGoPractice: () => void;
  onNotice: (text: string) => void;
}) {
  const { profile, stats } = data;
  const goalPct = Math.min(100, Math.round((stats.todayMinutes / Math.max(1, profile.dailyMinutes)) * 100));
  const examDays = useMemo(() => {
    if (!profile.examDate) return null;
    return Math.ceil(
      (new Date(`${profile.examDate}T00:00:00`).getTime() - new Date(`${localToday()}T00:00:00`).getTime()) / 86400000,
    );
  }, [profile.examDate]);
  const equippedTitle = data.game.titles.find((t) => t.equipped);
  const shieldQty = data.game.items.find((i) => i.id === "streak_shield")?.qty ?? 0;

  return (
    <div>
      {/* Top row: who + the two numbers that matter today. */}
      <header className="flex items-center gap-3">
        <div
          className={`flex h-14 w-14 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] ${
            profile.equippedFrame ? profile.equippedFrame.replace("frame_", "frame-") : ""
          }`}
        >
          <Mascot outfit={profile.equippedMascot} size={46} />
        </div>
        <div className="min-w-0 flex-1">
          <h1 className="font-round truncate text-xl font-black">
            {profile.nickname ? `${profile.nickname}，` : ""}今日練英文
          </h1>
          <p className="truncate text-sm font-bold text-[var(--dim)]">
            {equippedTitle ? `「${equippedTitle.zh}」 · ` : ""}
            {profile.grade}
            {examDays !== null && examDays >= 0 ? ` · 考試仲有 ${examDays} 日` : ""}
          </p>
        </div>
        <div className="flex shrink-0 flex-col items-end gap-1.5">
          <IconChip icon={<Flame size={17} />} value={`${profile.streakDays} 日`} color="var(--coral)" label="連續" />
          <IconChip icon={<Coins size={17} />} value={String(data.game.coins)} color="var(--amber)" label="金幣" />
        </div>
      </header>

      {/* Hero: today's ring + level + the one main action. */}
      <section
        aria-label="今日進度"
        className={`panel mt-4 p-4 ${
          profile.equippedBackground ? profile.equippedBackground.replace("bg_", "bg-") : ""
        }`}
      >
        <div className="flex items-center gap-4">
          <ProgressRing
            pct={goalPct}
            label={`${stats.todayMinutes}/${profile.dailyMinutes}`}
            sub="分鐘"
          />
          <div className="min-w-0 flex-1">
            <LevelBar game={data.game} />
            <p className="mt-2 flex flex-wrap items-center gap-1.5">
              <span
                className="rounded-full px-2.5 py-1 text-xs font-black text-white"
                style={{ background: LEAGUE_COLOR[data.game.league.tierId] ?? "var(--accent)" }}
              >
                {data.game.league.tierZh}聯賽 · {data.game.league.weeklyXp} XP
              </span>
              {profile.doubleXpSessions > 0 ? (
                <span className="flex items-center gap-1 rounded-full bg-[var(--amber)] px-2.5 py-1 text-xs font-black text-white">
                  <Zap size={12} /> 雙倍 XP
                </span>
              ) : null}
              {shieldQty > 0 ? (
                <span className="flex items-center gap-1 rounded-full bg-[var(--surface-alt)] px-2.5 py-1 text-xs font-black text-[var(--accent)]">
                  <Shield size={12} /> 護盾 ×{shieldQty}
                </span>
              ) : null}
            </p>
          </div>
        </div>
        <button
          type="button"
          className="chunky mt-4 flex w-full items-center justify-center gap-2 py-4 text-lg"
          disabled={launching}
          onClick={() => onLaunch("commute", "通勤模式", stats.todaySessions > 0)}
        >
          <Play size={21} />
          {launching ? "準備題目緊…" : stats.todaySessions > 0 ? "再練一組" : "開始今日練習"}
        </button>
      </section>

      <div className="mt-3 grid gap-3">
        <EventBanner game={data.game} />
        <MissionList data={data} onNotice={onNotice} />
      </div>

      {/* Secondary entries stay folded: home keeps one main action. */}
      <details className="panel mt-4 p-4">
        <summary className="cursor-pointer font-black">
          更多練習
          {data.game.chest.dailyAvailable ? (
            <span className="ml-2 rounded-full bg-[var(--coral)] px-2 py-0.5 text-[11px] font-black text-white">
              寶箱可開
            </span>
          ) : null}
        </summary>
      <section aria-label="練習模式" className="mt-4 grid grid-cols-4 gap-2.5">
        {(
          [
            ["deep", "深造", "長文作文", BookOpen, "var(--accent)"],
            ["exam", "考試", "20 題限時", Timer, "var(--coral)"],
            [
              "review",
              "錯題",
              stats.dueCount > 0 ? `${stats.dueCount} 條到期` : "冇到期",
              RotateCcw,
              "var(--mint)",
            ],
            ["placement", "程度", "5 分鐘測試", Target, "var(--amber)"],
          ] as const
        ).map(([mode, title, desc, Icon, color]) => (
          <button
            key={mode}
            type="button"
            className="panel flex min-h-[92px] flex-col items-center justify-center gap-1 px-1 py-3 text-center"
            disabled={launching}
            onClick={() => onLaunch(mode, `${title}模式`, true)}
            aria-label={`${title}模式，${desc}`}
          >
            <span style={{ color }} aria-hidden="true">
              <Icon size={26} />
            </span>
            <span className="font-black">{title}</span>
            <span className="text-xs font-bold text-[var(--dim)]">{desc}</span>
          </button>
        ))}
      </section>

      <section aria-label="技能" className="mt-5">
        <div className="flex items-center justify-between">
          <h2 className="font-black">技能</h2>
          <button type="button" className="text-sm font-black text-[var(--accent)]" onClick={onGoPractice}>
            AI 出題 →
          </button>
        </div>
        <div className="mt-2.5 grid grid-cols-2 gap-2.5 min-[560px]:grid-cols-3">
          {stats.skillStats.map((s) => {
            const color = SKILL_COLOR[s.skill] ?? "var(--accent)";
            return (
              <button
                key={s.skill}
                type="button"
                className="panel p-3.5 text-left"
                disabled={launching}
                onClick={() => onLaunchSkill(s.skill)}
                aria-label={`練習${SKILL_ZH[s.skill] ?? s.skill}${s.total > 0 ? `，正確率 ${s.accuracy}%` : "，未開始"}`}
              >
                <span className="flex items-center justify-between">
                  <SkillBadge skill={s.skill} size={40} />
                  <span className="font-round text-lg font-black" style={{ color }}>
                    {s.total > 0 ? `${s.accuracy}%` : "–"}
                  </span>
                </span>
                <span className="mt-2 block font-black">
                  {SKILL_ZH[s.skill] ?? s.skill}
                  <span className="ml-1.5 text-xs font-bold text-[var(--dim)]">
                    Lv{data.game.skillLevels.find((l) => l.skill === s.skill)?.level ?? 1}
                  </span>
                </span>
                <span className="mt-1.5 block h-2 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                  <span
                    className="block h-full rounded-full transition-all"
                    style={{ width: `${s.accuracy}%`, background: color }}
                  />
                </span>
              </button>
            );
          })}
        </div>
      </section>
      <div className="mt-4 grid grid-cols-2 gap-2.5">
        <button
          type="button"
          className="chunky chunky-coral flex items-center justify-center gap-2 py-3"
          onClick={onGoBattle}
        >
          <Swords size={18} /> 挑戰朋友
        </button>
        <button
          type="button"
          className="chunky chunky-ghost flex items-center justify-center gap-2 py-3"
          onClick={onGoAdventure}
        >
          <MapIcon size={18} /> 冒險地圖
        </button>
      </div>
      </details>
    </div>
  );
}

function PracticeTab({
  data,
  launching,
  onLaunchSkill,
  onLaunchQuestions,
  onNotice,
}: {
  data: State;
  launching: boolean;
  onLaunchSkill: (skill: string) => void;
  onLaunchQuestions: (title: string, questions: Question[]) => void;
  onNotice: (text: string) => void;
}) {
  const [aiSkill, setAiSkill] = useState("vocab");
  const [aiQtype, setAiQtype] = useState("mcq");
  const [aiLevel, setAiLevel] = useState(data.profile.level);
  const [aiTopic, setAiTopic] = useState("");
  const generate = useMutation({
    mutationFn: () =>
      api.generateQuestions({
        skill: aiSkill as never,
        qtype: aiQtype as never,
        level: aiLevel,
        count: 5,
        topic: aiTopic.trim(),
      }),
    onSuccess: (res) => {
      if (res.questions.length > 0) {
        onLaunchQuestions(`AI 出題 · ${SKILL_ZH[aiSkill] ?? aiSkill}`, res.questions);
      } else {
        onNotice("AI 未出到題，請再試一次。");
      }
    },
    onError: () => onNotice("AI 出題暫時用唔到，可以先做內置題庫。"),
  });

  return (
    <div>
      <section aria-label="技能專項" className="grid grid-cols-2 gap-2.5 min-[560px]:grid-cols-3">
        {data.skills.map((skill) => {
          const stat = data.stats.skillStats.find((s) => s.skill === skill.id);
          return (
            <button
              key={skill.id}
              type="button"
              className="panel flex flex-col items-start gap-2 p-3.5 text-left"
              disabled={launching}
              onClick={() => onLaunchSkill(skill.id)}
            >
              <SkillBadge skill={skill.id} size={42} />
              <span className="font-black leading-tight">
                {skill.zh}
                <span className="block text-xs font-bold capitalize text-[var(--dim)]">{skill.en}</span>
              </span>
              <span
                className="text-sm font-black"
                style={{ color: SKILL_COLOR[skill.id] ?? "var(--accent)" }}
              >
                {stat && stat.total > 0 ? `${stat.accuracy}%` : "未開始"} · 10 題
              </span>
            </button>
          );
        })}
      </section>

      <section aria-label="AI 出題" className="panel mt-4 p-4">
        <h2 className="flex items-center gap-2 font-black">
          <Sparkles className="text-[var(--amber)]" size={20} /> AI 即時出題
          <span className="ml-auto text-xs font-bold text-[var(--dim)]">題庫 {data.bankSize} 條</span>
        </h2>
        <div className="mt-3 grid grid-cols-3 gap-2.5">
          <label className="block text-sm font-bold">
            技能
            <select
              aria-label="AI 出題技能"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-2.5 py-2.5 font-semibold"
              value={aiSkill}
              onChange={(e) => setAiSkill(e.target.value)}
            >
              {Object.entries(SKILL_ZH).map(([id, zh]) => (
                <option key={id} value={id}>{zh}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-bold">
            題型
            <select
              aria-label="AI 出題題型"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-2.5 py-2.5 font-semibold"
              value={aiQtype}
              onChange={(e) => setAiQtype(e.target.value)}
            >
              {["mcq", "fill", "cloze", "error", "short", "writing"].map((id) => (
                <option key={id} value={id}>{QTYPE_ZH[id]}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-bold">
            程度
            <select
              aria-label="AI 出題程度"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-2.5 py-2.5 font-semibold"
              value={aiLevel}
              onChange={(e) => setAiLevel(Number(e.target.value))}
            >
              {[1, 2, 3].map((level) => (
                <option key={level} value={level}>Lv{level} {LEVEL_ZH[level]}</option>
              ))}
            </select>
          </label>
        </div>
        <input
          aria-label="AI 出題主題（可選）"
          className="mt-2.5 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3.5 py-2.5 font-semibold outline-none focus:border-[var(--accent)]"
          placeholder="主題（可選）：環保、校園生活…"
          value={aiTopic}
          {...FIELDS.generateQuestions.topic}
          onChange={(e) => setAiTopic(e.target.value)}
        />
        <button
          type="button"
          className="chunky mt-3 flex w-full items-center justify-center gap-2 py-3.5"
          disabled={generate.isPending}
          onClick={() => generate.mutate()}
        >
          <Sparkles size={18} />
          {generate.isPending ? "出題緊，約十幾秒…" : "出 5 條新題"}
        </button>
      </section>

      <section aria-label="科目" className="mt-4 flex flex-wrap gap-2">
        {data.subjects.map((s) =>
          s.available ? (
            <span
              key={s.id}
              className="rounded-full bg-[var(--accent)] px-4 py-2 text-sm font-black text-[var(--on-accent)]"
            >
              {s.zh} {s.en}
            </span>
          ) : (
            <span
              key={s.id}
              className="flex items-center gap-1.5 rounded-full border-2 border-dashed border-[var(--border)] px-4 py-2 text-sm font-bold text-[var(--dim)]"
              aria-label={`${s.zh}即將推出`}
            >
              <Lock size={13} /> {s.zh}
            </span>
          ),
        )}
      </section>
    </div>
  );
}

function BattleTab({
  data,
  today,
  onNotice,
  onPlay,
}: {
  data: State;
  today: string;
  onNotice: (text: string) => void;
  onPlay: (challenge: Challenge, questions: Question[], timeLimitSec: number | null) => void;
}) {
  const queryClient = useQueryClient();
  const viewer = useSpaceViewer();
  const [joinCode, setJoinCode] = useState("");
  const [friendName, setFriendName] = useState("");
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const create = useMutation({
    mutationFn: (kind: "daily" | "duel" | "streak" | "boss" | "revenge" | "ambush") =>
      api.createChallenge({ kind, title: "", localDate: today }),
    onSuccess: async (res) => {
      await invalidate();
      onNotice(`挑戰碼 ${res.challenge.code}，俾朋友一齊玩`);
    },
    onError: (e) => onNotice(e instanceof Error ? e.message : "建立唔到挑戰，請再試一次。"),
  });

  const start = useMutation({
    mutationFn: (challengeId: number) => api.startChallenge({ challengeId }),
    onSuccess: (res) => onPlay(res.challenge, res.questions, res.timeLimitSec),
    onError: () => onNotice("開始唔到挑戰，請再試一次。"),
  });

  const join = useMutation({
    mutationFn: (code: string) => api.getChallenge({ code }),
    onSuccess: async (res) => {
      if (!res.challenge) {
        onNotice("搵唔到呢個挑戰碼，檢查下有冇打錯。");
        return;
      }
      await invalidate();
      start.mutate(res.challenge.id);
    },
    onError: () => onNotice("查詢失敗，請再試一次。"),
  });

  const addFriend = useMutation({
    mutationFn: (name: string) => api.addFriend({ name, note: "" }),
    onSuccess: async () => {
      setFriendName("");
      await invalidate();
    },
    onError: () => onNotice("加唔到朋友，請再試一次。"),
  });

  const removeFriend = useMutation({
    mutationFn: (id: number) => api.removeFriend({ id }),
    onSuccess: invalidate,
    onError: () => onNotice("移除唔到，請再試一次。"),
  });

  const present = viewer?.present ?? [];
  const ticketQty = data.game.items.find((i) => i.id === "challenge_ticket")?.qty ?? 0;

  return (
    <div>
      <div className="flex items-center justify-between gap-3">
        <h1 className="font-round text-2xl font-black">對戰</h1>
        <IconChip icon={<Ticket size={17} />} value={`挑戰券 ${ticketQty}`} color="var(--accent)" label="挑戰券" />
      </div>
      {present.length > 1 ? (
        <p className="mt-2 flex items-center gap-1.5 text-sm font-bold text-[var(--mint)]">
          <Users size={16} /> 而家喺度：{present.map((p) => p.name ?? "朋友").join("、")}
        </p>
      ) : null}

      {/* One big card per game mode: icon + name + one line. */}
      <section aria-label="建立挑戰" className="mt-4 grid gap-2.5">
        {(
          [
            ["daily", "每日同題", "同一組 10 題鬥準", CalendarDays, "chunky"],
            ["duel", "限時對戰", "10 題 · 5 分鐘", Timer, "chunky chunky-coral"],
            ["streak", "連勝挑戰", "答錯即完，鬥連對", Flame, "chunky chunky-mint"],
            ["boss", "團隊 Boss", "全隊合力答啱 60 題", Heart, "chunky"],
            ["ambush", "偷襲挑戰", "用 1 張挑戰券 · 限時 5 分鐘", Ticket, "chunky chunky-coral"],
          ] as const
        ).map(([kind, title, desc, Icon, cls]) => (
          <button
            key={kind}
            type="button"
            className={`${cls} flex min-h-[68px] items-center gap-3.5 px-5 py-3.5 text-left`}
            disabled={create.isPending}
            onClick={() => create.mutate(kind)}
          >
            <Icon size={28} className="shrink-0" aria-hidden="true" />
            <span>
              <span className="block text-lg font-black leading-tight">{title}</span>
              <span className="block text-sm font-bold opacity-90">{desc}</span>
            </span>
          </button>
        ))}
      </section>

      <section aria-label="用挑戰碼加入" className="panel mt-4 p-4">
        <h2 className="font-black">有挑戰碼？</h2>
        <div className="mt-2.5 flex gap-2">
          <input
            aria-label="挑戰碼"
            className="min-w-0 flex-1 rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 font-black uppercase tracking-widest outline-none focus:border-[var(--accent)]"
            placeholder="例如 K7M2QX"
            value={joinCode}
            {...FIELDS.getChallenge.code}
            onChange={(e) => setJoinCode(e.target.value.toUpperCase())}
          />
          <button
            type="button"
            className="chunky shrink-0 px-5 py-3"
            disabled={joinCode.trim().length < 4 || join.isPending || start.isPending}
            onClick={() => join.mutate(joinCode.trim())}
          >
            加入
          </button>
        </div>
      </section>

      <section aria-label="挑戰列表" className="mt-6">
        <h2 className="flex items-center gap-2 font-black">
          <Trophy className="text-[var(--amber)]" size={20} /> 排行榜
        </h2>
        {data.challenges.length === 0 ? (
          <div className="mt-3">
            <EmptyState text="未有挑戰，開個每日同題啦。" />
          </div>
        ) : (
          <div className="mt-3 grid gap-3">
            {data.challenges.map((challenge) => (
              <article key={challenge.id} className="panel p-4">
                <div className="flex items-start justify-between gap-3">
                  <div className="min-w-0">
                    <h3 className="font-black">{challenge.title}</h3>
                    <p className="text-sm font-bold text-[var(--dim)]">
                      {challenge.questionCount} 題 ·{" "}
                      <span className="font-black tracking-widest text-[var(--accent)]">{challenge.code}</span>
                      {challenge.createdByName ? ` · ${challenge.createdByName}` : ""}
                    </p>
                  </div>
                  <div className="flex shrink-0 flex-col gap-1.5">
                    <button
                      type="button"
                      className="chunky px-4 py-2.5 text-sm"
                      disabled={start.isPending}
                      onClick={() => start.mutate(challenge.id)}
                    >
                      {challenge.entries.some((e) => e.isSelf) ? "再戰" : "挑戰"}
                    </button>
                    {challenge.entries.some((e) => !e.isSelf) ? (
                      <button
                        type="button"
                        className="chunky chunky-ghost px-4 py-2 text-xs"
                        disabled={create.isPending}
                        onClick={() => create.mutate("revenge")}
                      >
                        復仇戰
                      </button>
                    ) : null}
                  </div>
                </div>
                {challenge.kind === "boss" ? (
                  <div className="mt-3 flex items-center gap-2.5">
                    <Heart size={18} className="shrink-0 text-[var(--coral)]" aria-hidden="true" />
                    <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                      <div
                        className="h-full rounded-full bg-[var(--coral)] transition-all"
                        style={{
                          width: `${Math.min(100, Math.round((challenge.teamCorrect / Math.max(1, challenge.target)) * 100))}%`,
                        }}
                      />
                    </div>
                    <span className="text-sm font-black text-[var(--dim)]">
                      {challenge.teamCorrect}/{challenge.target}
                      {challenge.teamCorrect >= challenge.target ? " 已擊敗！" : ""}
                    </span>
                  </div>
                ) : null}
                {challenge.entries.length > 0 ? (
                  <ol className="mt-3 grid gap-1.5">
                    {challenge.entries.slice(0, 5).map((entry, i) => (
                      <li
                        key={entry.id}
                        className={`flex items-center justify-between gap-2 rounded-xl px-3 py-2 text-sm font-bold ${
                          entry.isSelf ? "bg-[var(--surface-alt)] text-[var(--accent)]" : "text-[var(--dim)]"
                        }`}
                      >
                        <span className="flex min-w-0 items-center gap-2">
                          {i === 0 ? (
                            <Crown size={16} className="shrink-0 text-[var(--amber)]" aria-hidden="true" />
                          ) : (
                            <Medal size={16} className="shrink-0" aria-hidden="true" />
                          )}
                          <span className="truncate">
                            {entry.playerName}
                            {entry.isSelf ? "（你）" : ""}
                          </span>
                          {entry.titleZh ? (
                            <span className="shrink-0 rounded-full bg-[var(--amber)] px-1.5 py-0.5 text-[11px] font-black text-white">
                              {entry.titleZh}
                            </span>
                          ) : null}
                        </span>
                        <span className="shrink-0">
                          {entry.score} 分 · {entry.correct}/{entry.total} · {formatClock(entry.durationSec)}
                        </span>
                      </li>
                    ))}
                  </ol>
                ) : (
                  <p className="mt-2 text-sm font-bold text-[var(--dim)]">未有人作答，做第一個啦。</p>
                )}
              </article>
            ))}
          </div>
        )}
      </section>

      {data.leaderboard.length > 0 ? (
        <section aria-label="總排行榜" className="panel mt-4 p-4">
          <h2 className="font-black">朋友總榜</h2>
          <ol className="mt-2.5 grid gap-1.5">
            {data.leaderboard.map((row, i) => (
              <li key={`${row.playerName}-${i}`} className="flex items-center justify-between text-sm font-bold">
                <span>
                  {i + 1}. {row.playerName}
                  {row.titleZh ? <span className="ml-1.5 text-xs text-[var(--dim)]">「{row.titleZh}」</span> : null}
                  {row.isSelf ? "（你）" : ""}
                </span>
                <span className="text-[var(--dim)]">
                  {row.totalScore} 分 · {row.games} 場
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {data.improvementBoard.length > 0 ? (
        <section aria-label="進步排行榜" className="panel mt-4 p-4">
          <h2 className="flex items-center gap-2 font-black">
            <TrendingUp className="text-[var(--mint)]" size={19} /> 進步榜
            <span className="text-xs font-bold text-[var(--dim)]">今週 vs 上週正確率</span>
          </h2>
          <ol className="mt-2.5 grid gap-1.5">
            {data.improvementBoard.map((row, i) => (
              <li
                key={`${row.playerName}-${i}`}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-bold ${
                  row.isSelf ? "bg-[var(--surface-alt)] text-[var(--accent)]" : "text-[var(--dim)]"
                }`}
              >
                <span>
                  {i + 1}. {row.playerName}
                  {row.isSelf ? "（你）" : ""}
                </span>
                <span>
                  {row.lastWeek}% → {row.thisWeek}%（{row.delta > 0 ? `+${row.delta}` : row.delta}）
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      {data.friendStreaks.length > 0 ? (
        <section aria-label="朋友連續紀錄" className="panel mt-4 p-4">
          <h2 className="flex items-center gap-2 font-black">
            <Flame className="text-[var(--coral)]" size={19} /> 連續紀錄
          </h2>
          <ol className="mt-2.5 grid gap-1.5">
            {data.friendStreaks.map((row, i) => (
              <li
                key={`${row.playerName}-${i}`}
                className={`flex items-center justify-between rounded-xl px-3 py-2 text-sm font-bold ${
                  row.isSelf ? "bg-[var(--surface-alt)] text-[var(--accent)]" : "text-[var(--dim)]"
                }`}
              >
                <span>
                  {row.playerName}
                  {row.titleZh ? <span className="ml-1.5 text-xs">「{row.titleZh}」</span> : null}
                  {row.isSelf ? "（你）" : ""}
                </span>
                <span className="flex items-center gap-1">
                  Lv{row.level} {row.rank} · <Flame size={14} className="text-[var(--coral)]" aria-hidden="true" />
                  {row.streakDays} 日
                </span>
              </li>
            ))}
          </ol>
        </section>
      ) : null}

      <section aria-label="朋友名單" className="panel mt-4 p-4">
        <h2 className="flex items-center gap-2 font-black">
          <Users className="text-[var(--accent)]" size={19} /> 挑戰朋友
        </h2>
        <div className="mt-2.5 flex gap-2">
          <input
            aria-label="朋友名稱"
            className="min-w-0 flex-1 rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-semibold outline-none focus:border-[var(--accent)]"
            placeholder="同學個名"
            value={friendName}
            {...FIELDS.addFriend.name}
            onChange={(e) => setFriendName(e.target.value)}
          />
          <button
            type="button"
            className="chunky chunky-ghost flex shrink-0 items-center gap-1 px-4 py-2.5 text-sm"
            disabled={!friendName.trim() || addFriend.isPending}
            onClick={() => addFriend.mutate(friendName.trim())}
          >
            <Plus size={16} /> 加入
          </button>
        </div>
        {data.friends.length > 0 ? (
          <ul className="mt-3 grid gap-1.5">
            {data.friends.map((friend) => (
              <li key={friend.id} className="flex items-center justify-between rounded-xl bg-[var(--surface-alt)] px-3 py-2 font-bold">
                {friend.name}
                <button
                  type="button"
                  aria-label={`移除朋友 ${friend.name}`}
                  className="flex h-9 w-9 items-center justify-center rounded-full text-[var(--dim)]"
                  onClick={() => removeFriend.mutate(friend.id)}
                >
                  <Trash2 size={16} />
                </button>
              </li>
            ))}
          </ul>
        ) : null}
      </section>
    </div>
  );
}

const MATERIAL_KINDS: Record<string, string> = {
  note: "筆記",
  homework: "功課",
  test: "測驗",
  mistake: "錯題",
  vocab: "生字表",
};

function LibraryTab({ data, onNotice }: { data: State; onNotice: (text: string) => void }) {
  const queryClient = useQueryClient();
  const [kind, setKind] = useState("note");
  const [title, setTitle] = useState("");
  const [body, setBody] = useState("");
  const [shared, setShared] = useState(false);
  const [image, setImage] = useState<{ dataBase64: string; mimeType: string; name: string } | null>(null);
  const [titleError, setTitleError] = useState("");
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const add = useMutation({
    mutationFn: () =>
      api.addMaterial({
        kind: kind as never,
        title: title.trim(),
        body: body.trim(),
        shared,
        image: image ? { dataBase64: image.dataBase64, mimeType: image.mimeType } : undefined,
      }),
    onSuccess: async () => {
      setTitle("");
      setBody("");
      setImage(null);
      setShared(false);
      await invalidate();
      onNotice("已存入資料庫");
    },
    onError: () => onNotice("儲存失敗，張相可能太大，請再試一次。"),
  });

  const toggleShare = useMutation({
    mutationFn: (args: { id: number; shared: boolean }) => api.updateMaterialSharing(args),
    onSuccess: invalidate,
    onError: () => onNotice("更改分享設定失敗。"),
  });
  const remove = useMutation({
    mutationFn: (id: number) => api.deleteMaterial({ id }),
    onSuccess: invalidate,
    onError: () => onNotice("刪除失敗。"),
  });

  const pickImage = async (file: File | undefined) => {
    if (!file) return;
    try {
      const encoded = await fileToBase64(file);
      setImage({ dataBase64: encoded.dataBase64, mimeType: encoded.mimeType, name: file.name });
    } catch {
      onNotice("讀唔到呢張相，請揀另一張。");
    }
  };

  return (
    <div>
      <section aria-label="新增資料" className="panel p-4">
        <h2 className="font-black">新增資料</h2>
        <div className="mt-3 flex flex-wrap gap-2">
          {Object.entries(MATERIAL_KINDS).map(([id, zh]) => (
            <button
              key={id}
              type="button"
              aria-pressed={kind === id}
              className={`pick px-3.5 py-2 text-sm font-bold ${kind === id ? "pick-selected" : ""}`}
              onClick={() => setKind(id)}
            >
              {zh}
            </button>
          ))}
        </div>
        <label className="mt-4 block text-sm font-bold" htmlFor="material-title">
          標題
        </label>
        <input
          id="material-title"
          className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 font-semibold outline-none focus:border-[var(--accent)]"
          placeholder="例如：Unit 3 生字表"
          value={title}
          {...FIELDS.addMaterial.title}
          onChange={(e) => setTitle(e.target.value)}
        />
        {titleError ? (
          <p className="mt-1 text-sm font-bold text-[var(--coral)]" role="alert">{titleError}</p>
        ) : null}
        <label className="mt-3 block text-sm font-bold" htmlFor="material-body">
          內容（可選）
        </label>
        <textarea
          id="material-body"
          className="mt-1 min-h-24 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-2.5 outline-none focus:border-[var(--accent)]"
          placeholder="打低重點、錯題或者生字…"
          value={body}
          {...FIELDS.addMaterial.body}
          onChange={(e) => setBody(e.target.value)}
        />
        <div className="mt-3 flex flex-wrap items-center gap-3">
          <label className="chunky chunky-ghost cursor-pointer px-4 py-2.5 text-sm">
            {image ? `已揀相：${image.name}` : "影相 / 上載相片"}
            <input
              type="file"
              accept="image/*"
              aria-label="上載資料相片"
              className="sr-only"
              onChange={(e) => void pickImage(e.target.files?.[0])}
            />
          </label>
          <label className="flex cursor-pointer items-center gap-2 text-sm font-bold">
            <input
              type="checkbox"
              className="h-5 w-5 accent-[var(--accent)]"
              checked={shared}
              onChange={(e) => setShared(e.target.checked)}
            />
            分享俾同學
          </label>
        </div>
        <button
          type="button"
          className="chunky mt-4 w-full py-3.5"
          disabled={add.isPending}
          onClick={() => {
            if (!title.trim()) {
              setTitleError("俾個標題先，之後先搵得返。");
              return;
            }
            setTitleError("");
            add.mutate();
          }}
        >
          {add.isPending ? "儲存緊…" : "存入資料庫"}
        </button>
        <p className="mt-2 text-center text-xs font-bold text-[var(--dim)]">預設私人，分享由你決定。</p>
      </section>

      <section aria-label="資料列表" className="mt-4 grid gap-3">
        {data.materials.length === 0 ? (
          <EmptyState text="未有資料，影低功課或錯題存入嚟啦。" />
        ) : (
          data.materials.map((material) => (
            <article key={material.id} className="panel p-4">
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <h3 className="font-black">{material.title}</h3>
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-bold text-[var(--dim)]">
                    <span className="rounded-full bg-[var(--surface-alt)] px-2 py-0.5 text-xs text-[var(--accent)]">
                      {MATERIAL_KINDS[material.kind] ?? material.kind}
                    </span>
                    {material.isOwn ? (material.shared ? "已分享" : "私人") : `${material.ownerName || "同學"} 分享`}
                  </p>
                </div>
                {material.isOwn ? (
                  <div className="flex shrink-0 items-center gap-1">
                    <button
                      type="button"
                      className="chunky chunky-ghost px-3 py-2 text-xs"
                      onClick={() => toggleShare.mutate({ id: material.id, shared: !material.shared })}
                    >
                      {material.shared ? "取消分享" : "分享"}
                    </button>
                    <button
                      type="button"
                      aria-label={`刪除資料 ${material.title}`}
                      className="flex h-10 w-10 items-center justify-center rounded-full text-[var(--dim)]"
                      onClick={() => remove.mutate(material.id)}
                    >
                      <Trash2 size={17} />
                    </button>
                  </div>
                ) : null}
              </div>
              {material.body ? (
                <p className="mt-2 whitespace-pre-line text-sm leading-relaxed">{material.body}</p>
              ) : null}
              {material.imageUrl ? (
                <img
                  src={material.imageUrl}
                  alt={`資料相片：${material.title}`}
                  className="mt-3 max-h-80 w-full rounded-2xl object-contain"
                />
              ) : null}
            </article>
          ))
        )}
      </section>
    </div>
  );
}

function MeTab({
  data,
  onNotice,
  onRetakePlacement,
}: {
  data: State;
  onNotice: (text: string) => void;
  onRetakePlacement: () => void;
}) {
  const queryClient = useQueryClient();
  const profile = data.profile;
  const [nickname, setNickname] = useState(profile.nickname);
  const [dailyMinutes, setDailyMinutes] = useState(profile.dailyMinutes);
  const [explanationLang, setExplanationLang] = useState(profile.explanationLang);
  const [level, setLevel] = useState(profile.level);
  const [weakSkills, setWeakSkills] = useState<string[]>(profile.weakSkills);
  const [target, setTarget] = useState(profile.target);
  const [examDate, setExamDate] = useState(profile.examDate ?? "");
  const [confirmReset, setConfirmReset] = useState(false);
  const invalidate = () => queryClient.invalidateQueries({ queryKey: ["state"] });

  const save = useMutation({
    mutationFn: () =>
      api.saveProfile({
        nickname: nickname.trim() || profile.nickname || "學習者",
        grade: profile.grade,
        examSystem: profile.examSystem,
        examDate: examDate || null,
        target: target.trim(),
        level,
        dailyMinutes,
        explanationLang: explanationLang as "en" | "zh" | "mixed",
        weakSkills: weakSkills as never,
        questionTypes: profile.questionTypes as never,
      }),
    onSuccess: async () => {
      await invalidate();
      onNotice("學習計劃已更新");
    },
    onError: () => onNotice("儲存唔到設定，請再試一次。"),
  });

  const reset = useMutation({
    mutationFn: () => api.resetProgress({}),
    onSuccess: async () => {
      setConfirmReset(false);
      await invalidate();
      onNotice("進度已清除，重新出發");
    },
    onError: () => onNotice("清除失敗。"),
  });

  const equippedTitle = data.game.titles.find((t) => t.equipped);

  return (
    <div>
      <section
        aria-label="個人檔案卡"
        className={`panel p-4 ${
          profile.equippedBackground ? profile.equippedBackground.replace("bg_", "bg-") : ""
        }`}
      >
        <div className="flex items-center gap-4">
          <div
            className={`flex h-20 w-20 shrink-0 items-center justify-center rounded-full bg-[var(--surface)] ${
              profile.equippedFrame ? profile.equippedFrame.replace("frame_", "frame-") : ""
            }`}
          >
            <Mascot outfit={profile.equippedMascot} size={66} />
          </div>
          <div className="min-w-0 flex-1">
            <p className="font-round truncate text-xl font-black">
              {profile.nickname || "學習者"}
              {equippedTitle ? (
                <span className="ml-2 rounded-full bg-[var(--amber)] px-2.5 py-0.5 align-middle text-xs font-black text-white">
                  {equippedTitle.zh}
                </span>
              ) : null}
            </p>
            <p className="truncate text-sm font-bold opacity-80">
              {profile.grade} · {profile.examSystem}
              {profile.target ? ` · ${profile.target}` : ""}
            </p>
            <div className="mt-2">
              <LevelBar game={data.game} />
            </div>
          </div>
        </div>
        <div className="mt-4 grid grid-cols-4 gap-2 text-center">
          {(
            [
              [<Flame key="i" size={18} />, `${profile.streakDays}`, "連續日", "var(--coral)"],
              [<Zap key="i" size={18} />, `${profile.xp}`, "XP", "var(--amber)"],
              [<Target key="i" size={18} />, `${data.stats.accuracy}%`, "正確率", "var(--mint)"],
              [<Coins key="i" size={18} />, `${data.game.coins}`, "金幣", "var(--amber)"],
            ] as const
          ).map(([icon, value, label, color]) => (
            <div key={label} className="rounded-2xl bg-[var(--surface-alt)] px-1 py-2.5">
              <span className="flex justify-center" style={{ color }} aria-hidden="true">{icon}</span>
              <span className="font-round mt-0.5 block font-black leading-tight">{value}</span>
              <span className="block text-[11px] font-bold text-[var(--dim)]">{label}</span>
            </div>
          ))}
        </div>
        <div className="mt-4">
          <p className="text-xs font-black text-[var(--dim)]">最近 7 日</p>
          <div className="mt-1.5 flex items-end gap-2" aria-label="最近七日練習分鐘">
            {data.stats.week.map((day) => (
              <div key={day.date} className="flex flex-1 flex-col items-center gap-1">
                <div
                  className="w-full rounded-t-lg bg-[var(--accent)]"
                  style={{
                    height: `${Math.max(4, Math.min(48, day.minutes * 2))}px`,
                    opacity: day.minutes > 0 ? 1 : 0.18,
                  }}
                  title={`${day.date}：${day.minutes} 分鐘`}
                />
                <span className="text-[11px] font-bold text-[var(--dim)]">{day.date.slice(8)}日</span>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section aria-label="學習計劃設定" className="panel mt-4 p-4">
        <h2 className="font-black">學習計劃</h2>
        <div className="mt-3 grid gap-3 sm:grid-cols-2">
          <label className="block text-sm font-bold">
            暱稱
            <input
              aria-label="暱稱"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 font-semibold outline-none focus:border-[var(--accent)]"
              value={nickname}
              {...FIELDS.saveProfile.nickname}
              onChange={(e) => setNickname(e.target.value)}
            />
          </label>
          <label className="block text-sm font-bold">
            目標
            <input
              aria-label="學習目標"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 font-semibold outline-none focus:border-[var(--accent)]"
              value={target}
              {...FIELDS.saveProfile.target}
              onChange={(e) => setTarget(e.target.value)}
            />
          </label>
          <label className="block text-sm font-bold">
            考試日期
            <input
              aria-label="考試日期"
              type="date"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 font-semibold outline-none focus:border-[var(--accent)]"
              value={examDate}
              onChange={(e) => setExamDate(e.target.value)}
            />
          </label>
          <label className="block text-sm font-bold">
            每日目標
            <select
              aria-label="每日目標分鐘"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 font-semibold"
              value={dailyMinutes}
              onChange={(e) => setDailyMinutes(Number(e.target.value))}
            >
              {[10, 15, 20, 30, 45].map((m) => (
                <option key={m} value={m}>{m} 分鐘</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-bold">
            程度
            <select
              aria-label="程度"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 font-semibold"
              value={level}
              onChange={(e) => setLevel(Number(e.target.value))}
            >
              {[1, 2, 3].map((l) => (
                <option key={l} value={l}>Lv{l} {LEVEL_ZH[l]}</option>
              ))}
            </select>
          </label>
          <label className="block text-sm font-bold">
            解釋語言
            <select
              aria-label="解釋語言"
              className="mt-1 w-full rounded-xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-2.5 font-semibold"
              value={explanationLang}
              onChange={(e) => setExplanationLang(e.target.value)}
            >
              <option value="mixed">中英混合</option>
              <option value="zh">中文解釋</option>
              <option value="en">全英文</option>
            </select>
          </label>
        </div>
        <p className="mt-4 text-sm font-bold">想加強</p>
        <div className="mt-2 flex flex-wrap gap-2">
          {Object.entries(SKILL_ZH).map(([id, zh]) => (
            <button
              key={id}
              type="button"
              aria-pressed={weakSkills.includes(id)}
              className={`pick flex items-center gap-1.5 px-3.5 py-2 text-sm font-bold ${
                weakSkills.includes(id) ? "pick-selected" : ""
              }`}
              onClick={() =>
                setWeakSkills(weakSkills.includes(id) ? weakSkills.filter((s) => s !== id) : [...weakSkills, id])
              }
            >
              <span
                className="h-2.5 w-2.5 rounded-full"
                style={{ background: SKILL_COLOR[id] ?? "var(--accent)" }}
                aria-hidden="true"
              />
              {zh}
            </button>
          ))}
        </div>
        <div className="mt-4 flex gap-2.5">
          <button type="button" className="chunky flex-1 py-3" disabled={save.isPending} onClick={() => save.mutate()}>
            {save.isPending ? "儲存緊…" : "儲存計劃"}
          </button>
          <button type="button" className="chunky chunky-ghost px-5 py-3" onClick={onRetakePlacement}>
            重做程度測試
          </button>
        </div>
      </section>

      <section aria-label="最近練習" className="panel mt-4 p-4">
        <h2 className="font-black">最近練習</h2>
        {data.stats.recentSessions.length === 0 ? (
          <p className="mt-1.5 text-sm font-bold text-[var(--dim)]">未有紀錄，去首頁開始第一組啦。</p>
        ) : (
          <ul className="mt-2.5 grid gap-2">
            {data.stats.recentSessions.map((s) => (
              <li key={s.id} className="flex items-center justify-between gap-2 text-sm font-bold">
                <span className="truncate">
                  {MODE_ZH[s.mode] ?? s.mode}
                  {s.note ? <span className="text-[var(--dim)]"> · {s.note}</span> : null}
                </span>
                <span className="shrink-0 text-[var(--dim)]">
                  {s.localDate.slice(5)} · {s.correct}/{s.total} · +{s.xp} XP
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <section aria-label="清除進度" className="panel mt-4 p-4">
        <h2 className="font-black text-[var(--coral)]">清除進度</h2>
        <p className="mt-1 text-sm font-bold text-[var(--dim)]">清答題、XP 同連續日數，保留檔案同資料庫。</p>
        {confirmReset ? (
          <div className="mt-3 flex gap-2.5">
            <button type="button" className="chunky chunky-coral flex-1 py-3" disabled={reset.isPending} onClick={() => reset.mutate()}>
              確認清除
            </button>
            <button type="button" className="chunky chunky-ghost flex-1 py-3" onClick={() => setConfirmReset(false)}>
              唔好啦
            </button>
          </div>
        ) : (
          <button
            type="button"
            className="chunky chunky-ghost mt-3 px-5 py-3 text-[var(--coral)]"
            onClick={() => setConfirmReset(true)}
          >
            清除我嘅進度
          </button>
        )}
      </section>

      <p className="mt-4 text-center text-xs font-bold text-[var(--dim)]">
        <Gem size={12} className="mr-1 inline" aria-hidden="true" />
        Quizlingo · 開源個人化學習空間 · 英文科優先，其他科目即將推出
      </p>
    </div>
  );
}

function LevelUpBanner({ game }: { game: GameSummary }) {
  useEffect(() => {
    playLevelUp();
  }, []);
  return (
    <div className="level-burst mx-auto mt-4 max-w-md rounded-3xl bg-[var(--accent)] p-5 text-[var(--on-accent)]" role="status">
      <p className="flex items-center justify-center gap-2 text-lg font-black">
        <Sparkles aria-hidden="true" /> 升級啦！
      </p>
      <p className="font-round mt-1 text-3xl font-black">
        Lv{game.levelBefore} → Lv{game.levelAfter} {game.rankAfter}
      </p>
    </div>
  );
}

function ResultScreen({
  result,
  explanationLang,
  onClose,
  onReview,
  onBattle,
}: {
  result: ResultState;
  explanationLang: string;
  onClose: () => void;
  onReview: () => void;
  onBattle: () => void;
}) {
  const pct = result.total > 0 ? Math.round((result.correct / result.total) * 100) : 0;
  const wrong = result.results.filter((r) => !r.correct).length;
  const bossResult = result.game?.boss ?? null;
  const headline =
    bossResult
      ? bossResult.won
        ? `擊敗「${bossResult.bossZh}」！`
        : `「${bossResult.bossZh}」仲未倒下`
      : result.mode === "placement"
      ? `你嘅程度係 Lv${result.level ?? 2} ${LEVEL_ZH[result.level ?? 2] ?? ""}`
      : pct >= 90
        ? "勁到爆，幾乎全對！"
        : pct >= 70
          ? "做得好，繼續保持！"
          : pct >= 45
            ? "錯題會幫你補返"
            : "唔緊要，錯題已排入重溫";

  return (
    <div className="fixed inset-0 z-40 overflow-y-auto bg-[var(--bg)]">
      <div className="pt-safe mx-auto w-full max-w-2xl px-4 pb-10">
        <div className="pop-in flex flex-col items-center pt-8 text-center">
          <Mascot outfit="" size={72} />
          <div className="mt-2">
            <ProgressRing
              pct={pct}
              size={128}
              stroke={12}
              color={pct >= 70 ? "var(--mint)" : pct >= 45 ? "var(--amber)" : "var(--coral)"}
              label={`${pct}%`}
              sub={`${result.correct}/${result.total} 題`}
            />
          </div>
          <h1 className="font-round mt-4 text-2xl font-black">{headline}</h1>
          <p className="mt-1 font-bold text-[var(--dim)]">{result.title}</p>
          <div className="mt-4 flex flex-wrap justify-center gap-2">
            <IconChip icon={<Zap size={17} />} value={`+${result.xpEarned} XP`} color="var(--amber)" label="獲得" />
            {result.game ? (
              <IconChip icon={<Coins size={17} />} value={`+${result.game.coinsEarned}`} color="var(--amber)" label="金幣" />
            ) : null}
            {result.streakDays !== undefined ? (
              <IconChip icon={<Flame size={17} />} value={`${result.streakDays} 日`} color="var(--coral)" label="連續" />
            ) : null}
            {result.score !== undefined ? (
              <IconChip icon={<Trophy size={17} />} value={`${result.score} 分`} color="var(--accent)" label="分數" />
            ) : null}
            {result.rank !== undefined ? (
              <IconChip icon={<Medal size={17} />} value={`第 ${result.rank} 名`} color="var(--mint)" label="排名" />
            ) : null}
          </div>
          {bossResult ? (
            <div
              className={`pop-in panel mt-4 w-full max-w-md p-4 ${bossResult.won ? "border-[var(--amber)]" : ""}`}
              role="status"
            >
              <div className="flex items-center justify-center gap-3">
                {BOSS_IMAGES[bossResult.zoneId] ? (
                  <img
                    src={BOSS_IMAGES[bossResult.zoneId]}
                    alt={`Boss ${bossResult.bossZh}`}
                    className={`h-16 w-16 rounded-full border-[3px] object-cover ${
                      bossResult.won ? "border-[var(--amber)] opacity-70 grayscale-[35%]" : "border-[var(--coral)]"
                    }`}
                    draggable={false}
                  />
                ) : null}
                <div className="text-left">
                  <p className="flex items-center gap-1" aria-label={`Boss 星星 ${bossResult.stars} / 3`}>
                    {[0, 1, 2].map((i) => (
                      <Star
                        key={i}
                        size={20}
                        aria-hidden="true"
                        className={
                          i < bossResult.stars
                            ? "fill-[var(--amber)] text-[var(--amber)]"
                            : "text-[var(--border)]"
                        }
                      />
                    ))}
                  </p>
                  <p className="mt-0.5 text-sm font-bold text-[var(--dim)]">
                    造成 {bossResult.damageDealt}/{bossResult.bossHp} 傷害 · 剩 {bossResult.heartsLeft} 心
                  </p>
                </div>
              </div>
              {bossResult.rewardZh.length > 0 ? (
                <ul className="mt-3 grid gap-1.5">
                  {bossResult.rewardZh.map((reward) => (
                    <li key={reward} className="flex items-center justify-center gap-2 font-black text-[var(--amber)]">
                      <Gift size={16} aria-hidden="true" /> {reward}
                    </li>
                  ))}
                </ul>
              ) : bossResult.won ? (
                <p className="mt-2 text-sm font-bold text-[var(--dim)]">再戰刷三星，下一章已解鎖！</p>
              ) : (
                <p className="mt-2 text-sm font-bold text-[var(--dim)]">
                  唔扣任何嘢，XP 照計。練多陣弱點技能再嚟挑戰！
                </p>
              )}
            </div>
          ) : null}
          {result.game && result.game.levelAfter > result.game.levelBefore ? (
            <LevelUpBanner game={result.game} />
          ) : null}
          {result.game?.doubleXpUsed ? (
            <p className="mt-3 flex items-center gap-1.5 font-black text-[var(--amber)]">
              <Zap size={17} aria-hidden="true" /> 雙倍 XP 生效！
            </p>
          ) : null}
          {result.game?.shieldUsed ? (
            <p className="mt-3 flex items-center gap-1.5 font-black text-[var(--accent)]">
              <Shield size={17} aria-hidden="true" /> 護盾守住連續紀錄！
            </p>
          ) : null}
          {result.game && result.game.newUnlocks.length > 0 ? (
            <div className="pop-in panel mt-4 w-full max-w-md border-[var(--amber)] p-4">
              <p className="flex items-center justify-center gap-2 font-black">
                <Sparkles className="text-[var(--amber)]" aria-hidden="true" /> 新解鎖！
              </p>
              <ul className="mt-2 grid gap-1.5">
                {result.game.newUnlocks.map((unlock) => (
                  <li
                    key={`${unlock.kind}-${unlock.refId}`}
                    className="flex items-center justify-center gap-2 font-bold"
                    style={{ color: RARITY_COLOR[unlock.rarity] ?? "var(--text)" }}
                  >
                    {unlock.zh}
                    <RarityBadge rarity={unlock.rarity} />
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
        </div>

        <section aria-label="逐題回顧" className="mt-7 grid gap-2.5">
          <h2 className="font-black">
            回顧{wrong > 0 ? <span className="ml-2 text-sm text-[var(--coral)]">{wrong} 條錯題</span> : null}
          </h2>
          {result.results.map((r, i) => {
            const q = result.questions.find((item) => item.key === r.qkey);
            const mine = result.answers.find((a) => a.qkey === r.qkey);
            if (r.correct) {
              return (
                <article key={r.qkey} className="panel flex items-center gap-3 px-4 py-3">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--mint)] font-black text-white" aria-hidden="true">
                    ✓
                  </span>
                  <p className="min-w-0 flex-1 truncate font-bold">
                    {i + 1}. {q?.prompt ?? r.qkey}
                  </p>
                  {q ? <SkillBadge skill={q.skill} size={28} /> : null}
                </article>
              );
            }
            return (
              <article key={r.qkey} className="panel border-[var(--coral)] p-4">
                <p className="flex items-start gap-3 font-bold">
                  <span className="flex h-7 w-7 shrink-0 items-center justify-center rounded-full bg-[var(--coral)] font-black text-white" aria-hidden="true">
                    ✗
                  </span>
                  <span className="min-w-0 flex-1">
                    {i + 1}. {q?.prompt ?? r.qkey}
                  </span>
                  {q ? <SkillBadge skill={q.skill} size={28} /> : null}
                </p>
                {mine?.answer ? (
                  <p className="mt-2 text-sm text-[var(--dim)]">
                    你答：{mine.answer.length > 160 ? `${mine.answer.slice(0, 160)}…` : mine.answer}
                  </p>
                ) : null}
                <p className="mt-1 text-sm">
                  <span className="font-bold">正確答案：</span>
                  {r.modelAnswer}
                </p>
                <p className="mt-1.5 whitespace-pre-line text-sm leading-relaxed text-[var(--dim)]">
                  {explanationFor(r, explanationLang)}
                </p>
                {r.transcript ? (
                  <details className="mt-2">
                    <summary className="cursor-pointer text-sm font-bold text-[var(--accent)]">聆聽文本</summary>
                    <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{r.transcript}</p>
                  </details>
                ) : null}
              </article>
            );
          })}
        </section>

        <div className="mt-7 grid gap-2.5">
          {wrong > 0 && result.mode !== "review" ? (
            <button type="button" className="chunky chunky-mint w-full py-3.5" onClick={onReview}>
              即刻重溫錯題
            </button>
          ) : null}
          <button type="button" className="chunky chunky-coral w-full py-3.5" onClick={onBattle}>
            挑戰朋友
          </button>
          <button type="button" className="chunky w-full py-3.5" onClick={onClose}>
            返首頁
          </button>
        </div>
      </div>
    </div>
  );
}
