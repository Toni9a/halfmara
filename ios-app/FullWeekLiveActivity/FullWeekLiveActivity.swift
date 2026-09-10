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
                    ActivityTimer(state: context.state, compact: true)
                }
                DynamicIslandExpandedRegion(.center) {
                    Text(context.state.exerciseName)
                        .font(.headline)
                        .lineLimit(1)
                }
                DynamicIslandExpandedRegion(.bottom) {
                    HStack {
                        Text("SET \(context.state.setNumber)/\(context.state.totalSets)")
                        Spacer()
                        Text("\(context.state.completedExercises)/\(context.state.totalExercises) EXERCISES")
                    }
                    .font(.caption.bold())
                    .foregroundStyle(.secondary)
                }
            } compactLeading: {
                Image(systemName: context.state.phase == "rest" ? "timer" : "dumbbell.fill")
                    .foregroundStyle(activityRed)
            } compactTrailing: {
                ActivityTimer(state: context.state, compact: true)
            } minimal: {
                Image(systemName: context.state.phase == "rest" ? "timer" : "dumbbell.fill")
                    .foregroundStyle(activityRed)
            }
            .keylineTint(activityRed)
        }
    }
}

private struct LockScreenActivity: View {
    let context: ActivityViewContext<WorkoutActivityAttributes>

    var body: some View {
        HStack(spacing: 14) {
            ZStack {
                Circle().fill(activityRed)
                Image(systemName: context.state.phase == "rest" ? "timer" : "dumbbell.fill")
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
            ActivityTimer(state: context.state, compact: false)
        }
        .padding(16)
        .foregroundStyle(.white)
    }
}

private struct ActivityTimer: View {
    let state: WorkoutActivityAttributes.ContentState
    let compact: Bool

    var body: some View {
        let now = Date()
        if state.phase == "rest", let end = state.restEndsAt {
            Text(timerInterval: now...max(end, now), countsDown: true)
                .font(compact ? .caption.monospacedDigit().bold() : .title2.monospacedDigit().bold())
                .foregroundStyle(activityRed)
                .multilineTextAlignment(.trailing)
        } else {
            Image(systemName: "bolt.fill")
                .font(compact ? .caption : .title3)
                .foregroundStyle(activityRed)
        }
    }
}
