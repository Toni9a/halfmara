import { ImageResponse } from "next/og";
import type { WallpaperDay, WallpaperTask } from "@/lib/wallpaper-agenda";

export const wallpaperOverlaySize = {
  width: 1179,
  height: 2556,
};

type WallpaperOverlayOptions = {
  day: WallpaperDay;
  completed: Record<string, boolean>;
  date: Date;
  assetBaseUrl: string;
  ownerName?: string;
  backgroundUrl?: string;
};

function isCardioTask(task: WallpaperTask) {
  if (task.category) return task.category === "run";
  return /run|interval|football|zone 2|marathon/i.test(task.title);
}

function isStrengthTask(task: WallpaperTask) {
  return task.category ? task.category === "strength" : !isCardioTask(task);
}

function CompletionSparkle() {
  return (
    <div
      style={{
        width: 62,
        height: 62,
        position: "relative",
        display: "flex",
      }}
    >
      <div style={{ position: "absolute", left: 25, top: 0, width: 12, height: 62, borderRadius: 8, backgroundColor: "#9eeeff" }} />
      <div style={{ position: "absolute", left: 0, top: 25, width: 62, height: 12, borderRadius: 8, backgroundColor: "#9eeeff" }} />
      <div style={{ position: "absolute", right: 0, top: 2, width: 11, height: 11, borderRadius: 6, backgroundColor: "white" }} />
      <div style={{ position: "absolute", left: 3, bottom: 3, width: 8, height: 8, borderRadius: 4, backgroundColor: "white" }} />
    </div>
  );
}

export function createWallpaperOverlayImage({
  day,
  completed,
  date,
  assetBaseUrl,
  ownerName,
  backgroundUrl,
}: WallpaperOverlayOptions) {
  const completedCount = day.tasks.filter((task) => completed[task.id]).length;
  const completion = day.tasks.length
    ? Math.round((completedCount / day.tasks.length) * 100)
    : 0;
  const cardioTasks = day.tasks.filter(isCardioTask);
  const strengthTasks = day.tasks.filter(isStrengthTask);
  const cardioDone = cardioTasks.filter((task) => completed[task.id]).length;
  const strengthDone = strengthTasks.filter((task) => completed[task.id]).length;
  const cardioCompletion = cardioTasks.length
    ? Math.round((cardioDone / cardioTasks.length) * 100)
    : 0;
  const strengthCompletion = strengthTasks.length
    ? Math.round((strengthDone / strengthTasks.length) * 100)
    : 0;
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    weekday: "long",
    day: "numeric",
    month: "long",
    timeZone: "Europe/London",
  }).format(date);
  const fuelLabel = day.nutrition
    ? `${day.nutrition.calories.min}–${day.nutrition.calories.max} KCAL · ${day.nutrition.carbohydrates.min}–${day.nutrition.carbohydrates.max}G CARBS · P ${day.nutrition.protein} · F ${day.nutrition.fat}`
    : null;
  const shoeUrl = `${assetBaseUrl}/training-shoe.png`;
  const plateUrl = `${assetBaseUrl}/weight-plate.png`;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          position: "relative",
          backgroundColor: backgroundUrl ? "#0874ad" : "rgba(0,0,0,0)",
          color: "white",
          fontFamily: "Arial",
        }}
      >
        {backgroundUrl ? (
          // eslint-disable-next-line @next/next/no-img-element
          <img
            src={backgroundUrl}
            alt=""
            width={wallpaperOverlaySize.width}
            height={wallpaperOverlaySize.height}
            style={{
              position: "absolute",
              inset: 0,
              width: "100%",
              height: "100%",
              objectFit: "cover",
            }}
          />
        ) : null}

        <div
          style={{
            position: "absolute",
            left: 120,
            right: 120,
            top: 1390,
            minHeight: 850,
            padding: "32px 24px 24px",
            display: "flex",
            flexDirection: "column",
          }}
        >
          <div
            style={{
              display: "flex",
              alignItems: "flex-end",
              justifyContent: "space-between",
              borderBottom: "2px solid rgba(255,255,255,0.22)",
              paddingBottom: 20,
            }}
          >
            <div style={{ display: "flex", flexDirection: "column" }}>
              <div
                style={{
                  display: "flex",
                  color: "#9eeeff",
                  fontSize: 20,
                  fontWeight: 700,
                  letterSpacing: "0.15em",
                  textTransform: "uppercase",
                }}
              >
                {dateLabel} · The Full Week
              </div>
              <div
                style={{
                  display: "flex",
                  marginTop: 9,
                  fontSize: 40,
                  fontWeight: 800,
                  letterSpacing: "-0.035em",
                }}
              >
                {day.focus}
              </div>
              {fuelLabel ? (
                <div
                  style={{
                    display: "flex",
                    marginTop: 8,
                    color: "#9eeeff",
                    fontSize: 17,
                    fontWeight: 700,
                    letterSpacing: "0.025em",
                  }}
                >
                  {fuelLabel}
                </div>
              ) : null}
            </div>
            <div
              style={{
                display: "flex",
                width: 88,
                height: 88,
                borderRadius: 44,
                alignItems: "center",
                justifyContent: "center",
                backgroundColor: completion === 100 ? "#9eeeff" : "rgba(255,255,255,0.12)",
                color: completion === 100 ? "#031225" : "white",
                border: "3px solid rgba(255,255,255,0.72)",
                fontSize: 26,
                fontWeight: 800,
              }}
            >
              {completion}%
            </div>
          </div>

          <div
            style={{
              display: "flex",
              alignItems: "center",
              justifyContent: "space-between",
              height: 420,
              marginTop: 14,
            }}
          >
            <div
              style={{
                width: 490,
                height: 336,
                position: "relative",
                display: "flex",
                alignItems: "center",
                transform: cardioCompletion === 100 ? "rotate(12deg)" : "rotate(0deg)",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={shoeUrl}
                alt="Trainer"
                width="490"
                height="276"
                style={{ width: 490, height: 276, objectFit: "contain", opacity: 0.24 }}
              />
              <div
                style={{
                  display: "flex",
                  position: "absolute",
                  left: 0,
                  top: 30,
                  width: `${cardioCompletion}%`,
                  height: 276,
                  overflow: "hidden",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={shoeUrl}
                  alt=""
                  width="490"
                  height="276"
                  style={{ width: 490, height: 276, maxWidth: 490, objectFit: "contain" }}
                />
              </div>
              <div
                style={{
                  position: "absolute",
                  left: 14,
                  bottom: 0,
                  display: "flex",
                  fontSize: 20,
                  fontWeight: 800,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                }}
              >
                Cardio · {cardioTasks.length ? `${cardioDone}/${cardioTasks.length}` : "not scheduled"}
              </div>
              {cardioCompletion === 100 ? (
                <div style={{ position: "absolute", right: 14, top: 2, display: "flex", fontSize: 50 }}>
                  <CompletionSparkle />
                </div>
              ) : null}
            </div>

            <div
              style={{
                width: 350,
                height: 390,
                position: "relative",
                display: "flex",
                alignItems: "center",
                justifyContent: "center",
              }}
            >
              {/* eslint-disable-next-line @next/next/no-img-element */}
              <img
                src={plateUrl}
                alt="Weight plate"
                width="350"
                height="350"
                style={{ position: "absolute", top: 0, width: 350, height: 350, opacity: 0.24 }}
              />
              <div
                style={{
                  display: "flex",
                  position: "absolute",
                  left: 0,
                  top: 0,
                  width: `${strengthCompletion}%`,
                  height: 350,
                  overflow: "hidden",
                }}
              >
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={plateUrl}
                  alt=""
                  width="350"
                  height="350"
                  style={{ width: 350, height: 350, maxWidth: 350 }}
                />
              </div>
              <div
                style={{
                  position: "absolute",
                  top: 91,
                  left: 67,
                  width: 216,
                  minHeight: 164,
                  borderRadius: 108,
                  backgroundColor: "rgba(2,13,30,0.72)",
                  display: "flex",
                  flexDirection: "column",
                  alignItems: "center",
                  justifyContent: "center",
                  padding: "18px 20px",
                  textAlign: "center",
                }}
              >
                <div style={{ display: "flex", fontSize: 17, fontWeight: 800, letterSpacing: "0.1em" }}>
                  TODAY&apos;S SET
                </div>
                {strengthTasks.slice(0, 4).map((task) => (
                  <div
                    key={task.id}
                    style={{
                      display: "flex",
                      marginTop: 6,
                      fontSize: 14,
                      color: completed[task.id] ? "#9eeeff" : "white",
                      textDecoration: completed[task.id] ? "line-through" : "none",
                    }}
                  >
                    {task.title}
                  </div>
                ))}
                {!strengthTasks.length ? (
                  <div style={{ display: "flex", marginTop: 10, fontSize: 16 }}>Recovery / cardio</div>
                ) : null}
              </div>
              <div
                style={{
                  position: "absolute",
                  bottom: 0,
                  display: "flex",
                  fontSize: 20,
                  fontWeight: 800,
                  letterSpacing: "0.12em",
                  textTransform: "uppercase",
                }}
              >
                Strength · {strengthTasks.length ? `${strengthDone}/${strengthTasks.length}` : "not scheduled"}
              </div>
              {strengthCompletion === 100 && strengthTasks.length ? (
                <div style={{ position: "absolute", right: 6, top: 4, display: "flex", fontSize: 48 }}>
                  <CompletionSparkle />
                </div>
              ) : null}
            </div>
          </div>

          <div
            style={{
              display: "flex",
              flexDirection: "column",
              borderTop: "2px solid rgba(255,255,255,0.22)",
              paddingTop: 18,
              gap: 9,
            }}
          >
            {day.lines?.map((line) => {
              const lineDone = line.taskIds.filter((id) => completed[id]).length;
              const isDone = lineDone === line.taskIds.length;
              return (
                <div key={line.id} style={{ display: "flex", alignItems: "center", fontSize: 27, minHeight: 44 }}>
                  <div style={{ display: "flex", width: 24, height: 24, borderRadius: 12, marginRight: 15, border: "2px solid rgba(255,255,255,0.8)", backgroundColor: isDone ? "#9eeeff" : "transparent" }} />
                  <div style={{ display: "flex", width: 290, fontSize: 20, fontWeight: 700, color: "#9eeeff" }}>{line.label}</div>
                  <div style={{ display: "flex", flex: 1, fontWeight: 700, textDecoration: isDone ? "line-through" : "none" }}>{line.title}</div>
                  <div style={{ display: "flex", color: "rgba(255,255,255,0.8)", fontSize: 21 }}>{lineDone}/{line.taskIds.length}</div>
                </div>
              );
            })}
            {(day.lines ? [] : day.tasks.slice(0, 6)).map((task) => (
              <div key={task.id} style={{ display: "flex", alignItems: "center", fontSize: 20 }}>
                <div
                  style={{
                    display: "flex",
                    width: 21,
                    height: 21,
                    borderRadius: 11,
                    marginRight: 13,
                    border: "2px solid rgba(255,255,255,0.8)",
                    backgroundColor: completed[task.id] ? "#9eeeff" : "transparent",
                  }}
                />
                <div
                  style={{
                    display: "flex",
                    flex: 1,
                    color: completed[task.id] ? "#9eeeff" : "white",
                    textDecoration: completed[task.id] ? "line-through" : "none",
                  }}
                >
                  {task.title}
                </div>
                <div style={{ display: "flex", color: "rgba(255,255,255,0.7)", fontSize: 17 }}>
                  {completed[task.id] ? "DONE" : "TO DO"}
                </div>
              </div>
            ))}
          </div>

          <div
            style={{
              display: "flex",
              marginTop: "auto",
              justifyContent: "space-between",
              color: "rgba(255,255,255,0.58)",
              fontSize: 15,
              letterSpacing: "0.09em",
              textTransform: "uppercase",
            }}
          >
            <div style={{ display: "flex" }}>{ownerName ? `${ownerName} · ` : ""}{completedCount}/{day.tasks.length} complete</div>
            <div style={{ display: "flex" }}>Updated from The Full Week</div>
          </div>
        </div>
      </div>
    ),
    {
      ...wallpaperOverlaySize,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
      },
    },
  );
}
