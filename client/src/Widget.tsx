// Quizlingo widget: today's commute goal progress, streak and due reviews
// at a glance. Tapping opens the space to start practising.

import { useQuery } from "@tanstack/react-query";
import { api } from "./api";
import { localToday } from "./lib";
import { widgetId } from "./spaceTarget";
import { Glance, Progress, WidgetFrame } from "./widget-kit";

export function Widget() {
  const today = localToday();
  const state = useQuery({
    queryKey: ["state", today],
    queryFn: () => api.getState({ localDate: today }),
  });

  if (state.isPending) {
    return (
      <WidgetFrame>
        <Glance label="Quizlingo" value="–" caption="載入緊今日路線…" />
      </WidgetFrame>
    );
  }
  if (state.isError || !state.data) {
    return (
      <WidgetFrame>
        <Glance label="Quizlingo" value="!" caption="撳入嚟重新載入" />
      </WidgetFrame>
    );
  }

  const { profile, stats } = state.data;
  if (!profile.onboarded) {
    return (
      <WidgetFrame>
        <div data-widget={widgetId ?? "default"} style={{ display: "contents" }}>
          <Glance label="Quizlingo" value="開始" caption="開始每日英文練習" />
        </div>
      </WidgetFrame>
    );
  }

  const missionsDone = state.data.game.missions.filter((m) => m.done).length;
  const caption = state.data.game.chest.dailyAvailable
    ? "每日寶箱可以開啦！"
    : stats.todayMinutes >= profile.dailyMinutes
      ? `今日目標達成！任務 ${missionsDone}/3`
      : stats.dueCount > 0
        ? `${stats.dueCount} 條錯題待重溫 · 任務 ${missionsDone}/3`
        : `Lv${state.data.game.account.level} ${state.data.game.account.rank} · 連續 ${profile.streakDays} 日`;

  return (
    <WidgetFrame>
      <div data-widget={widgetId ?? "default"} style={{ display: "contents" }}>
        <Progress
          label="今日英文練習"
          value={stats.todayMinutes}
          goal={profile.dailyMinutes}
          unit="分鐘"
          caption={caption}
          bars={stats.week.map((day) => ({
            label: day.date.slice(8),
            value: day.minutes,
          }))}
        />
      </div>
    </WidgetFrame>
  );
}
