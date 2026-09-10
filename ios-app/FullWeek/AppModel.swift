import ActivityKit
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

    let activityManager = WorkoutActivityManager()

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
            errorMessage = nil
        } catch {
            dashboard = nil
            if showAuthenticationErrors { errorMessage = message(for: error) }
        }
        isLoading = false
    }

    func startWorkout() {
        guard let session = selectedSession, let first = session.exercises.first else { return }
        activityManager.start(session: session, firstExercise: first)
    }

    func finishWorkout() {
        activityManager.end()
        restEndsAt = nil
    }

    func completeSet(exercise: WorkoutExercise, setNumber: Int) async {
        let key = "\(exercise.weightKey):set-\(setNumber)"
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
            let end = Date().addingTimeInterval(90)
            restEndsAt = end
            let session = selectedSession
            let completedExercises = session?.exercises.filter { item in
                (1...item.setCount).allSatisfy { completedSets.contains("\(item.weightKey):set-\($0)") }
            }.count ?? 0
            activityManager.rest(
                exercise: exercise,
                setNumber: setNumber,
                endsAt: end,
                completedExercises: completedExercises,
                totalExercises: session?.exercises.count ?? 1
            )
        } catch {
            errorMessage = message(for: error)
        }
    }

    func skipRest() {
        restEndsAt = nil
        guard let session = selectedSession else { return }
        let next = session.exercises.first { exercise in
            !(1...exercise.setCount).allSatisfy { completedSets.contains("\(exercise.weightKey):set-\($0)") }
        }
        if let next { activityManager.move(to: next, in: session) }
    }

    func logout() async {
        try? await APIClient.shared.logout()
        dashboard = nil
        selectedSessionId = nil
        activityManager.end()
    }

    private func message(for error: Error) -> String {
        (error as? APIError)?.error ?? error.localizedDescription
    }
}
