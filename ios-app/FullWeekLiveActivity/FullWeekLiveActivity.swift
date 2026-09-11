import ActivityKit
import SwiftUI
import WidgetKit

private let activityRed = Color(red: 0.94, green: 0.25, blue: 0.16)

struct FullWeekLiveActivity: Widget {
    var body: some WidgetConfiguration {
        ActivityConfiguration(for: WorkoutActivityAttributes.self) { context in
            LockScreenActivity(context: context)
                .activityBackgroundTint(Color.black)
                .activitySystemActionForegroundColor(.white)
        } dynamicIsland: { context in
            DynamicIsland {
                DynamicIslandExpandedRegion(.leading) {
                    Label(context.attributes.sessionDay, systemImage: "figure.strengthtraining.traditional")
                        .font(.caption.bold())
                        .foregroundStyle(activityRed)
                }
                DynamicIslandExpandedRegion(.trailing) {
                    ActivityTimer(context: context, compact: true)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.exerciseName)
                        .font(.headline)
                        .lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    VStack(spacing: 9) {
                        HStack {
                            Text("SET \(context.state.setNumber)/\(context.state.totalSets)")
                            Spacer()
                            Text("\(context.state.completedExercises)/\(context.state.totalExercises) EXERCISES")
                        }
                        .font(.caption.bold())
                        .foregroundStyle(.secondary)
                        ActivityControls(context: context)
                    }
                }
            } compactLeading: {
                Image(systemName: icon(for: context.state.phase))
                    .foregroundStyle(activityRed)
            } compactTrailing: {
                ActivityTimer(context: context, compact: true)
            } minimal: {
                Image(systemName: icon(for: context.state.phase))
                    .foregroundStyle(activityRed)
            }
            .keylineTint(activityRed)
        }
    }
}

private struct LockScreenActivity: View {
    let context: ActivityViewContext<WorkoutActivityAttributes>

    var body: some View {
        VStack(spacing: 12) {
            HStack(spacing: 14) {
                ZStack {
                    Circle().fill(activityRed)
                    Image(systemName: icon(for: context.state.phase))
                        .font(.title3.bold())
                }
                .frame(width: 48, height: 48)
                VStack(alignment: .leading, spacing: 3) {
                    Text(context.attributes.sessionTitle)
                        .font(.caption.bold())
                        .foregroundStyle(.secondary)
                        .lineLimit(1)
                    Text(context.state.exerciseName)
                        .font(.headline)
                        .lineLimit(1)
                    Text("SET \(context.state.setNumber) OF \(context.state.totalSets)")
                        .font(.caption2.bold())
                        .foregroundStyle(.secondary)
                }
                Spacer()
                ActivityTimer(context: context, compact: false)
            }
            ActivityControls(context: context)
        }
        .padding(16)
        .foregroundStyle(.white)
    }
}

private struct ActivityTimer: View {
    let context: ActivityViewContext<WorkoutActivityAttributes>
    let compact: Bool

    var body: some View {
        Group {
            if context.state.phase == "rest", let end = context.state.restEndsAt {
                TimelineView(.periodic(from: .now, by: 1)) { timeline in
                    if timeline.date >= end {
                        Text("READY")
                    } else {
                        Text(timerInterval: timeline.date...end, countsDown: true)
                            .monospacedDigit()
                    }
                }
            } else if context.state.phase == "ready" {
                Text("READY")
            } else if context.state.phase == "complete" {
                Image(systemName: "checkmark")
            } else {
                Text(context.attributes.startedAt, style: .timer)
                    .monospacedDigit()
            }
        }
        .font(compact ? .caption.bold() : .title3.bold())
        .foregroundStyle(activityRed)
        .multilineTextAlignment(.trailing)
    }
}

private struct ActivityControls: View {
    let context: ActivityViewContext<WorkoutActivityAttributes>

    var body: some View {
        TimelineView(.periodic(from: .now, by: 1)) { timeline in
            if context.state.phase == "rest",
               let end = context.state.restEndsAt,
               timeline.date < end {
                HStack(spacing: 8) {
                    Button(intent: AddRestTimeIntent()) {
                        Label("30 SEC", systemImage: "plus")
                    }
                    Button(intent: SkipRestIntent()) {
                        Label("SKIP", systemImage: "forward.fill")
                    }
                }
            } else if context.state.phase == "ready" ||
                        (context.state.phase == "rest" && context.state.restEndsAt.map { timeline.date >= $0 } == true) {
                Button(intent: NextSetIntent()) {
                    Label("NEXT SET", systemImage: "arrow.right")
                        .frame(maxWidth: .infinity)
                }
            }
        }
        .font(.caption2.bold())
        .buttonStyle(.borderedProminent)
        .tint(activityRed)
    }
}

private func icon(for phase: String) -> String {
    switch phase {
    case "rest": "timer"
    case "ready": "bolt.fill"
    case "complete": "checkmark"
    default: "dumbbell.fill"
    }
}
