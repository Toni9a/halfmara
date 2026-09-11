import UIKit
import UserNotifications

@MainActor
final class RestNotificationManager {
    static let restIdentifier = "full-week-rest-ready"

    func requestPermission() {
        Task {
            _ = try? await UNUserNotificationCenter.current()
                .requestAuthorization(options: [.alert, .sound])
        }
    }

    func schedule(at date: Date, exerciseName: String, setNumber: Int) {
        let center = UNUserNotificationCenter.current()
        center.removePendingNotificationRequests(withIdentifiers: [Self.restIdentifier])
        let content = UNMutableNotificationContent()
        content.title = "Rest complete"
        content.body = "Ready for set \(setNumber) of \(exerciseName)."
        content.sound = .default
        let delay = max(1, date.timeIntervalSinceNow)
        let trigger = UNTimeIntervalNotificationTrigger(timeInterval: delay, repeats: false)
        center.add(UNNotificationRequest(
            identifier: Self.restIdentifier,
            content: content,
            trigger: trigger
        ))
    }

    func cancel() {
        UNUserNotificationCenter.current()
            .removePendingNotificationRequests(withIdentifiers: [Self.restIdentifier])
    }

    func signalReady() {
        UINotificationFeedbackGenerator().notificationOccurred(.success)
    }
}
