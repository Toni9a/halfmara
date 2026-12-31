import exerciseData from "./exercise-data.json";

export type ExerciseGuide = {
  datasetId: string;
  name: string;
  equipment: string;
  target: string;
  muscles: string[];
  steps: string[];
  gifUrl: string | null;
};

export type ExerciseMetric = "kg" | "reps";

export type AdditionalExercise = {
  id: string;
  exerciseId: string;
  prescription: string;
  metric: ExerciseMetric;
};

export type AdditionalExercises = Record<string, AdditionalExercise[]>;

type ExerciseRecord = {
  id: string;
  name: string;
  equipment: string;
  target: string;
  muscles: string[];
  steps: string[];
  gifPath?: string;
};

const RAW_MEDIA_BASE =
  "https://raw.githubusercontent.com/hasaneyldrm/exercises-dataset/main/";

export const EXERCISE_LIBRARY: Record<string, ExerciseGuide> =
  Object.fromEntries(
    (exerciseData as ExerciseRecord[]).map((exercise) => [
      exercise.id,
      {
        datasetId: exercise.id,
        name: exercise.name,
        equipment: exercise.equipment,
        target: exercise.target,
        muscles: exercise.muscles,
        steps: exercise.steps,
        gifUrl: exercise.gifPath ? `${RAW_MEDIA_BASE}${exercise.gifPath}` : null,
      },
    ]),
  );

/** Ordered choices: the first exercise is the programme default. */
export const EXERCISE_OPTIONS: Record<string, string[]> = {
  "mon-push": ["0025", "0289", "0662"],
  "mon-pull": ["0327", "0861", "0990"],
  "mon-shoulders": ["0405", "2137", "0219"],
  "mon-accessory": ["0652", "0017", "0974"],
  "mon-core": ["0011", "0276", "0872"],
  "wed-goblet": ["1760", "0043", "1463"],
  "wed-rdl": ["1459", "0085", "0196"],
  "wed-split": ["0410", "0381", "0431"],
  "wed-calves": ["1373", "1379", "0409"],
  "tue-calves-bent": ["1379", "mach-calf-raise", "1373"],
  "mon-backext": ["0489", "0573"],
  "thu-backext": ["0489", "0573"],
  "thu-carry": ["2133"],
  "wed-tibs": ["0763", "1000", "1396"],
  "wed-tibraise": ["tib-raise"],
  "wed-hipraise": ["bench-hip-raise"],
  "thu-push": ["0314", "0047", "0662", "smith-incline"],
  "thu-pull": ["2330", "0652", "0017"],
  "thu-arms": ["0334", "0178", "0380"],
  "thu-core": ["0979", "0276", "0464"],
  "sun-stepups": ["0431", "0381", "0410"],
  "sun-rdl": ["1757", "1756", "2805"],
  "sun-calves": ["1373", "1379", "0409"],
  "sun-hips": ["3006", "0710", "3561"],
  "sun-balance": ["0020", "1684", "1476"],
};

export function getDefaultExerciseId(taskId: string) {
  return EXERCISE_OPTIONS[taskId]?.[0];
}

export function getSelectedExerciseId(
  taskId: string,
  selections: Record<string, string>,
) {
  const options = EXERCISE_OPTIONS[taskId];
  if (!options?.length) return undefined;
  return options.includes(selections[taskId]) ? selections[taskId] : options[0];
}

export function getSelectedExercise(
  taskId: string,
  selections: Record<string, string>,
) {
  const selectedId = getSelectedExerciseId(taskId, selections);
  return selectedId ? EXERCISE_LIBRARY[selectedId] : undefined;
}

export function getNextExerciseId(
  taskId: string,
  selections: Record<string, string>,
) {
  const options = EXERCISE_OPTIONS[taskId];
  if (!options?.length) return undefined;
  const selectedId = getSelectedExerciseId(taskId, selections);
  const currentIndex = Math.max(0, options.indexOf(selectedId ?? options[0]));
  return options[(currentIndex + 1) % options.length];
}

/** Keeps weights recorded before alternatives were added under their old key. */
export function getWeightKey(taskId: string, exerciseId: string) {
  return exerciseId === getDefaultExerciseId(taskId)
    ? taskId
    : `${taskId}:${exerciseId}`;
}

const REPS_TASK_IDS = new Set(["mon-accessory", "mon-core", "wed-hipraise"]);

export function getExerciseMetric(taskId: string): ExerciseMetric {
  return REPS_TASK_IDS.has(taskId) ? "reps" : "kg";
}

export function inferExerciseMetric(exerciseId: string): ExerciseMetric {
  const guide = EXERCISE_LIBRARY[exerciseId];
  return guide?.equipment === "body weight" || guide?.equipment === "assisted"
    ? "reps"
    : "kg";
}
