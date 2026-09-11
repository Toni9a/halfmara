import Foundation

struct MobileDashboard: Codable {
    let user: MobileUser
    let weekStart: String
    let isDeload: Bool
    var completed: [String: Bool]
    var weights: [String: String]
    let sessions: [WorkoutSession]
}

struct MobileUser: Codable {
    let id: String
    let name: String
}

struct WorkoutSession: Codable, Identifiable, Hashable {
    let id: String
    let day: String
    let title: String
    let focus: String
    let isToday: Bool
    let exercises: [WorkoutExercise]
}

struct WorkoutExercise: Codable, Identifiable, Hashable {
    let id: String
    let exerciseId: String
    let name: String
    let prescription: String
    let setCount: Int
    let metric: String
    let weightKey: String
    let suggestedWeight: Double?
}

struct LoginResponse: Codable {
    let ok: Bool
    let user: MobileUser
}

struct APIError: Codable, Error {
    let error: String
}
