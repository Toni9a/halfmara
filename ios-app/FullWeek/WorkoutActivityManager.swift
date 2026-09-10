import ActivityKit
import Foundation

@MainActor
final class WorkoutActivityManager {
    private var activity: Activity<WorkoutActivityAttributes>?

    var isRunning: Bool { activity != nil }

    func start(session: WorkoutSession, firstExercise: WorkoutExercise) {
        guard ActivityAuthorizationInfo().areActivitiesEnabled else { return }
        if activity != nil { end() }
        let attributes = WorkoutActivityAttributes(
            sessionTitle: session.title,
            sessionDay: session.day,
            startedAt: Date()
        )
        let state = WorkoutActivityAttributes.ContentState(
            exerciseName: firstExercise.name,
            setNumber: 1,
            totalSets: firstExercise.setCount,
            completedExercises: 0,
            totalExercises: session.exercises.count,
            phase: "work",
            restEndsAt: nil
        )
        activity = try? Activity.request(
            attributes: attributes,
            content: ActivityContent(state: state, staleDate: nil),
            pushType: nil
        )
    }

    func rest(
        exercise: WorkoutExercise,
        setNumber: Int,
        endsAt: Date,
        completedExercises: Int,
        totalExercises: Int
    ) {
        guard let activity else { return }
        let state = WorkoutActivityAttributes.ContentState(
            exerciseName: exercise.name,
            setNumber: setNumber,
            totalSets: exercise.setCount,
            completedExercises: completedExercises,
            totalExercises: totalExercises,
            phase: "rest",
            restEndsAt: endsAt
        )
        Task { await activity.update(ActivityContent(state: state, staleDate: endsAt)) }
    }

    func move(to exercise: WorkoutExercise, in session: WorkoutSession) {
        guard let activity else { return }
        let state = WorkoutActivityAttributes.ContentState(
            exerciseName: exercise.name,
            setNumber: 1,
            totalSets: exercise.setCount,
            completedExercises: 0,
            totalExercises: session.exercises.count,
            phase: "work",
            restEndsAt: nil
        )
        Task { await activity.update(ActivityContent(state: state, staleDate: nil)) }
    }

    func end() {
        guard let activity else { return }
        self.activity = nil
        Task {
            await activity.end(nil, dismissalPolicy: .immediate)
        }
    }
}
