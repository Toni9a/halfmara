import SwiftUI

private let paper = Color(red: 0.95, green: 0.94, blue: 0.89)
private let ink = Color(red: 0.07, green: 0.07, blue: 0.07)
private let red = Color(red: 0.94, green: 0.25, blue: 0.16)

struct RootView: View {
    @EnvironmentObject private var model: AppModel

    var body: some View {
        Group {
            if let dashboard = model.dashboard {
                WorkoutHome(dashboard: dashboard)
            } else {
                LoginView()
            }
        }
        .task { await model.restoreSession() }
        .alert("Full Week", isPresented: Binding(
            get: { model.errorMessage != nil },
            set: { if !$0 { model.errorMessage = nil } }
        )) {
            Button("OK", role: .cancel) { model.errorMessage = nil }
        } message: {
            Text(model.errorMessage ?? "")
        }
    }
}

private struct LoginView: View {
    @EnvironmentObject private var model: AppModel
    @State private var name = ""
    @State private var pin = ""

    var body: some View {
        ZStack {
            paper.ignoresSafeArea()
            VStack(alignment: .leading, spacing: 28) {
                Spacer()
                Text("THE FULL WEEK")
                    .font(.caption.bold())
                    .tracking(2)
                    .foregroundStyle(.secondary)
                Text("TRAIN.\nREST.\nREPEAT.")
                    .font(.system(size: 58, weight: .black, design: .rounded))
                    .tracking(-3)
                    .foregroundStyle(ink)
                VStack(spacing: 12) {
                    TextField("Display name", text: $name)
                        .textContentType(.username)
                        .textInputAutocapitalization(.words)
                    SecureField("4-digit PIN", text: $pin)
                        .textContentType(.password)
                        .keyboardType(.numberPad)
                    Button {
                        Task { await model.login(name: name, pin: pin) }
                    } label: {
                        HStack {
                            if model.isLoading { ProgressView().tint(.white) }
                            Text("SIGN IN")
                            Spacer()
                            Image(systemName: "arrow.right")
                        }
                        .font(.headline)
                        .padding()
                        .foregroundStyle(.white)
                        .background(red)
                    }
                    .disabled(name.trimmingCharacters(in: .whitespaces).count < 2 || pin.count != 4 || model.isLoading)
                }
                .textFieldStyle(WorkoutTextFieldStyle())
                Spacer()
            }
            .padding(24)
        }
    }
}

private struct WorkoutHome: View {
    @EnvironmentObject private var model: AppModel
    let dashboard: MobileDashboard

    var body: some View {
        NavigationStack {
            ZStack {
                paper.ignoresSafeArea()
                ScrollView {
                    VStack(alignment: .leading, spacing: 22) {
                        header
                        sessionPicker
                        if let session = model.selectedSession {
                            liveActivityControl(session)
                            if let end = model.restEndsAt { RestCard(end: end) }
                            if let message = model.readyMessage { ReadyCard(message: message) }
                            ForEach(Array(session.exercises.enumerated()), id: \.element.id) { index, exercise in
                                ExerciseCard(index: index + 1, exercise: exercise)
                            }
                        } else {
                            ContentUnavailableView("No strength sessions", systemImage: "figure.strengthtraining.traditional")
                        }
                    }
                    .padding(18)
                }
            }
            .toolbar {
                ToolbarItem(placement: .topBarTrailing) {
                    Button("Sign out") { Task { await model.logout() } }
                        .font(.caption.bold())
                        .foregroundStyle(ink)
                }
            }
        }
    }

    private var header: some View {
        VStack(alignment: .leading, spacing: 5) {
            Text("\(dashboard.user.name.uppercased()) · WEEK OF \(dashboard.weekStart)")
                .font(.caption2.bold())
                .tracking(1.2)
                .foregroundStyle(.secondary)
            Text("TODAY'S\nLOAD.")
                .font(.system(size: 48, weight: .black, design: .rounded))
                .tracking(-2.5)
                .foregroundStyle(ink)
            if dashboard.isDeload {
                Text("DELOAD · 60% TARGET")
                    .font(.caption.bold())
                    .tracking(1)
                    .padding(.horizontal, 10)
                    .padding(.vertical, 7)
                    .foregroundStyle(.white)
                    .background(red)
            }
        }
    }

    private var sessionPicker: some View {
        Picker("Session", selection: Binding(
            get: { model.selectedSessionId ?? dashboard.sessions.first?.id ?? "" },
            set: { model.selectedSessionId = $0 }
        )) {
            ForEach(dashboard.sessions) { session in
                Text("\(session.day) · \(session.title)").tag(session.id)
            }
        }
        .pickerStyle(.menu)
        .tint(ink)
        .padding(.horizontal, 14)
        .frame(maxWidth: .infinity, alignment: .leading)
        .frame(height: 48)
        .overlay(Rectangle().stroke(ink, lineWidth: 1))
    }

    private func liveActivityControl(_ session: WorkoutSession) -> some View {
        HStack(spacing: 0) {
            Button {
                model.startWorkout()
            } label: {
                if let startedAt = model.workoutStartedAt {
                    HStack {
                        Text("WORKOUT")
                        Text(startedAt, style: .timer).monospacedDigit()
                    }
                } else {
                    Text("START LIVE ACTIVITY")
                }
            }
                .frame(maxWidth: .infinity)
                .padding(.vertical, 15)
                .background(ink)
                .foregroundStyle(paper)
            Button("END") { model.finishWorkout() }
                .padding(.horizontal, 18)
                .padding(.vertical, 15)
                .background(red)
                .foregroundStyle(.white)
        }
        .font(.caption.bold())
    }
}

private struct ExerciseCard: View {
    @EnvironmentObject private var model: AppModel
    let index: Int
    let exercise: WorkoutExercise

    var body: some View {
        VStack(alignment: .leading, spacing: 14) {
            HStack(alignment: .firstTextBaseline) {
                Text(String(format: "%02d", index)).foregroundStyle(.secondary)
                Text(exercise.name).font(.headline.weight(.black))
                Spacer()
                VStack(alignment: .trailing, spacing: 3) {
                    Text(exercise.prescription).font(.caption.bold()).foregroundStyle(.secondary)
                    if let target = exercise.suggestedWeight {
                        Text("60% TARGET · \(target.formatted(.number.precision(.fractionLength(0...1)))) KG")
                            .font(.caption2.bold())
                            .foregroundStyle(red)
                    }
                }
            }
            ForEach(1...exercise.setCount, id: \.self) { setNumber in
                let key = "\(exercise.weightKey):set-\(setNumber)"
                HStack {
                    Text("SET \(setNumber)")
                        .font(.caption.bold())
                        .frame(width: 50, alignment: .leading)
                    TextField(
                        exercise.suggestedWeight.map {
                            $0.formatted(.number.precision(.fractionLength(0...1)))
                        } ?? (exercise.metric == "kg" ? "Weight" : "Reps"),
                        text: Binding(
                            get: { model.setValues[key] ?? "" },
                            set: { model.setValues[key] = $0.filter { $0.isNumber || $0 == "." } }
                        )
                    )
                    .keyboardType(.decimalPad)
                    .textFieldStyle(WorkoutTextFieldStyle())
                    Text(exercise.metric.uppercased()).font(.caption2.bold()).foregroundStyle(.secondary)
                    Button(model.completedSets.contains(key) ? "✓" : "DONE") {
                        Task { await model.completeSet(exercise: exercise, setNumber: setNumber) }
                    }
                    .font(.caption2.bold())
                    .frame(width: 52, height: 38)
                    .background(model.completedSets.contains(key) ? Color.green : red)
                    .foregroundStyle(.white)
                }
            }
        }
        .padding(16)
        .foregroundStyle(ink)
        .background(Color.white.opacity(0.35))
        .overlay(Rectangle().stroke(ink.opacity(0.75), lineWidth: 1))
    }
}

private struct RestCard: View {
    @EnvironmentObject private var model: AppModel
    let end: Date

    var body: some View {
        let now = Date()
        HStack {
            VStack(alignment: .leading, spacing: 2) {
                Text("REST").font(.caption.bold()).tracking(1.5)
                Text(timerInterval: now...max(end, now), countsDown: true)
                    .font(.system(size: 34, weight: .black, design: .monospaced))
            }
            Spacer()
            HStack(spacing: 12) {
                Button("+30") { model.addThirtySeconds() }
                Button("SKIP") { model.skipRest() }
            }
            .font(.caption.bold())
        }
        .padding(16)
        .foregroundStyle(.white)
        .background(red)
    }
}

private struct ReadyCard: View {
    let message: String

    var body: some View {
        HStack {
            Image(systemName: message == "WORKOUT COMPLETE" ? "checkmark.circle.fill" : "bolt.fill")
            Text(message)
                .font(.caption.bold())
                .tracking(0.5)
            Spacer()
        }
        .padding(16)
        .foregroundStyle(.white)
        .background(Color.green)
    }
}

private struct WorkoutTextFieldStyle: TextFieldStyle {
    func _body(configuration: TextField<Self._Label>) -> some View {
        configuration
            .padding(12)
            .foregroundStyle(ink)
            .background(Color.white.opacity(0.5))
            .overlay(Rectangle().stroke(ink.opacity(0.7), lineWidth: 1))
    }
}
