import { generateText, Output } from "ai";
import { NextResponse } from "next/server";
import { z } from "zod";
import { getCurrentUser } from "@/lib/auth";
import { TRAINING_DAYS } from "@/lib/routine-ai";

export const runtime = "nodejs";
export const maxDuration = 60;

const requestSchema = z.object({
  message: z.string().trim().min(2).max(1_000),
  routine: z.array(z.object({
    day: z.enum(TRAINING_DAYS),
    focus: z.string().max(100),
    note: z.string().max(500),
    tasks: z.array(z.object({
      id: z.string().max(80),
      title: z.string().max(160),
      detail: z.string().max(200),
      completed: z.boolean(),
    })).max(30),
  })).length(7),
  recentLogs: z.record(z.string(), z.string().max(16)),
});

const proposalSchema = z.object({
  reply: z.string().max(1_500),
  changes: z.array(z.object({
    type: z.enum(["move", "replace"]),
    taskId: z.string().max(80),
    toDay: z.enum(TRAINING_DAYS).nullable(),
    title: z.string().max(160).nullable(),
    detail: z.string().max(200).nullable(),
    reason: z.string().max(300),
  })).max(10),
});

export async function POST(request: Request) {
  const user = await getCurrentUser();
  if (!user) return NextResponse.json({ error: "Unauthorized" }, { status: 401 });

  const parsed = requestSchema.safeParse(await request.json().catch(() => null));
  if (!parsed.success) {
    return NextResponse.json({ error: "Invalid request" }, { status: 400 });
  }

  const validTaskIds = new Set(
    parsed.data.routine.flatMap((day) => day.tasks.map((task) => task.id)),
  );

  try {
    const { output } = await generateText({
      model: "openai/gpt-5.4-mini",
      output: Output.object({ schema: proposalSchema }),
      system: `You are a cautious hybrid-training planner. You receive the user's complete current week and completion state. Answer their scheduling question directly and briefly. Protect recovery: avoid stacking hard running with heavy lower-body work when a sensible alternative exists, preserve at least one easier day around the long run, and point out tradeoffs. Never invent medical certainty. Return changes only when the user is clearly asking to alter the plan. Use move to move an existing task to another day. Use replace to substitute a task's title/detail, such as changing intervals to a speed session. Every change must reference an existing task ID. Tasks whose IDs begin with "extra-" are useful context but must never be included in changes. Do not mark tasks complete or alter weights.`,
      prompt: JSON.stringify(parsed.data),
    });

    const changes = output.changes.filter(
      (change) => validTaskIds.has(change.taskId) && !change.taskId.startsWith("extra-"),
    );
    return NextResponse.json({ ...output, changes });
  } catch (error) {
    console.error("Routine assistant failed", error);
    return NextResponse.json(
      { error: "The routine assistant is temporarily unavailable." },
      { status: 503 },
    );
  }
}
