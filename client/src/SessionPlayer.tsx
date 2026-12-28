import { useEffect, useMemo, useRef, useState } from "react";
import { useMutation } from "@tanstack/react-query";
import { Check, Flame, Heart, Lightbulb, PartyPopper, Pause, Play, RotateCcw, Sparkle, Sparkles, Star, Swords, Timer, X } from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { api } from "./api";

const FIELDS = actionFields<typeof Actions>();
import {
  BOSS_PLAYER_HEARTS,
  QTYPE_ZH,
  SKILL_COLOR,
  SKILL_ZH,
  bossDamage,
  buzz,
  explanationFor,
  formatClock,
  gradeLocal,
  playCorrect,
  playWrong,
  seededShuffle,
  type AnswerRecord,
  type Question,
} from "./lib";
import listeningLibrary from "./assets/listening-library.mp3";
import listeningSportsday from "./assets/listening-sportsday.mp3";
import listeningTrain from "./assets/listening-train.mp3";
import listeningClub from "./assets/listening-club.mp3";
import { SkillBadge } from "./Game";

const AUDIO: Record<string, string> = {
  library: listeningLibrary,
  sportsday: listeningSportsday,
  train: listeningTrain,
  club: listeningClub,
};

export interface SessionMeta {
  hintQkeys: string[];
  revivedQkeys: string[];
}

export interface BossBattleInfo {
  bossZh: string;
  bossHp: number;
  /** Skill id the boss is weak to, or "all" for the final boss. */
  weaknessSkill: string;
  img?: string;
}

export interface SessionPlayerProps {
  title: string;
  boss?: BossBattleInfo;
  note?: string;
  questions: Question[];
  reserves?: Question[];
  timeLimitSec: number | null;
  feedback: "instant" | "none" | "sudden";
  explanationLang: string;
  submitting: boolean;
  hintCount?: number;
  reviveCount?: number;
  effect?: string;
  onUseHint?: () => Promise<boolean>;
  onUseRevive?: () => Promise<boolean>;
  onFinish: (answers: AnswerRecord[], durationSec: number, meta: SessionMeta) => void;
  onExit: () => void;
}

export function SessionPlayer(props: SessionPlayerProps) {
  const [questions, setQuestions] = useState<Question[]>(props.questions);
  const [combo, setCombo] = useState(0);
  const [xpFlies, setXpFlies] = useState<{ id: number; xp: number }[]>([]);
  const [hintQkeys, setHintQkeys] = useState<string[]>([]);
  const [revivedQkeys, setRevivedQkeys] = useState<string[]>([]);
  const [hintShownFor, setHintShownFor] = useState<string | null>(null);
  const [comebackFor, setComebackFor] = useState<string[]>([]);
  const [revivedThis, setRevivedThis] = useState(false);
  const [index, setIndex] = useState(0);
  const [draft, setDraft] = useState("");
  const [writingScore, setWritingScore] = useState<number | undefined>(undefined);
  const [checked, setChecked] = useState<boolean | null>(null);
  const [answers, setAnswers] = useState<AnswerRecord[]>([]);
  const [confirmExit, setConfirmExit] = useState(false);
  // Boss battle state: correct answers damage the boss (combo crits,
  // weakness bonus), wrong answers cost a heart, 4-combo refills one.
  const [bossHpLeft, setBossHpLeft] = useState(props.boss?.bossHp ?? 0);
  const [hearts, setHearts] = useState(BOSS_PLAYER_HEARTS);
  const [lastHit, setLastHit] = useState<{ dmg: number; crit: boolean; healed: boolean; key: number } | null>(null);
  const [countered, setCountered] = useState(0);
  const [elapsed, setElapsed] = useState(0);
  const startedAt = useRef(Date.now());
  const finished = useRef(false);

  const question = questions[index];
  const total = questions.length;
  const remaining = props.timeLimitSec !== null ? Math.max(0, props.timeLimitSec - elapsed) : null;
  const streak = useMemo(() => {
    let run = 0;
    for (let i = answers.length - 1; i >= 0; i--) {
      const a = answers[i];
      if (!a) break;
      const q = questions.find((item) => item.key === a.qkey);
      if (q && gradeLocal(q, a.answer, a.writingScore)) run++;
      else if (revivedQkeys.includes(a.qkey)) continue;
      else break;
    }
    return run;
  }, [answers, questions, revivedQkeys]);

  useEffect(() => {
    const timer = setInterval(() => {
      setElapsed(Math.floor((Date.now() - startedAt.current) / 1000));
    }, 500);
    return () => clearInterval(timer);
  }, []);

  const finish = (finalAnswers: AnswerRecord[]) => {
    if (finished.current) return;
    finished.current = true;
    const duration = Math.max(1, Math.floor((Date.now() - startedAt.current) / 1000));
    props.onFinish(
      finalAnswers.length > 0 ? finalAnswers : [{ qkey: questions[0]?.key ?? "", answer: "" }],
      duration,
      { hintQkeys, revivedQkeys },
    );
  };

  useEffect(() => {
    if (remaining !== null && remaining <= 0 && !finished.current) {
      const withDraft =
        question && draft.trim() && !answers.some((a) => a.qkey === question.key)
          ? [...answers, { qkey: question.key, answer: draft, writingScore }]
          : answers;
      finish(withDraft);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  if (!question) return null;

  const isLast = index >= total - 1;
  const bossWon = Boolean(props.boss) && bossHpLeft <= 0;
  const bossLost = Boolean(props.boss) && hearts <= 0;
  const bossTerminal = bossWon || bossLost;
  const suddenDeath = props.feedback === "sudden" && checked === false && !revivedThis;
  const canSubmitDraft = draft.trim().length > 0;

  const recordAndNext = () => {
    const nextAnswers = [...answers, { qkey: question.key, answer: draft, writingScore }];
    if (isLast || suddenDeath || bossTerminal) {
      finish(nextAnswers);
      return;
    }
    setAnswers(nextAnswers);
    setIndex(index + 1);
    setDraft("");
    setWritingScore(undefined);
    setChecked(null);
    setHintShownFor(null);
    setRevivedThis(false);
  };

  const onPrimary = () => {
    if (props.feedback === "none") {
      recordAndNext();
      return;
    }
    if (checked === null) {
      const correct = gradeLocal(question, draft, writingScore);
      setChecked(correct);
      if (correct) {
        const nextCombo = combo + 1;
        setCombo(nextCombo);
        if (props.boss) {
          const weaknessHit =
            props.boss.weaknessSkill === "all" || question.skill === props.boss.weaknessSkill;
          const dmg = bossDamage(question.level, nextCombo, weaknessHit);
          setBossHpLeft((hp) => Math.max(0, hp - dmg));
          const healed = nextCombo % 4 === 0 && hearts < BOSS_PLAYER_HEARTS;
          if (nextCombo % 4 === 0) {
            setHearts((h) => Math.min(BOSS_PLAYER_HEARTS, h + 1));
          }
          setLastHit({ dmg, crit: nextCombo >= 3, healed, key: Date.now() });
        }
        playCorrect(nextCombo);
        buzz(nextCombo >= 5 ? [30, 40, 30] : 30);
        const xp = 8 + question.level * 2;
        const id = Date.now();
        setXpFlies((flies) => [...flies, { id, xp }]);
        window.setTimeout(() => setXpFlies((flies) => flies.filter((f) => f.id !== id)), 950);
      } else {
        setCombo(0);
        playWrong();
        buzz([50, 40, 50]);
        if (props.boss) {
          setHearts((h) => Math.max(0, h - 1));
          setCountered(Date.now());
          setLastHit(null);
        }
      }
      return;
    }
    recordAndNext();
  };

  const primaryLabel =
    props.feedback !== "none" && checked === null
      ? "檢查答案"
      : bossWon
        ? "領取勝利獎勵"
        : bossLost
          ? "睇結果"
          : suddenDeath || isLast
            ? props.feedback === "none"
              ? "交卷"
              : "睇結果"
            : "下一題";

  const comebackCandidate =
    !props.boss &&
    checked === false && props.feedback === "instant" && !comebackFor.includes(question.key)
      ? (props.reserves ?? []).find(
          (r) => r.skill === question.skill && !questions.some((q) => q.key === r.key),
        )
      : undefined;

  const insertComeback = () => {
    if (!comebackCandidate) return;
    setQuestions((qs) => [...qs.slice(0, index + 1), comebackCandidate, ...qs.slice(index + 1)]);
    setComebackFor((list) => [...list, question.key]);
  };

  const useHint = async () => {
    if (!props.onUseHint || hintShownFor === question.key) return;
    const ok = await props.onUseHint();
    if (ok) {
      setHintShownFor(question.key);
      setHintQkeys((list) => [...list, question.key]);
    }
  };

  const useRevive = async () => {
    if (!props.onUseRevive) return;
    const ok = await props.onUseRevive();
    if (ok) {
      setRevivedThis(true);
      setRevivedQkeys((list) => [...list, question.key]);
      buzz([40, 40, 80]);
    }
  };

  const hintText = (() => {
    if (hintShownFor !== question.key) return null;
    if (question.options && question.options.length > 0) {
      const wrong = question.options.find((o) => o !== question.answer);
      return wrong ? `提示：唔係「${wrong}」，排除一個先。` : null;
    }
    if (question.qtype === "fill" && question.answer) {
      return `提示：答案以「${question.answer.charAt(0)}」開頭，共 ${question.answer.length} 個字母。`;
    }
    return question.explanationZh ? `提示：${question.explanationZh}` : null;
  })();

  return (
    <div className="fixed inset-0 z-40 flex flex-col bg-[var(--bg)]">
      <div className="pt-safe">
        <div className="mx-auto flex w-full max-w-2xl items-center gap-3 px-4 pt-3">
          <button
            type="button"
            aria-label="離開練習"
            className="flex h-10 w-10 shrink-0 items-center justify-center rounded-full text-[var(--dim)]"
            onClick={() => setConfirmExit(true)}
          >
            <X size={22} />
          </button>
          <div className="h-3.5 flex-1 overflow-hidden rounded-full bg-[var(--surface-alt)]">
            <div
              className="h-full rounded-full bg-[var(--mint)] transition-all duration-300"
              style={{ width: `${((index + (checked !== null ? 1 : 0)) / total) * 100}%` }}
            />
          </div>
          <span className="relative flex shrink-0 items-center gap-2">
            {xpFlies.map((fly) => (
              <span
                key={fly.id}
                className="xp-fly pointer-events-none absolute -top-1 right-0 font-black text-[var(--amber)]"
                aria-hidden="true"
              >
                +{fly.xp} XP
              </span>
            ))}
            {combo >= 2 ? (
              <span
                key={combo}
                className="combo-pulse flex items-center gap-1 font-black text-[var(--coral)]"
                aria-label={`連擊 ${combo}`}
              >
                <Flame size={18} /> {combo} 連擊
              </span>
            ) : null}
          </span>
          {props.feedback === "sudden" ? (
            <span className="flex shrink-0 items-center gap-1 font-bold text-[var(--coral)]">
              <Flame size={18} /> {streak + (checked ? 1 : 0)}
            </span>
          ) : (
            <span
              className={`flex shrink-0 items-center gap-1 text-sm font-bold ${
                remaining !== null && remaining < 60 ? "text-[var(--coral)]" : "text-[var(--dim)]"
              }`}
            >
              <Timer size={16} />
              {remaining !== null ? formatClock(remaining) : formatClock(elapsed)}
            </span>
          )}
        </div>
        <div className="mx-auto w-full max-w-2xl px-4 pt-2">
          <p className="text-sm font-bold text-[var(--dim)]">
            {props.title} · {index + 1}/{total}
          </p>
          {index === 0 && props.note ? (
            <p className="mt-1 text-sm text-[var(--dim)]">{props.note}</p>
          ) : null}
          {props.boss ? (
            <div
              className="mt-2.5 flex items-center gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-3 py-2.5"
              aria-label={`Boss ${props.boss.bossZh}，血量 ${bossHpLeft} / ${props.boss.bossHp}，你有 ${hearts} 心`}
            >
              <span className="relative shrink-0" aria-hidden="true">
                {props.boss.img ? (
                  <img
                    key={lastHit?.key ?? "idle"}
                    src={props.boss.img}
                    alt=""
                    className={`h-14 w-14 rounded-full border-[3px] border-[var(--coral)] object-cover ${lastHit ? "shake-x" : ""} ${bossWon ? "opacity-50 grayscale" : ""}`}
                    draggable={false}
                  />
                ) : (
                  <span className="flex h-14 w-14 items-center justify-center rounded-full bg-[var(--coral)] text-white">
                    <Swords size={26} />
                  </span>
                )}
                {lastHit && checked ? (
                  <span
                    key={lastHit.key}
                    className={`xp-fly pointer-events-none absolute -top-2 left-1/2 -translate-x-1/2 whitespace-nowrap font-black ${
                      lastHit.crit ? "text-lg text-[var(--coral)]" : "text-[var(--amber)]"
                    }`}
                  >
                    -{lastHit.dmg}
                    {lastHit.crit ? " 暴擊！" : ""}
                  </span>
                ) : null}
              </span>
              <div className="min-w-0 flex-1" aria-hidden="true">
                <p className="flex items-baseline justify-between gap-2">
                  <span className="truncate font-black">{props.boss.bossZh}</span>
                  <span className="shrink-0 text-xs font-black text-[var(--coral)]">
                    HP {bossHpLeft}/{props.boss.bossHp}
                  </span>
                </p>
                <div className="mt-1 h-3 overflow-hidden rounded-full bg-[var(--surface-alt)]">
                  <div
                    className="h-full rounded-full bg-[var(--coral)] transition-all duration-500"
                    style={{ width: `${Math.max(0, Math.round((bossHpLeft / props.boss.bossHp) * 100))}%` }}
                  />
                </div>
                <p
                  key={countered}
                  className={`mt-1.5 flex items-center gap-0.5 ${countered && checked === false ? "shake-x" : ""}`}
                >
                  {Array.from({ length: BOSS_PLAYER_HEARTS }, (_, i) => (
                    <Heart
                      key={i}
                      size={16}
                      className={
                        i < hearts
                          ? "fill-[var(--coral)] text-[var(--coral)]"
                          : "fill-[var(--surface-alt)] text-[var(--border)]"
                      }
                    />
                  ))}
                  <span className="ml-1 text-xs font-bold text-[var(--dim)]">
                    {bossWon ? "擊敗 Boss！" : bossLost ? "心心用晒，唔扣任何嘢" : "答錯扣 1 心 · 4 連擊回 1 心"}
                  </span>
                </p>
              </div>
            </div>
          ) : null}
        </div>
      </div>

      {confirmExit ? (
        <div className="mx-auto w-full max-w-2xl px-4 pt-3">
          <div className="pop-in flex items-center justify-between gap-3 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-3">
            <p className="text-sm font-bold">而家離開，未完成嘅進度唔會儲存。</p>
            <div className="flex shrink-0 gap-2">
              <button
                type="button"
                className="chunky chunky-ghost px-3 py-2 text-sm"
                onClick={() => setConfirmExit(false)}
              >
                繼續答
              </button>
              <button
                type="button"
                className="chunky chunky-coral px-3 py-2 text-sm"
                onClick={props.onExit}
              >
                離開
              </button>
            </div>
          </div>
        </div>
      ) : null}

      <div className="min-h-0 flex-1 overflow-y-auto">
        <div className="mx-auto w-full max-w-2xl px-4 pb-6 pt-3">
          {checked === null && (props.hintCount ?? 0) > 0 && props.feedback !== "none" ? (
            <button
              type="button"
              className="chunky chunky-ghost mb-3 flex items-center gap-1.5 px-4 py-2 text-sm"
              disabled={hintShownFor === question.key}
              onClick={() => void useHint()}
            >
              <Lightbulb size={16} className="text-[var(--amber)]" />
              {hintShownFor === question.key ? "已用提示（XP 減半）" : `提示 ×${props.hintCount}`}
            </button>
          ) : null}
          {hintText ? (
            <p className="pop-in mb-3 rounded-2xl border-2 border-[var(--amber)] bg-[color-mix(in_srgb,var(--amber)_10%,var(--surface))] p-3.5 text-sm font-bold" role="status">
              {hintText}
            </p>
          ) : null}
          <QuestionView
            key={question.key}
            question={question}
            value={draft}
            checked={checked}
            explanationLang={props.explanationLang}
            onChange={(value, score) => {
              setDraft(value);
              if (score !== undefined) setWritingScore(score);
            }}
          />

          {checked !== null ? (
            <div
              className={`${checked ? "pop-in" : "shake-x"} mt-4 rounded-2xl border-2 p-4 ${
                checked
                  ? "border-[var(--mint)] bg-[color-mix(in_srgb,var(--mint)_10%,var(--surface))]"
                  : "border-[var(--coral)] bg-[color-mix(in_srgb,var(--coral)_8%,var(--surface))]"
              }`}
              role="status"
            >
              <p className="flex items-center gap-2 text-lg font-black">
                {checked ? (
                  <>
                    <Check className="text-[var(--mint)]" /> 答啱咗！
                  </>
                ) : (
                  <>
                    <X className="text-[var(--coral)]" />
                    {suddenDeath ? "答錯，連勝結束！" : "差少少，睇下點解"}
                  </>
                )}
              </p>
              {props.boss && checked && lastHit ? (
                <p className="mt-1.5 flex items-center gap-1.5 font-black text-[var(--coral)]">
                  <Swords size={16} />
                  造成 {lastHit.dmg} 傷害{lastHit.crit ? "，暴擊！" : "！"}
                  {bossWon ? " Boss 倒下啦！" : ""}
                  {lastHit.healed ? " 回復 1 心" : ""}
                </p>
              ) : null}
              {props.boss && checked === false ? (
                <p className="mt-1.5 flex items-center gap-1.5 font-black text-[var(--coral)]">
                  <Heart size={16} className="fill-[var(--coral)]" />
                  Boss 反擊，扣 1 心（剩 {hearts} 心）
                </p>
              ) : null}
              {!checked ? (
                <p className="mt-2 text-sm">
                  <span className="font-bold">正確答案：</span>
                  {question.qtype === "matching" && question.pairs
                    ? question.pairs.map(([a, b]) => `${a} → ${b}`).join("；")
                    : question.answer}
                </p>
              ) : null}
              <p className="mt-2 whitespace-pre-line text-sm leading-relaxed text-[var(--dim)]">
                {explanationFor(question, props.explanationLang)}
              </p>
              {checked && props.effect ? (
                <span className="pointer-events-none relative block h-0" aria-hidden="true">
                  {[0, 1, 2, 3, 4].map((i) => (
                    <span
                      key={i}
                      className="sparkle-pop absolute text-[var(--amber)]"
                      style={{ left: `${12 + i * 18}%`, top: -34, animationDelay: `${i * 0.07}s` }}
                    >
                      {props.effect === "effect_confetti" ? (
                        <PartyPopper size={20} />
                      ) : props.effect === "effect_stars" ? (
                        <Star size={20} />
                      ) : (
                        <Sparkle size={20} />
                      )}
                    </span>
                  ))}
                </span>
              ) : null}
              {checked === false && props.feedback === "sudden" && !revivedThis && (props.reviveCount ?? 0) > 0 ? (
                <button
                  type="button"
                  className="chunky chunky-coral mt-3 flex w-full items-center justify-center gap-2 py-3"
                  onClick={() => void useRevive()}
                >
                  <Heart size={18} /> 用復活卡（剩 {props.reviveCount}）
                </button>
              ) : null}
              {revivedThis ? (
                <p className="mt-3 flex items-center gap-1.5 font-black text-[var(--mint)]">
                  <Heart size={18} /> 復活成功！
                </p>
              ) : null}
              {comebackCandidate ? (
                <button
                  type="button"
                  className="chunky chunky-mint mt-3 flex w-full items-center justify-center gap-2 py-3"
                  onClick={insertComeback}
                >
                  <RotateCcw size={18} /> 翻身題：試一條類似題
                </button>
              ) : null}
              {comebackFor.includes(question.key) && checked === false ? (
                <p className="mt-3 text-sm font-bold text-[var(--mint)]">
                  翻身題排咗下一題。
                </p>
              ) : null}
              {question.transcript ? (
                <details className="mt-3">
                  <summary className="cursor-pointer text-sm font-bold text-[var(--accent)]">
                    睇聆聽文本
                  </summary>
                  <p className="mt-1 text-sm leading-relaxed text-[var(--dim)]">{question.transcript}</p>
                </details>
              ) : null}
            </div>
          ) : null}
        </div>
      </div>

      <div className="pb-safe border-t border-[var(--border)] bg-[var(--surface)]">
        <div className="mx-auto w-full max-w-2xl px-4 py-3">
          <button
            type="button"
            className={`chunky w-full py-3.5 text-lg ${checked === false ? "chunky-coral" : checked ? "chunky-mint" : ""}`}
            disabled={(!canSubmitDraft && checked === null) || props.submitting}
            onClick={onPrimary}
          >
            {props.submitting ? "批改緊…" : primaryLabel}
          </button>
        </div>
      </div>
    </div>
  );
}

function QuestionView({
  question,
  value,
  checked,
  explanationLang,
  onChange,
}: {
  question: Question;
  value: string;
  checked: boolean | null;
  explanationLang: string;
  onChange: (value: string, writingScore?: number) => void;
}) {
  const locked = checked !== null;
  const options = useMemo(
    () => (question.options ? seededShuffle(question.options, question.key) : []),
    [question],
  );

  return (
    <div>
      <div className="flex items-center gap-2.5">
        <SkillBadge skill={question.skill} size={34} />
        <span className="font-black" style={{ color: SKILL_COLOR[question.skill] ?? "var(--accent)" }}>
          {SKILL_ZH[question.skill] ?? question.skill}
        </span>
        <span className="text-sm font-bold text-[var(--dim)]">{QTYPE_ZH[question.qtype] ?? question.qtype}</span>
        <span className="ml-auto flex items-center gap-1" aria-label={`難度 Lv${question.level}`}>
          {[1, 2, 3].map((d) => (
            <span
              key={d}
              className="h-2 w-2 rounded-full"
              style={{ background: d <= question.level ? "var(--amber)" : "var(--surface-alt)" }}
              aria-hidden="true"
            />
          ))}
        </span>
      </div>

      {question.passage ? (
        <div className="mt-3 max-h-56 overflow-y-auto rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-4">
          <p className="whitespace-pre-line text-[15px] leading-relaxed">{question.passage}</p>
        </div>
      ) : null}

      {question.qtype === "listening" ? <ListeningPlayer question={question} /> : null}

      <h2 className="font-round mt-4 text-xl font-bold leading-snug">{question.prompt}</h2>

      <div className="mt-4">
        {(question.qtype === "mcq" ||
          question.qtype === "cloze" ||
          question.qtype === "error" ||
          question.qtype === "listening") && (
          <div className="grid gap-2.5">
            {options.map((option, optionIndex) => {
              const selected = value === option;
              const stateClass = locked
                ? option === question.answer
                  ? "pick-correct"
                  : selected
                    ? "pick-wrong"
                    : ""
                : selected
                  ? "pick-selected"
                  : "";
              return (
                <button
                  key={option}
                  type="button"
                  disabled={locked}
                  aria-pressed={selected}
                  className={`pick flex min-h-[56px] items-center gap-3 px-4 py-3.5 text-left text-base font-semibold ${stateClass}`}
                  onClick={() => onChange(option)}
                >
                  <span
                    className={`font-round flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-black ${
                      locked && option === question.answer
                        ? "bg-[var(--mint)] text-white"
                        : locked && selected
                          ? "bg-[var(--coral)] text-white"
                          : selected
                            ? "bg-[var(--accent)] text-[var(--on-accent)]"
                            : "bg-[var(--surface-alt)] text-[var(--dim)]"
                    }`}
                    aria-hidden="true"
                  >
                    {locked && option === question.answer ? "✓" : locked && selected ? "✗" : "ABCD"[optionIndex] ?? optionIndex + 1}
                  </span>
                  <span className="min-w-0">{option}</span>
                </button>
              );
            })}
          </div>
        )}

        {question.qtype === "fill" && (
          <input
            aria-label="填空答案"
            className="w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-lg font-semibold outline-none focus:border-[var(--accent)]"
            placeholder="打你嘅答案…"
            value={value}
            disabled={locked}
            autoComplete="off"
            onChange={(e) => onChange(e.target.value)}
          />
        )}

        {question.qtype === "short" && (
          <textarea
            aria-label="短答答案"
            className="min-h-28 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-base outline-none focus:border-[var(--accent)]"
            placeholder="用英文寫你嘅答案…"
            value={value}
            disabled={locked}
            onChange={(e) => onChange(e.target.value)}
          />
        )}

        {question.qtype === "writing" && (
          <WritingView
            question={question}
            value={value}
            locked={locked}
            explanationLang={explanationLang}
            onChange={onChange}
          />
        )}

        {question.qtype === "matching" && question.pairs && (
          <MatchingView question={question} locked={locked} onChange={(v) => onChange(v)} />
        )}

        {question.qtype === "ordering" && question.words && (
          <OrderingView question={question} locked={locked} onChange={(v) => onChange(v)} />
        )}
      </div>
    </div>
  );
}

function ListeningPlayer({ question }: { question: Question }) {
  const audioRef = useRef<HTMLAudioElement | null>(null);
  const [playing, setPlaying] = useState(false);
  const [plays, setPlays] = useState(0);
  const [showText, setShowText] = useState(false);
  const src = question.audioKey ? AUDIO[question.audioKey] : undefined;

  if (!src) {
    return (
      <div className="mt-3 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-4">
        <p className="text-sm font-bold text-[var(--dim)]">AI 聆聽題，睇文本作答。</p>
        {question.transcript ? (
          showText ? (
            <p className="mt-2 text-[15px] leading-relaxed">{question.transcript}</p>
          ) : (
            <button
              type="button"
              className="chunky chunky-ghost mt-3 px-4 py-2 text-sm"
              onClick={() => setShowText(true)}
            >
              顯示聆聽文本
            </button>
          )
        ) : null}
      </div>
    );
  }

  return (
    <div className="mt-3 flex items-center gap-4 rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] p-4">
      <button
        type="button"
        aria-label={playing ? "暫停聆聽錄音" : "播放聆聽錄音"}
        className="chunky flex h-14 w-14 shrink-0 items-center justify-center !rounded-full"
        onClick={() => {
          const audio = audioRef.current;
          if (!audio) return;
          if (playing) {
            audio.pause();
            setPlaying(false);
          } else {
            void audio.play();
            setPlaying(true);
            setPlays((p) => p + 1);
          }
        }}
      >
        {playing ? <Pause size={24} /> : <Play size={24} />}
      </button>
      <div>
        <p className="font-bold">聆聽錄音</p>
        <p className="text-sm text-[var(--dim)]">
          {plays === 0 ? "撳播放" : `已播 ${plays} 次`}
        </p>
      </div>
      <audio
        ref={audioRef}
        src={src}
        preload="auto"
        onEnded={() => setPlaying(false)}
        aria-label="聆聽練習錄音"
      />
    </div>
  );
}

function WritingView({
  question,
  value,
  locked,
  explanationLang,
  onChange,
}: {
  question: Question;
  value: string;
  locked: boolean;
  explanationLang: string;
  onChange: (value: string, writingScore?: number) => void;
}) {
  const words = value.trim() ? value.trim().split(/\s+/).length : 0;
  const grade = useMutation({
    mutationFn: () =>
      api.gradeWriting({
        prompt: question.prompt,
        text: value,
        explanationLang: (["en", "zh", "mixed"].includes(explanationLang)
          ? explanationLang
          : "mixed") as "en" | "zh" | "mixed",
      }),
    onSuccess: (result) => onChange(value, result.score),
  });
  const result = grade.data;

  return (
    <div>
      <textarea
        {...FIELDS.gradeWriting.text}
        aria-label="寫作答案"
        className="min-h-44 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3.5 text-base leading-relaxed outline-none focus:border-[var(--accent)]"
        placeholder="喺度寫你嘅英文作文…"
        value={value}
        disabled={locked}
        onChange={(e) => onChange(e.target.value)}
      />
      <div className="mt-2 flex items-center justify-between gap-3">
        <span className="text-sm font-bold text-[var(--dim)]">{words} words</span>
        <button
          type="button"
          className="chunky chunky-ghost flex items-center gap-1.5 px-4 py-2 text-sm"
          disabled={words < 10 || grade.isPending || locked}
          onClick={() => grade.mutate()}
        >
          <Sparkles size={16} />
          {grade.isPending ? "AI 批改緊…" : "AI 批改"}
        </button>
      </div>
      {grade.isError ? (
        <p className="mt-2 text-sm font-bold text-[var(--coral)]" role="alert">
          AI 批改暫時用唔到，你可以照交卷，之後再搵 Muse 幫你睇。
        </p>
      ) : null}
      {result ? (
        <div className="pop-in mt-3 rounded-2xl border-2 border-[var(--accent)] bg-[var(--surface)] p-4">
          <p className="text-lg font-black">
            AI 評分：<span className="text-[var(--accent)]">{result.score} / 10</span>
          </p>
          {result.strengths.length > 0 ? (
            <div className="mt-2">
              <p className="text-sm font-bold text-[var(--mint)]">做得好</p>
              <ul className="mt-1 list-disc pl-5 text-sm leading-relaxed">
                {result.strengths.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.improvements.length > 0 ? (
            <div className="mt-2">
              <p className="text-sm font-bold text-[var(--coral)]">可以改善</p>
              <ul className="mt-1 list-disc pl-5 text-sm leading-relaxed">
                {result.improvements.map((s) => (
                  <li key={s}>{s}</li>
                ))}
              </ul>
            </div>
          ) : null}
          {result.correctedExample ? (
            <p className="mt-2 text-sm leading-relaxed">
              <span className="font-bold">改寫例子：</span>
              {result.correctedExample}
            </p>
          ) : null}
        </div>
      ) : null}
    </div>
  );
}

function MatchingView({
  question,
  locked,
  onChange,
}: {
  question: Question;
  locked: boolean;
  onChange: (value: string) => void;
}) {
  const pairs = question.pairs ?? [];
  const rights = useMemo(
    () => seededShuffle(pairs.map((pair) => pair[1] ?? ""), `${question.key}-rights`),
    [pairs, question.key],
  );
  const [assigned, setAssigned] = useState<Record<string, string>>({});
  const [selectedLeft, setSelectedLeft] = useState<string | null>(null);

  const assign = (left: string, right: string) => {
    const next = { ...assigned };
    for (const key of Object.keys(next)) {
      if (next[key] === right) delete next[key];
    }
    next[left] = right;
    setAssigned(next);
    setSelectedLeft(null);
    onChange(JSON.stringify(next));
  };

  return (
    <div>
      <p className="text-sm text-[var(--dim)]">撳左邊，再撳右邊配對。</p>
      <div className="mt-3 grid grid-cols-2 gap-3">
        <div className="grid content-start gap-2.5">
          {pairs.map((pair) => {
            const left = pair[0] ?? "";
            return (
            <button
              key={left}
              type="button"
              disabled={locked}
              aria-pressed={selectedLeft === left}
              aria-label={`配對項目 ${left}`}
              className={`pick px-3 py-3 text-left font-bold ${
                selectedLeft === left ? "pick-selected" : assigned[left] ? "pick-correct" : ""
              }`}
              onClick={() => setSelectedLeft(selectedLeft === left ? null : left)}
            >
              {left}
              {assigned[left] ? (
                <span className="mt-0.5 block text-xs font-semibold text-[var(--dim)]">
                  → {assigned[left]}
                </span>
              ) : null}
            </button>
            );
          })}
        </div>
        <div className="grid content-start gap-2.5">
          {rights.map((right) => {
            const usedBy = Object.entries(assigned).find(([, r]) => r === right)?.[0];
            return (
              <button
                key={right}
                type="button"
                disabled={locked || !selectedLeft}
                aria-label={`解釋 ${right}`}
                className={`pick px-3 py-3 text-left text-sm font-semibold ${usedBy ? "opacity-45" : ""}`}
                onClick={() => {
                  if (selectedLeft) assign(selectedLeft, right);
                }}
              >
                {right}
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}

function OrderingView({
  question,
  locked,
  onChange,
}: {
  question: Question;
  locked: boolean;
  onChange: (value: string) => void;
}) {
  const words = question.words ?? [];
  const [built, setBuilt] = useState<number[]>([]);
  const remaining = words.map((word, i) => ({ word, i })).filter(({ i }) => !built.includes(i));

  const update = (next: number[]) => {
    setBuilt(next);
    onChange(next.map((i) => words[i] ?? "").join(" "));
  };

  return (
    <div>
      <p className="text-sm text-[var(--dim)]">撳字詞砌句子，再撳可以拎走。</p>
      <div
        aria-label="你砌嘅句子"
        className="mt-3 flex min-h-16 flex-wrap content-start gap-2 rounded-2xl border-2 border-dashed border-[var(--border)] bg-[var(--surface)] p-3"
      >
        {built.length === 0 ? (
          <span className="text-sm text-[var(--dim)]">句子喺度出現…</span>
        ) : (
          built.map((wordIndex, position) => (
            <button
              key={`${wordIndex}-${position}`}
              type="button"
              disabled={locked}
              aria-label={`拎走 ${words[wordIndex] ?? ""}`}
              className="pick pick-selected px-3 py-2 font-bold"
              onClick={() => update(built.filter((_, p) => p !== position))}
            >
              {words[wordIndex]}
            </button>
          ))
        )}
      </div>
      <div className="mt-3 flex flex-wrap gap-2">
        {remaining.map(({ word, i }) => (
          <button
            key={i}
            type="button"
            disabled={locked}
            aria-label={`加入 ${word}`}
            className="pick px-3 py-2 font-bold"
            onClick={() => update([...built, i])}
          >
            {word}
          </button>
        ))}
      </div>
    </div>
  );
}
