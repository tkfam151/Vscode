import SwiftUI
import UIKit

// ClassCode colours (classcode.net logo blue, navy like the ClassCode proposals)
extension Color {
    static let ccBlue = Color(red: 46/255, green: 130/255, blue: 178/255)     // #2E82B2 logo
    static let ccPrimary = Color(red: 37/255, green: 99/255, blue: 235/255)   // #2563EB site buttons
    static let ccNavyTop = Color(red: 15/255, green: 30/255, blue: 58/255)    // #0F1E3A
    static let ccNavyBottom = Color(red: 30/255, green: 58/255, blue: 100/255) // #1E3A64
}

struct ContentView: View {
    @State private var diceCount = 1
    @State private var values = [6, 6]
    @State private var rolling = false
    @State private var spin = 0.0
    @State private var lastRoll: [Int] = []

    private let haptic = UIImpactFeedbackGenerator(style: .medium)

    var body: some View {
        GeometryReader { geo in
            let shortSide = min(geo.size.width, geo.size.height)
            let dieSize = diceCount == 1 ? shortSide * 0.55 : shortSide * 0.38

            ZStack {
                LinearGradient(colors: [.ccNavyTop, .ccNavyBottom],
                               startPoint: .top, endPoint: .bottom)
                    .ignoresSafeArea()

                VStack(spacing: 24) {
                    HStack(spacing: 12) {
                        Image("ClassCodeLogo")
                            .renderingMode(.template)
                            .resizable()
                            .scaledToFit()
                            .frame(height: 34)
                            .foregroundColor(.white)
                        Text("ClassCode Dice")
                            .font(.system(size: 26, weight: .bold, design: .rounded))
                            .foregroundColor(.white)
                    }
                    .padding(.top, 4)

                    Picker("Dice", selection: $diceCount) {
                        Text("1 die").tag(1)
                        Text("2 dice").tag(2)
                    }
                    .pickerStyle(.segmented)
                    .frame(maxWidth: 280)
                    .disabled(rolling)
                    .colorScheme(.dark)

                    Spacer(minLength: 0)

                    HStack(spacing: dieSize * 0.2) {
                        ForEach(0..<diceCount, id: \.self) { i in
                            DieFace(value: values[i])
                                .frame(width: dieSize, height: dieSize)
                                .rotationEffect(.degrees(i == 0 ? spin : -spin))
                                .scaleEffect(rolling ? 0.9 : 1.0)
                        }
                    }
                    .contentShape(Rectangle())
                    .onTapGesture(perform: roll)

                    Text(resultText)
                        .font(.system(size: 34, weight: .bold, design: .rounded))
                        .foregroundColor(.white)
                        .opacity(rolling ? 0.4 : 1)
                        .frame(height: 44)

                    Spacer(minLength: 0)

                    Button(action: roll) {
                        Text(rolling ? "Rolling…" : "Roll")
                            .font(.system(size: 28, weight: .heavy, design: .rounded))
                            .foregroundColor(.white)
                            .frame(maxWidth: 320)
                            .padding(.vertical, 18)
                            .background(Color.ccPrimary)
                            .clipShape(Capsule())
                            .shadow(color: .black.opacity(0.3), radius: 8, y: 4)
                    }
                    .disabled(rolling)

                    Text("classcode.net · Made by Piravich Chaisrisawatsuk (Tonkla)")
                        .font(.system(size: 12, weight: .medium, design: .rounded))
                        .foregroundColor(.white.opacity(0.55))
                        .multilineTextAlignment(.center)
                        .padding(.bottom, 4)
                }
                .padding(24)
                .frame(maxWidth: .infinity, maxHeight: .infinity)
            }
        }
    }

    private var resultText: String {
        guard !lastRoll.isEmpty else { return "Tap the die to roll" }
        if lastRoll.count == 1 { return "You rolled \(lastRoll[0])" }
        return "\(lastRoll[0]) + \(lastRoll[1]) = \(lastRoll[0] + lastRoll[1])"
    }

    private func roll() {
        guard !rolling else { return }
        rolling = true
        haptic.prepare()
        let ticks = 10
        for t in 0..<ticks {
            DispatchQueue.main.asyncAfter(deadline: .now() + Double(t) * 0.06) {
                values = [Int.random(in: 1...6), Int.random(in: 1...6)]
                withAnimation(.easeOut(duration: 0.06)) { spin += 36 }
                UISelectionFeedbackGenerator().selectionChanged()
            }
        }
        DispatchQueue.main.asyncAfter(deadline: .now() + Double(ticks) * 0.06) {
            let final = [Int.random(in: 1...6), Int.random(in: 1...6)]
            values = final
            lastRoll = Array(final.prefix(diceCount))
            withAnimation(.spring(response: 0.3, dampingFraction: 0.6)) {
                spin = 0
                rolling = false
            }
            haptic.impactOccurred()
        }
    }
}

struct DieFace: View {
    let value: Int

    // Pip positions on a 3x3 grid (0...2, 0...2)
    private var pips: [(Int, Int)] {
        switch value {
        case 1: return [(1, 1)]
        case 2: return [(0, 0), (2, 2)]
        case 3: return [(0, 0), (1, 1), (2, 2)]
        case 4: return [(0, 0), (2, 0), (0, 2), (2, 2)]
        case 5: return [(0, 0), (2, 0), (1, 1), (0, 2), (2, 2)]
        default: return [(0, 0), (2, 0), (0, 1), (2, 1), (0, 2), (2, 2)]
        }
    }

    var body: some View {
        GeometryReader { geo in
            let s = geo.size.width
            let pip = value == 1 ? s * 0.26 : s * 0.18
            let cell = s * 0.28
            let origin = s * 0.22
            ZStack(alignment: .topLeading) {
                RoundedRectangle(cornerRadius: s * 0.18, style: .continuous)
                    .fill(Color.white)
                    .shadow(color: .black.opacity(0.35), radius: s * 0.05, y: s * 0.03)
                ForEach(0..<pips.count, id: \.self) { i in
                    let p = pips[i]
                    Circle()
                        .fill(Color.ccBlue)
                        .frame(width: pip, height: pip)
                        .position(x: origin + CGFloat(p.0) * cell, y: origin + CGFloat(p.1) * cell)
                }
            }
        }
        .aspectRatio(1, contentMode: .fit)
        .accessibilityLabel("Die showing \(value)")
    }
}
