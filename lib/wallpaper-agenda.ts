import { getTrainingWeek, type NutritionTarget, type TrainingTask } from "@/lib/training-plan";
import { getWeekKey } from "@/lib/week-key";

export type WallpaperTask = {
  id: string;
  title: string;
  detail: string;
  optional?: boolean;
  category?: TrainingTask["category"];
};

export type WallpaperDay = {
  key: string;
  label: string;
  focus: string;
  tasks: WallpaperTask[];
  nutrition?: NutritionTarget;
};

function toWallpaperDay(day: ReturnType<typeof getTrainingWeek>[number]): WallpaperDay {
  return {
    key: day.short.toLocaleLowerCase("en-GB"),
    label: day.day,
    focus: day.label,
    nutrition: day.nutrition,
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
