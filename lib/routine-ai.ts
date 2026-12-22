export const TRAINING_DAYS = [
  "MONDAY",
  "TUESDAY",
  "WEDNESDAY",
  "THURSDAY",
  "FRIDAY",
  "SATURDAY",
  "SUNDAY",
] as const;

export type TrainingDayName = (typeof TRAINING_DAYS)[number];

export type RoutineReplacement = {
  title: string;
  detail: string;
};

export type RoutineOverrides = {
  moves: Record<string, TrainingDayName>;
  replacements: Record<string, RoutineReplacement>;
  prescriptions?: Record<string, string>;
};

export type RoutineChange = {
  type: "move" | "replace";
  taskId: string;
  toDay: TrainingDayName | null;
  title: string | null;
  detail: string | null;
  reason: string;
};

export type RoutineProposal = {
  reply: string;
  changes: RoutineChange[];
};

export const EMPTY_ROUTINE_OVERRIDES: RoutineOverrides = {
  moves: {},
  replacements: {},
};
