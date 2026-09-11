import ActivityKit
import Foundation

@MainActor
final class WorkoutActivityManager {
    private var activity = Activity<WorkoutActivityAttributes>.activities.first

    var isRunning: Bool { activity != nil }
    var startedAt: Date? { activity?.attributes.startedAt }

    func start(session: WorkoutSession, firstExercise: WorkoutExercise, setNumber: Int) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        if activity != nil { end() }
        let attributes = WorkoutActivityAttributes(
            sessionTitle: session.title,
            sessionDay: session.day,
            startedAt: Date(),
            exerciseNames: session.exercises.map(\.name),
            exerciseSetCounts: session.exercises.map(\.setCount)
        )
        let initialState = state(
            exercise: firstExercise,
            exerciseIndex: session.exercises.firstIndex(of: firstExercise) ?? 0,
            setNumber: setNumber,
            completedExercises: 0,
            totalExercises: session.exercises.count,
            phase: "work"
        )
        activity = try? Activity.request(
            attributes: attributes,
            content: ActivityContent(state: initialState, staleDate: nil),
            pushType: nil
        )
    }

    func rest(
        exercise: WorkoutExercise,
        exerciseIndex: Int,
        setNumber: Int,
        endsAt: Date,
        completedExercises: Int,
        totalExercises: Int
    ) {
        update(state(
            exercise: exercise,
            exerciseIndex: exerciseIndex,
            setNumber: setNumber,
            completedExercises: completedExercises,
            totalExercises: totalExercises,
            phase: "rest",
            restEndsAt: endsAt
        ), staleDate: endsAt)
    }

    func ready(
        exercise: WorkoutExercise,
        exerciseIndex: Int,
        setNumber: Int,
        completedExercises: Int,
        totalExercises: Int
    ) {
        update(state(
            exercise: exercise,
            exerciseIndex: exerciseIndex,
            setNumber: setNumber,
            completedExercises: completedExercises,
            totalExercises: totalExercises,
            phase: "ready"
        ))
    }

    func complete(totalExercises: Int) {
        guard let current = activity?.content.state else { return }
        var final = current
        final.phase = "complete"
        final.completedExercises = totalExercises
        final.restEndsAt = nil
        update(final)
    }

    func end() {
        guard let activity else { return }
        self.activity = nil
        Task { await activity.end(nil, dismissalPolicy: .immediate) }
    }

    private func state(
        exercise: WorkoutExercise,
        exerciseIndex: Int,
        setNumber: Int,
        completedExercises: Int,
        totalExercises: Int,
        phase: String,
        restEndsAt: Date? = nil
    ) -> WorkoutActivityAttributes.ContentState {
        WorkoutActivityAttributes.ContentState(
            exerciseName: exercise.name,
            exerciseIndex: exerciseIndex,
            setNumber: setNumber,
            totalSets: exercise.setCount,
            completedExercises: completedExercises,
            totalExercises: totalExercises,
            phase: phase,
            restEndsAt: restEndsAt
        )
    }

    private func update(
        _ state: WorkoutActivityAttributes.ContentState,
        staleDate: Date? = nil
    ) {
        guard let activity else { return }
        Task { await activity.update(ActivityContent(state: state, staleDate: staleDate)) }
    }
}
