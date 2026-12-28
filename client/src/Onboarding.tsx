import { useState } from "react";
import { ArrowLeft, ArrowRight, Gauge, Sparkles } from "lucide-react";
import { actionFields } from "@hatch/space-sdk/fields" with { type: "macro" };
import type { Actions } from "../../server/src/actions";
import { LEVEL_ZH, QTYPE_ZH, SKILL_COLOR, SKILL_ZH } from "./lib";
import { Mascot, SkillBadge } from "./Game";

const FIELDS = actionFields<typeof Actions>();

export interface OnboardingData {
  nickname: string;
  grade: string;
  examSystem: string;
  examDate: string | null;
  target: string;
  level: number;
  dailyMinutes: number;
  explanationLang: "en" | "zh" | "mixed";
  weakSkills: string[];
  questionTypes: string[];
  wantsPlacement: boolean;
}

const GRADES = ["中一", "中二", "中三", "中四", "中五", "中六"];
const EXAM_SYSTEMS = ["DSE 香港中學文憑", "校內考試", "IB", "GCSE / IGCSE", "其他"];
const SKILL_IDS = Object.keys(SKILL_ZH);
const QTYPE_IDS = Object.keys(QTYPE_ZH);

export function Onboarding({
  initialNickname,
  saving,
  onComplete,
}: {
  initialNickname: string;
  saving: boolean;
  onComplete: (data: OnboardingData) => void;
}) {
  const [step, setStep] = useState(0);
  const [nickname, setNickname] = useState(initialNickname);
  const [grade, setGrade] = useState("中四");
  const [examSystem, setExamSystem] = useState(EXAM_SYSTEMS[0] ?? "");
  const [examDate, setExamDate] = useState("");
  const [target, setTarget] = useState("");
  const [weakSkills, setWeakSkills] = useState<string[]>([]);
  const [dailyMinutes, setDailyMinutes] = useState(15);
  const [questionTypes, setQuestionTypes] = useState<string[]>([]);
  const [explanationLang, setExplanationLang] = useState<"en" | "zh" | "mixed">("mixed");
  const [levelChoice, setLevelChoice] = useState<"test" | number>("test");
  const [error, setError] = useState("");

  const toggle = (list: string[], setList: (v: string[]) => void, id: string) => {
    setList(list.includes(id) ? list.filter((x) => x !== id) : [...list, id]);
  };

  const next = () => {
    if (step === 0 && !nickname.trim()) {
      setError("先俾個暱稱我哋，排行榜會用呢個名。");
      return;
    }
    setError("");
    if (step < 3) {
      setStep(step + 1);
      return;
    }
    onComplete({
      nickname: nickname.trim(),
      grade,
      examSystem,
      examDate: examDate || null,
      target: target.trim(),
      level: levelChoice === "test" ? 2 : levelChoice,
      dailyMinutes,
      explanationLang,
      weakSkills,
      questionTypes,
      wantsPlacement: levelChoice === "test",
    });
  };

  return (
    <div className="mx-auto w-full max-w-2xl px-4 pb-10 pt-6">
      <div className="flex items-center gap-2" aria-label={`第 ${step + 1} 步，共 4 步`}>
        {[0, 1, 2, 3].map((i) => (
          <div
            key={i}
            className={`h-2.5 flex-1 rounded-full ${i <= step ? "bg-[var(--mint)]" : "bg-[var(--surface-alt)]"}`}
          />
        ))}
      </div>

      {step === 0 && (
        <section className="pop-in mt-6">
          <div className="flex items-center gap-4">
            <Mascot outfit="" size={76} />
            <h1 className="font-round text-3xl font-black leading-tight">
              搭車 15 分鐘，
              <br />
              英文升級時間
            </h1>
          </div>
          <p className="mt-2 font-bold text-[var(--dim)]">答幾條問題，砌你嘅每日路線。</p>
          <label className="mt-6 block text-sm font-bold" htmlFor="nickname">
            暱稱（排行榜顯示）
          </label>
          <input
            id="nickname"
            className="mt-1.5 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 text-lg font-semibold outline-none focus:border-[var(--accent)]"
            placeholder="例如：Mei-ling"
            value={nickname}
            {...FIELDS.saveProfile.nickname}
            onChange={(e) => setNickname(e.target.value)}
          />
          <p className="mt-5 text-sm font-bold">你讀邊班？</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {GRADES.map((g) => (
              <button
                key={g}
                type="button"
                aria-pressed={grade === g}
                className={`pick px-4 py-2.5 font-bold ${grade === g ? "pick-selected" : ""}`}
                onClick={() => setGrade(g)}
              >
                {g}
              </button>
            ))}
          </div>
          <p className="mt-5 text-sm font-bold">你準備緊邊個考試？</p>
          <div className="mt-2 flex flex-wrap gap-2">
            {EXAM_SYSTEMS.map((s) => (
              <button
                key={s}
                type="button"
                aria-pressed={examSystem === s}
                className={`pick px-4 py-2.5 font-bold ${examSystem === s ? "pick-selected" : ""}`}
                onClick={() => setExamSystem(s)}
              >
                {s}
              </button>
            ))}
          </div>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            <div>
              <label className="block text-sm font-bold" htmlFor="exam-date">
                考試日期（可選）
              </label>
              <input
                id="exam-date"
                type="date"
                className="mt-1.5 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 outline-none focus:border-[var(--accent)]"
                value={examDate}
                onChange={(e) => setExamDate(e.target.value)}
              />
            </div>
            <div>
              <label className="block text-sm font-bold" htmlFor="target">
                目標（可選）
              </label>
              <input
                id="target"
                className="mt-1.5 w-full rounded-2xl border-2 border-[var(--border)] bg-[var(--surface)] px-4 py-3 outline-none focus:border-[var(--accent)]"
                placeholder="例如：英文拎 Level 5"
                value={target}
                {...FIELDS.saveProfile.target}
                onChange={(e) => setTarget(e.target.value)}
              />
            </div>
          </div>
        </section>
      )}

      {step === 1 && (
        <section className="pop-in mt-6">
          <h1 className="font-round text-2xl font-black">邊啲部分最想加強？</h1>
          <p className="mt-1 font-bold text-[var(--dim)]">可以揀多個。</p>
          <div className="mt-4 grid grid-cols-2 gap-2.5">
            {SKILL_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={weakSkills.includes(id)}
                className={`pick flex items-center gap-3 px-4 py-3.5 text-left font-bold ${weakSkills.includes(id) ? "pick-selected" : ""}`}
                onClick={() => toggle(weakSkills, setWeakSkills, id)}
              >
                <SkillBadge skill={id} size={38} />
                <span>
                  {SKILL_ZH[id]}
                  <span
                    className="block text-xs font-semibold capitalize"
                    style={{ color: SKILL_COLOR[id] ?? "var(--dim)" }}
                  >
                    {id}
                  </span>
                </span>
              </button>
            ))}
          </div>
          <h2 className="mt-7 text-lg font-black">每日搭車大約有幾耐？</h2>
          <div className="mt-3 flex gap-2">
            {[10, 15, 20, 30].map((m) => (
              <button
                key={m}
                type="button"
                aria-pressed={dailyMinutes === m}
                className={`pick flex-1 px-3 py-3.5 font-black ${dailyMinutes === m ? "pick-selected" : ""}`}
                onClick={() => setDailyMinutes(m)}
              >
                {m} 分鐘
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 2 && (
        <section className="pop-in mt-6">
          <h1 className="font-round text-2xl font-black">鍾意邊種題型？</h1>
          <p className="mt-1 font-bold text-[var(--dim)]">唔揀都得。</p>
          <div className="mt-4 flex flex-wrap gap-2">
            {QTYPE_IDS.map((id) => (
              <button
                key={id}
                type="button"
                aria-pressed={questionTypes.includes(id)}
                className={`pick px-4 py-2.5 font-bold ${questionTypes.includes(id) ? "pick-selected" : ""}`}
                onClick={() => toggle(questionTypes, setQuestionTypes, id)}
              >
                {QTYPE_ZH[id]}
              </button>
            ))}
          </div>
          <h2 className="mt-7 text-lg font-black">答案解釋用邊種語言？</h2>
          <div className="mt-3 grid gap-2.5">
            {(
              [
                ["mixed", "中英混合", "中文解釋加英文重點，最易明"],
                ["zh", "中文解釋", "全中文講解英文題目"],
                ["en", "全英文", "用英文解釋，順便練閱讀"],
              ] as const
            ).map(([id, label, desc]) => (
              <button
                key={id}
                type="button"
                aria-pressed={explanationLang === id}
                className={`pick px-4 py-3.5 text-left ${explanationLang === id ? "pick-selected" : ""}`}
                onClick={() => setExplanationLang(id)}
              >
                <span className="font-bold">{label}</span>
                <span className="block text-sm text-[var(--dim)]">{desc}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      {step === 3 && (
        <section className="pop-in mt-6">
          <h1 className="font-round text-2xl font-black">最後，定你嘅起步程度</h1>
          <p className="mt-1 font-bold text-[var(--dim)]">之後隨時改得。</p>
          <div className="mt-4 grid gap-2.5">
            <button
              type="button"
              aria-pressed={levelChoice === "test"}
              className={`pick flex items-center gap-3 px-4 py-4 text-left ${levelChoice === "test" ? "pick-selected" : ""}`}
              onClick={() => setLevelChoice("test")}
            >
              <Gauge className="shrink-0 text-[var(--accent)]" size={26} />
              <span>
                <span className="font-black">做 5 分鐘程度測試（推薦）</span>
                <span className="block text-sm text-[var(--dim)]">12 條題，系統自動幫你定程度同弱點</span>
              </span>
            </button>
            {[1, 2, 3].map((level) => (
              <button
                key={level}
                type="button"
                aria-pressed={levelChoice === level}
                className={`pick flex items-center gap-3 px-4 py-4 text-left ${levelChoice === level ? "pick-selected" : ""}`}
                onClick={() => setLevelChoice(level)}
              >
                <Sparkles className="shrink-0 text-[var(--amber)]" size={26} />
                <span>
                  <span className="font-black">
                    自己揀：{LEVEL_ZH[level]} Lv{level}
                  </span>
                  <span className="block text-sm text-[var(--dim)]">
                    {level === 1 ? "打好基礎，題目較淺" : level === 2 ? "一般中學生程度" : "挑戰 DSE 水平題目"}
                  </span>
                </span>
              </button>
            ))}
          </div>
        </section>
      )}

      {error ? (
        <p className="mt-4 font-bold text-[var(--coral)]" role="alert">
          {error}
        </p>
      ) : null}

      <div className="mt-8 flex gap-3">
        {step > 0 ? (
          <button
            type="button"
            className="chunky chunky-ghost flex items-center gap-1 px-5 py-3.5"
            onClick={() => setStep(step - 1)}
          >
            <ArrowLeft size={18} /> 上一步
          </button>
        ) : null}
        <button
          type="button"
          className="chunky flex flex-1 items-center justify-center gap-1 py-3.5 text-lg"
          disabled={saving}
          onClick={next}
        >
          {saving ? "儲存緊…" : step === 3 ? (levelChoice === "test" ? "開始程度測試" : "開始學習") : "下一步"}
          <ArrowRight size={18} />
        </button>
      </div>
    </div>
  );
}
