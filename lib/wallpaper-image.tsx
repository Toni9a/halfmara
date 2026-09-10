import { ImageResponse } from "next/og";
import type { WallpaperDay } from "@/lib/wallpaper-agenda";

const wallpaperSize = {
  width: 1179,
  height: 2556,
};

type WallpaperImageOptions = {
  day: WallpaperDay;
  completed: Record<string, boolean>;
  date: Date;
  ownerName?: string;
  preview?: boolean;
};

export function createWallpaperImage({
  day,
  completed,
  date,
  ownerName,
  preview = false,
}: WallpaperImageOptions) {
  const finishedCount = day.tasks.filter((task) => completed[task.id]).length;
  const completion = day.tasks.length
    ? Math.round((finishedCount / day.tasks.length) * 100)
    : 0;
  const dateLabel = new Intl.DateTimeFormat("en-GB", {
    day: "numeric",
    month: "long",
    timeZone: "Europe/London",
  }).format(date);
  const fuelLabel = day.nutrition
    ? `${day.nutrition.calories.min}–${day.nutrition.calories.max} KCAL · ${day.nutrition.carbohydrates.min}–${day.nutrition.carbohydrates.max}G CARBS · P ${day.nutrition.protein}`
    : null;

  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          background:
            "linear-gradient(160deg, #fbfaf6 0%, #f4f1e9 58%, #e9e4d9 100%)",
          color: "#171717",
          padding: "320px 92px 110px",
          position: "relative",
        }}
      >
        <div
          style={{
            display: "flex",
            position: "absolute",
            top: 110,
            left: 0,
            right: 0,
            justifyContent: "center",
            color: "#8b877e",
            fontSize: 25,
            letterSpacing: "0.25em",
            textTransform: "uppercase",
          }}
        >
          The Full Week
        </div>

        <div
          style={{
            display: "flex",
            alignItems: "flex-end",
            justifyContent: "space-between",
            borderBottom: "2px solid #d7d2c8",
            paddingBottom: 38,
          }}
        >
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div
              style={{
                display: "flex",
                color: "#8b877e",
                fontSize: 29,
                letterSpacing: "0.18em",
              }}
            >
              {day.label} · {dateLabel.toLocaleUpperCase("en-GB")}
            </div>
            <div
              style={{
                display: "flex",
                fontSize: 58,
                fontWeight: 700,
                letterSpacing: "-0.035em",
                marginTop: 16,
              }}
            >
              {day.focus}
            </div>
            {fuelLabel ? (
              <div
                style={{
                  display: "flex",
                  marginTop: 15,
                  color: "#ef4735",
                  fontSize: 23,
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
              width: 126,
              height: 126,
              borderRadius: 63,
              border: "5px solid #171717",
              alignItems: "center",
              justifyContent: "center",
              fontSize: 35,
              fontWeight: 700,
            }}
          >
            {completion}%
          </div>
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            gap: 19,
            marginTop: 52,
          }}
        >
          {day.tasks.map((task, index) => {
            const isDone = Boolean(completed[task.id]);
            return (
              <div
                key={task.id}
                style={{
                  display: "flex",
                  alignItems: "center",
                  minHeight: 154,
                  borderRadius: 32,
                  border: `2px solid ${isDone ? "#171717" : "#d7d2c8"}`,
                  backgroundColor: isDone ? "#171717" : "rgba(255,255,255,0.58)",
                  color: isDone ? "#fffdf8" : "#171717",
                  padding: "28px 34px",
                }}
              >
                <div
                  style={{
                    display: "flex",
                    width: 60,
                    fontSize: 25,
                    color: isDone ? "#aaa69d" : "#98938a",
                  }}
                >
                  {String(index + 1).padStart(2, "0")}
                </div>
                <div
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      fontSize: 38,
                      fontWeight: 700,
                      letterSpacing: "-0.02em",
                      textDecoration: isDone ? "line-through" : "none",
                    }}
                  >
                    {task.title}
                    {task.optional ? " · optional" : ""}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      fontSize: 25,
                      color: isDone ? "#aaa69d" : "#777269",
                      marginTop: 8,
                    }}
                  >
                    {isDone ? "Completed" : task.detail}
                  </div>
                </div>
                <div
                  style={{
                    display: "flex",
                    width: 54,
                    height: 54,
                    borderRadius: 27,
                    border: `3px solid ${isDone ? "#fffdf8" : "#b6b0a5"}`,
                    alignItems: "center",
                    justifyContent: "center",
                    fontSize: 30,
                  }}
                >
                  {isDone ? (
                    <div
                      style={{
                        display: "flex",
                        width: 22,
                        height: 22,
                        borderRadius: 11,
                        backgroundColor: "#fffdf8",
                      }}
                    />
                  ) : null}
                </div>
              </div>
            );
          })}
        </div>

        <div
          style={{
            display: "flex",
            position: "absolute",
            left: 92,
            right: 92,
            bottom: 96,
            justifyContent: "space-between",
            color: "#8b877e",
            fontSize: 24,
            letterSpacing: "0.08em",
          }}
        >
          <div style={{ display: "flex" }}>
            {ownerName ? `${ownerName.toLocaleUpperCase("en-GB")} · ` : ""}
            {finishedCount}/{day.tasks.length} DONE
          </div>
          <div style={{ display: "flex" }}>
            {preview ? "WALLPAPER PREVIEW" : "UPDATED LIVE"}
          </div>
        </div>
      </div>
    ),
    {
      ...wallpaperSize,
      headers: {
        "Cache-Control": "private, no-store, max-age=0",
      },
    },
  );
}
