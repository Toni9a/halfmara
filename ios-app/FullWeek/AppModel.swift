import Combine
import Foundation

@MainActor
final class AppModel: ObservableObject {
    @Published var dashboard: MobileDashboard?
    @Published var isLoading = false
    @Published var errorMessage: String?
    @Published var selectedSessionId: String?
    @Published var setValues: [String: String] = [:]
    @Published var completedSets: Set<String> = []
    @Published var restEndsAt: Date?
    @Published var readyMessage: String?
    @Published var workoutStartedAt: Date?

    let activityManager = WorkoutActivityManager()
    private let notifications = RestNotificationManager()
    private var restTask: Task<Void, Never>?
    private var activeExerciseId: String?
    private var activeSetNumber = 1

    var selectedSession: WorkoutSession? {
        dashboard?.sessions.first(where: { $0.id == selectedSessionId })
            ?? dashboard?.sessions.first(where: \.isToday)
            ?? dashboard?.sessions.first
    }

    func restoreSession() async {
        await loadDashboard(showAuthenticationErrors: false)
    }

    func login(name: String, pin: String) async {
        isLoading = true
        errorMessage = nil
        do {
            try await APIClient.shared.login(name: name, pin: pin)
            await loadDashboard(showAuthenticationErrors: true)
        } catch {
            errorMessage = message(for: error)
            isLoading = false
        }
    }

    func loadDashboard(showAuthenticationErrors: Bool = true) async {
        isLoading = true
        do {
            let result = try await APIClient.shared.dashboard()
            dashboard = result
            selectedSessionId = result.sessions.first(where: \.isToday)?.id ?? result.sessions.first?.id
            setValues = result.weights.filter { $0.key.contains(":set-") }
            completedSets = Set(setValues.compactMap { $0.value.isEmpty ? nil : $0.key })
            workoutStartedAt = activityManager.startedAt
            errorMessage = nil
        } catch {
            dashboard = nil
            if showAuthenticationErrors { errorMessage = message(for: error) }
        }
        isLoading = false
    }

    func startWorkout() {
        guard let session = selectedSession, let first = session.exercises.first else { return }
        let initialExercise = session.exercises.first(where: { firstIncompleteSet(for: $0) != nil }) ?? first
        notifications.requestPermission()
        readyMessage = nil
        activeExerciseId = initialExercise.id
        activeSetNumber = firstIncompleteSet(for: initialExercise) ?? 1
        activityManager.start(
            session: session,
            firstExercise: initialExercise,
            setNumber: activeSetNumber
        )
        workoutStartedAt = activityManager.startedAt ?? Date()
    }

    func finishWorkout() {
        restTask?.cancel()
        notifications.cancel()
        activityManager.end()
        restEndsAt = nil
        readyMessage = nil
        workoutStartedAt = nil
    }

    func completeSet(exercise: WorkoutExercise, setNumber: Int) async {
        let key = setKey(exercise, setNumber)
        guard let value = setValues[key], !value.isEmpty else {
            errorMessage = "Enter the weight or reps first."
            return
        }
        do {
            try await APIClient.shared.saveSet(
                taskId: exercise.id,
                weightKey: exercise.weightKey,
                setNumber: setNumber,
                value: value,
                completeTask: setNumber == exercise.setCount
            )
            completedSets.insert(key)
            readyMessage = nil
            activeExerciseId = exercise.id
            activeSetNumber = setNumber
            startRest(after: exercise, setNumber: setNumber)
        } catch {
            errorMessage = message(for: error)
        }
    }

    func addThirtySeconds() {
        guard let currentEnd = restEndsAt,
              let exercise = activeExercise,
              let next = nextPosition(after: exercise, setNumber: activeSetNumber)
        else { return }
        let end = max(currentEnd, Date()).addingTimeInterval(30)
        restEndsAt = end
        scheduleAutomaticReady(at: end, after: exercise, setNumber: activeSetNumber)
        notifications.schedule(at: end, exerciseName: next.exercise.name, setNumber: next.setNumber)
        updateRestActivity(exercise: exercise, setNumber: activeSetNumber, endsAt: end)
    }

    func skipRest() {
        guard let exercise = activeExercise else { return }
        restTask?.cancel()
        notifications.cancel()
        becomeReady(after: exercise, setNumber: activeSetNumber, vibrate: false)
    }

    func logout() async {
        try? await APIClient.shared.logout()
        finishWorkout()
        dashboard = nil
        selectedSessionId = nil
    }

    private var activeExercise: WorkoutExercise? {
        selectedSession?.exercises.first(where: { $0.id == activeExerciseId })
    }

    private func startRest(after exercise: WorkoutExercise, setNumber: Int) {
        let end = Date().addingTimeInterval(90)
        restEndsAt = end
        if let next = nextPosition(after: exercise, setNumber: setNumber) {
            notifications.schedule(at: end, exerciseName: next.exercise.name, setNumber: next.setNumber)
        }
        updateRestActivity(exercise: exercise, setNumber: setNumber, endsAt: end)
        scheduleAutomaticReady(at: end, after: exercise, setNumber: setNumber)
    }

    private func updateRestActivity(exercise: WorkoutExercise, setNumber: Int, endsAt: Date) {
        guard let session = selectedSession,
              let index = session.exercises.firstIndex(of: exercise)
        else { return }
        activityManager.rest(
            exercise: exercise,
            exerciseIndex: index,
            setNumber: setNumber,
            endsAt: endsAt,
            completedExercises: completedExerciseCount(in: session),
            totalExercises: session.exercises.count
        )
    }

    private func scheduleAutomaticReady(
        at date: Date,
        after exercise: WorkoutExercise,
        setNumber: Int
    ) {
        restTask?.cancel()
        let delay = max(0, date.timeIntervalSinceNow)
        restTask = Task { [weak self] in
            try? await Task.sleep(nanoseconds: UInt64(delay * 1_000_000_000))
            guard !Task.isCancelled else { return }
            self?.becomeReady(after: exercise, setNumber: setNumber, vibrate: true)
        }
    }

    private func becomeReady(after exercise: WorkoutExercise, setNumber: Int, vibrate: Bool) {
        restEndsAt = nil
        guard let session = selectedSession else { return }
        if let next = nextPosition(after: exercise, setNumber: setNumber) {
            activeExerciseId = next.exercise.id
            activeSetNumber = next.setNumber
            readyMessage = "READY · \(next.exercise.name) · SET \(next.setNumber)"
            activityManager.ready(
                exercise: next.exercise,
                exerciseIndex: next.exerciseIndex,
                setNumber: next.setNumber,
                completedExercises: completedExerciseCount(in: session),
                totalExercises: session.exercises.count
            )
            if vibrate { notifications.signalReady() }
        } else {
            readyMessage = "WORKOUT COMPLETE"
            activityManager.complete(totalExercises: session.exercises.count)
            if vibrate { notifications.signalReady() }
        }
    }

    private func nextPosition(
        after exercise: WorkoutExercise,
        setNumber: Int
    ) -> (exercise: WorkoutExercise, exerciseIndex: Int, setNumber: Int)? {
        guard let session = selectedSession,
              let exerciseIndex = session.exercises.firstIndex(of: exercise)
        else { return nil }
        if setNumber < exercise.setCount {
            return (exercise, exerciseIndex, setNumber + 1)
        }
        let nextIndex = exerciseIndex + 1
        guard session.exercises.indices.contains(nextIndex) else { return nil }
        return (session.exercises[nextIndex], nextIndex, 1)
    }

    private func firstIncompleteSet(for exercise: WorkoutExercise) -> Int? {
        (1...exercise.setCount).first { !completedSets.contains(setKey(exercise, $0)) }
    }

    private func completedExerciseCount(in session: WorkoutSession) -> Int {
        session.exercises.filter { exercise in
            (1...exercise.setCount).allSatisfy { completedSets.contains(setKey(exercise, $0)) }
        }.count
    }

    private func setKey(_ exercise: WorkoutExercise, _ setNumber: Int) -> String {
        "\(exercise.weightKey):set-\(setNumber)"
    }

    private func message(for error: Error) -> String {
        (error as? APIError)?.error ?? error.localizedDescription
    }
}
