import Foundation

struct APIClient {
    static let shared = APIClient()
    private let baseURL = URL(string: "https://the-full-week.vercel.app")!

    func login(name: String, pin: String) async throws {
        var request = URLRequest(url: baseURL.appending(path: "api/auth/login"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONEncoder().encode(["name": name, "pin": pin])
        let (data, response) = try await URLSession.shared.data(for: request)
        try validate(response, data: data)
    }

    func dashboard() async throws -> MobileDashboard {
        let url = baseURL.appending(path: "api/mobile/today")
        let (data, response) = try await URLSession.shared.data(from: url)
        try validate(response, data: data)
        return try JSONDecoder().decode(MobileDashboard.self, from: data)
    }

    func saveSet(
        taskId: String,
        weightKey: String,
        setNumber: Int,
        value: String,
        completeTask: Bool
    ) async throws {
        var request = URLRequest(url: baseURL.appending(path: "api/mobile/today"))
        request.httpMethod = "POST"
        request.setValue("application/json", forHTTPHeaderField: "Content-Type")
        request.httpBody = try JSONSerialization.data(withJSONObject: [
            "taskId": taskId,
            "weightKey": weightKey,
            "setNumber": setNumber,
            "value": value,
            "completeTask": completeTask,
        ])
        let (data, response) = try await URLSession.shared.data(for: request)
        try validate(response, data: data)
    }

    func logout() async throws {
        var request = URLRequest(url: baseURL.appending(path: "api/auth/logout"))
        request.httpMethod = "POST"
        let (_, response) = try await URLSession.shared.data(for: request)
        try validate(response)
    }

    private func validate(_ response: URLResponse, data: Data = Data()) throws {
        guard let http = response as? HTTPURLResponse else { throw URLError(.badServerResponse) }
        guard (200..<300).contains(http.statusCode) else {
            if let apiError = try? JSONDecoder().decode(APIError.self, from: data) {
                throw apiError
            }
            throw URLError(.userAuthenticationRequired)
        }
    }
}
