import { getTrainingWeek, groupTasks, TASK_GROUP_LABELS, type NutritionTarget, type TrainingTask } from "@/lib/training-plan";
import { getWeekKey } from "@/lib/week-key";

export type WallpaperTask = {
  id: string;
  title: string;
  detail: string;
  optional?: boolean;
  category?: TrainingTask["category"];
};

/** One Lock Screen line that stands for several checklist items. */
export type WallpaperLine = { id: string; label: string; title: string; taskIds: string[] };

export type WallpaperDay = {
  key: string;
  label: string;
  focus: string;
  tasks: WallpaperTask[];
  nutrition?: NutritionTarget;
  lines?: WallpaperLine[];
};

function toWallpaperLines(tasks: TrainingTask[]): WallpaperLine[] | undefined {
  if (!tasks.some((task) => task.group)) return undefined;
  return groupTasks(tasks).map(({ group, tasks: items }) => {
    const required = items.filter((task) => !task.optional);
    return {
      id: items[0].id,
      label: group ? TASK_GROUP_LABELS[group] : "",
      title: required.length > 2 ? `${required.length} exercises` : required.map((task) => task.title).join(" + "),
      taskIds: required.map((task) => task.id),
    };
  });
}

function toWallpaperDay(day: ReturnType<typeof getTrainingWeek>[number]): WallpaperDay {
  return {
    key: day.short.toLocaleLowerCase("en-GB"),
    label: day.day,
    focus: day.label,
    nutrition: day.nutrition,
    lines: toWallpaperLines(day.tasks),
    tasks: day.tasks.map((task) => ({
      id: task.id,
      title: task.title,
      detail: task.detail ?? "Complete today's session",
      optional: task.optional,
      category: task.category,
    })),
  };
}

export function getWallpaperWeek(date = new Date(), timeZone = "Europe/London") {
  return getTrainingWeek(getWeekKey(date, timeZone)).map(toWallpaperDay);
}

export function getWallpaperDay(date = new Date(), timeZone = "Europe/London") {
  const shortDay = new Intl.DateTimeFormat("en-GB", {
    weekday: "short",
    timeZone,
  })
    .format(date)
    .slice(0, 3)
    .toLocaleLowerCase("en-GB");

  const week = getWallpaperWeek(date, timeZone);
  return week.find((day) => day.key === shortDay) ?? week[0];
}

export function getWallpaperDayByKey(key: string | null, date = new Date()) {
  if (!key) return null;
  const normalized = key.trim().slice(0, 3).toLocaleLowerCase("en-GB");
  return getWallpaperWeek(date).find((day) => day.key === normalized) ?? null;
}
