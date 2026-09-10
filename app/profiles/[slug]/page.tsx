import Image from "next/image";
import Link from "next/link";
import { notFound } from "next/navigation";
import type { Metadata } from "next";
import { getPublicProfile } from "@/lib/public-profile-data";
import styles from "../public-profile.module.css";

export const dynamic = "force-dynamic";

type Props = { params: Promise<{ slug: string }> };

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { slug } = await params;
  const profile = await getPublicProfile(slug);
  if (!profile) return { title: "Profile unavailable | The Full Week" };
  const title = `${profile.name}'s training | The Full Week`;
  const description = `View ${profile.name}'s weekly running and strength progression.`;
  return { title, description, openGraph: { title, description }, twitter: { title, description } };
}

export default async function PublicProfilePage({ params }: Props) {
  const { slug } = await params;
  const profile = await getPublicProfile(slug);
  if (!profile) notFound();

  const recentWeeks = [...profile.weeks].reverse();
  const chartRuns = profile.runs
    .filter((run) => run.distanceKm !== null)
    .slice(0, 12)
    .reverse();
  const longestChartRun = Math.max(...chartRuns.map((run) => run.distanceKm ?? 0), 1);

  return (
    <main className={styles.publicShell}>
      <header className={styles.publicNav}>
        <Link href="/profiles">← ALL PROFILES</Link>
        <span>VIEW ONLY</span>
      </header>

      <section className={styles.profileHero}>
        <div>
          <p>PUBLIC TRAINING PROFILE</p>
          <h1>{profile.name}</h1>
          <span>HYBRID RUNNING + STRENGTH</span>
        </div>
        <div className={styles.heroStats}>
          <Metric value={profile.totals.weeksLogged} label="WEEKS" />
          <Metric value={profile.totals.completedSessions} label="TASKS" />
          <Metric value={profile.plan.runs.filter((run) => run.completed).length} label="RUNS DONE" />
          <Metric value={profile.totals.distanceKm.toFixed(1)} label="RECENT KM" />
        </div>
      </section>

      <section className={styles.progressSection}>
        <div className={styles.sectionHeading}>
          <h2>WEEKLY CONSISTENCY</h2>
          <span>LAST {recentWeeks.length} WEEKS</span>
        </div>
        {recentWeeks.length > 0 ? (
          <div className={styles.weekChart}>
            {recentWeeks.map((week) => (
              <div className={styles.weekBar} key={week.weekStart}>
                <strong>{week.percent}%</strong>
                <div><i style={{ height: `${Math.max(3, week.percent)}%` }} /></div>
                <span>{formatShortDate(week.weekStart)}</span>
                <small>{week.completed}/{week.total} · {week.runsCompleted}/{week.runsTotal} RUNS</small>
              </div>
            ))}
          </div>
        ) : <EmptyData label="No weekly progress has been shared yet." />}
      </section>

      <section className={styles.splitSection}>
        <div className={styles.sectionHeading}>
          <h2>TRAINING SPLIT</h2>
          <span>{profile.plan.weekStart ? `WEEK OF ${formatLongDate(profile.plan.weekStart)}` : "CURRENT PROGRAMME"}</span>
        </div>
        <div className={styles.splitGrid}>
          {profile.plan.days.map((day) => (
            <article className={styles.splitDay} key={day.day}>
              <div className={styles.splitDayHeading}>
                <span>{day.short}</span>
                <small>{day.focus}</small>
              </div>
              <h3>{day.label}</h3>
              <div className={styles.splitTasks}>
                {day.tasks.map((task) => (
                  <div data-kind={task.kind} key={task.id}>
                    <span aria-label={task.completed ? "Completed" : "Not completed"}>{task.completed ? "✓" : "—"}</span>
                    <p><strong>{task.title}</strong><small>{task.detail}{task.optional ? " · OPTIONAL" : ""}</small></p>
                  </div>
                ))}
              </div>
            </article>
          ))}
        </div>
      </section>

      <section className={styles.exerciseSection}>
        <div className={styles.sectionHeading}>
          <h2>EXERCISE PROGRESSION</h2>
          <span>WEIGHT + REPS</span>
        </div>
        {profile.exercises.length > 0 ? (
          <div className={styles.exerciseGrid}>
            {profile.exercises.map((exercise) => {
              const maximum = Math.max(...exercise.points.map((point) => point.value), 1);
              const latest = exercise.points.at(-1);
              return (
                <article className={styles.exerciseCard} key={exercise.key}>
                  {exercise.gifUrl ? (
                    <div className={styles.exerciseMedia}>
                      <Image unoptimized src={exercise.gifUrl} alt={`${exercise.label} exercise demonstration`} fill sizes="(max-width: 720px) 92vw, 31vw" />
                      <span>GYM VISUAL</span>
                    </div>
                  ) : null}
                  <div className={styles.exerciseCopy}>
                    <p>{exercise.target ?? "TRAINING LOG"}</p>
                    <h3>{exercise.label}</h3>
                    <div className={styles.exerciseLatest}>
                      <strong>{latest?.value ?? "—"}</strong><span>{exercise.metric.toUpperCase()}</span>
                    </div>
                    <div className={styles.miniChart} aria-label={`${exercise.label} progression`}>
                      {exercise.points.map((point) => (
                        <div key={point.weekStart} title={`${point.weekStart}: ${point.value} ${exercise.metric}`}>
                          <i style={{ height: `${Math.max(8, (point.value / maximum) * 100)}%` }} />
                          <span>{formatShortDate(point.weekStart)}</span>
                        </div>
                      ))}
                    </div>
                  </div>
                </article>
              );
            })}
          </div>
        ) : <EmptyData label="No exercise weights or reps have been logged yet." />}
      </section>

      <section className={styles.runsSection}>
        <div className={styles.sectionHeading}>
          <h2>RUNS + CARDIO</h2>
          <span>PLANNED + COMPLETED</span>
        </div>
        <div className={styles.runSchedule}>
          {profile.plan.runs.map((run) => (
            <article className={run.completed ? styles.runComplete : ""} key={`${run.day}-${run.title}`}>
              <span>{run.day}</span>
              <div><strong>{run.title}</strong><small>{run.detail}</small></div>
              <b>{run.completed ? "COMPLETED ✓" : "NOT YET"}</b>
            </article>
          ))}
        </div>
        <div className={styles.activityHeading}>
          <strong>DETAILED RUN ACTIVITY</strong>
          <span>{profile.runs.length} IMPORTED</span>
        </div>
        {profile.runs.length > 0 ? (
          <>
            {chartRuns.length > 0 ? (
              <div className={styles.runChart} aria-label="Recent running distance progression">
                {chartRuns.map((run) => (
                  <div key={run.id} title={`${formatLongDate(run.date)}: ${run.distanceKm?.toFixed(1)} km`}>
                    <strong>{run.distanceKm?.toFixed(1)}</strong>
                    <span><i style={{ height: `${Math.max(6, ((run.distanceKm ?? 0) / longestChartRun) * 100)}%` }} /></span>
                    <small>{formatShortDate(run.date)}</small>
                  </div>
                ))}
              </div>
            ) : null}
            <div className={styles.runList}>
              {profile.runs.map((run, index) => (
                <article key={run.id}>
                  <span>{String(index + 1).padStart(2, "0")}</span>
                  <div><strong>{run.type}</strong><small>{formatLongDate(run.date)}</small></div>
                  <b>{run.distanceKm === null ? "—" : `${run.distanceKm.toFixed(1)} KM`}</b>
                  <b>{run.durationMinutes} MIN</b>
                </article>
              ))}
            </div>
          </>
        ) : <EmptyData label="No detailed run imports yet. Planned run completion is shown above." />}
      </section>

      <footer className={styles.publicFooter}>
        <strong>THE FULL WEEK</strong>
        <span>READ-ONLY TRAINING PROFILE · PRIVATE DETAILS EXCLUDED</span>
      </footer>
    </main>
  );
}

function Metric({ value, label }: { value: string | number; label: string }) {
  return <div><strong>{value}</strong><span>{label}</span></div>;
}

function EmptyData({ label }: { label: string }) {
  return <div className={styles.emptyProfiles}><strong>NOTHING LOGGED YET.</strong><span>{label}</span></div>;
}

function formatShortDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "2-digit", month: "short", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00Z`)).toUpperCase();
}

function formatLongDate(value: string) {
  return new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
    .format(new Date(`${value}T00:00:00Z`));
}
