import ActivityKit
import AppIntents
import UserNotifications

private let restNotificationIdentifier = "full-week-rest-ready"

struct AddRestTimeIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Add 30 seconds"
    static var openAppWhenRun = false

    func perform() async throws -> some IntentResult {
        guard let activity = Activity<WorkoutActivityAttributes>.activities.first else {
            return .result()
        }
        var state = activity.content.state
        guard state.phase == "rest" else { return .result() }
        let end = max(state.restEndsAt ?? Date(), Date()).addingTimeInterval(30)
        state.restEndsAt = end
        await activity.update(ActivityContent(state: state, staleDate: end))
        await rescheduleNotification(at: end, attributes: activity.attributes, state: state)
        return .result()
    }
}

struct SkipRestIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Skip rest"
    static var openAppWhenRun = false

    func perform() async throws -> some IntentResult {
        guard let activity = Activity<WorkoutActivityAttributes>.activities.first else {
            return .result()
        }
        var state = activity.content.state
        advance(&state, attributes: activity.attributes)
        state.phase = state.phase == "complete" ? "complete" : "ready"
        state.restEndsAt = nil
        UNUserNotificationCenter.current()
            .removePendingNotificationRequests(withIdentifiers: [restNotificationIdentifier])
        await activity.update(ActivityContent(state: state, staleDate: nil))
        return .result()
    }
}

struct NextSetIntent: LiveActivityIntent {
    static var title: LocalizedStringResource = "Next set"
    static var openAppWhenRun = false

    func perform() async throws -> some IntentResult {
        guard let activity = Activity<WorkoutActivityAttributes>.activities.first else {
            return .result()
        }
        var state = activity.content.state
        if state.phase == "rest" {
            advance(&state, attributes: activity.attributes)
        }
        if state.phase != "complete" { state.phase = "work" }
        state.restEndsAt = nil
        UNUserNotificationCenter.current()
            .removePendingNotificationRequests(withIdentifiers: [restNotificationIdentifier])
        await activity.update(ActivityContent(state: state, staleDate: nil))
        return .result()
    }
}

private func advance(
    _ state: inout WorkoutActivityAttributes.ContentState,
    attributes: WorkoutActivityAttributes
) {
    if state.setNumber < state.totalSets {
        state.setNumber += 1
        return
    }
    let nextIndex = state.exerciseIndex + 1
    guard attributes.exerciseNames.indices.contains(nextIndex),
          attributes.exerciseSetCounts.indices.contains(nextIndex)
    else {
        state.phase = "complete"
        state.completedExercises = state.totalExercises
        return
    }
    state.exerciseIndex = nextIndex
    state.exerciseName = attributes.exerciseNames[nextIndex]
    state.setNumber = 1
    state.totalSets = attributes.exerciseSetCounts[nextIndex]
}

private func rescheduleNotification(
    at date: Date,
    attributes: WorkoutActivityAttributes,
    state: WorkoutActivityAttributes.ContentState
) async {
    let center = UNUserNotificationCenter.current()
    center.removePendingNotificationRequests(withIdentifiers: [restNotificationIdentifier])
    var nextState = state
    advance(&nextState, attributes: attributes)
    let content = UNMutableNotificationContent()
    content.title = "Rest complete"
    content.body = nextState.phase == "complete"
        ? "Workout complete."
        : "Ready for set \(nextState.setNumber) of \(nextState.exerciseName)."
    content.sound = .default
    let trigger = UNTimeIntervalNotificationTrigger(
        timeInterval: max(1, date.timeIntervalSinceNow),
        repeats: false
    )
    try? await center.add(UNNotificationRequest(
        identifier: restNotificationIdentifier,
        content: content,
        trigger: trigger
    ))
}
