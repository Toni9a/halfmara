import ActivityKit
import Foundation

struct WorkoutActivityAttributes: ActivityAttributes {
    struct ContentState: Codable, Hashable {
        var exerciseName: String
        var exerciseIndex: Int
        var setNumber: Int
        var totalSets: Int
        var completedExercises: Int
        var totalExercises: Int
        var phase: String
        var restEndsAt: Date?
    }

    var sessionTitle: String
    var sessionDay: String
    var startedAt: Date
    var exerciseNames: [String]
    var exerciseSetCounts: [Int]
}
