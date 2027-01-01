// GENERATED from tokens/apex.json — do not edit. Regenerate: npm run tokens (cadre repo)
// Not compile-verified in cadre (no Swift toolchain here) — the apex-ios Foundation plan owns compile verification.

import SwiftUI

fileprivate extension Color {
  init(hex: UInt32) {
    self.init(
      .sRGB,
      red: Double((hex >> 16) & 0xFF) / 255,
      green: Double((hex >> 8) & 0xFF) / 255,
      blue: Double(hex & 0xFF) / 255,
      opacity: 1
    )
  }

  init(hex: UInt32, alpha: Double) {
    self.init(
      .sRGB,
      red: Double((hex >> 16) & 0xFF) / 255,
      green: Double((hex >> 8) & 0xFF) / 255,
      blue: Double(hex & 0xFF) / 255,
      opacity: alpha
    )
  }
}

enum ApexTheme {
  enum Colors {
    static let fieldBase = Color(hex: 0x090A0C)
    static let fieldMid = Color(hex: 0x0C0E11)
    static let halo = Color(hex: 0x141A22)
    static let cardTop = Color(hex: 0x14161B)
    static let cardBottom = Color(hex: 0x0E1013)
    static let border = Color(hex: 0x20232A)
    static let borderLight = Color(hex: 0x2C3039)
    static let textPrimary = Color(hex: 0xEDEEF0)
    static let textSecondary = Color(hex: 0x8F9098)
    static let textMuted = Color(hex: 0x55575F)
    static let accent = Color(hex: 0x659BC8)
    static let onAccent = Color(hex: 0x0B0C0E)
    static let logged = Color(hex: 0x6CA383)
    static let accentTint = Color(hex: 0x659BC8, alpha: 0.1)
    static let loggedTint = Color(hex: 0x6CA383, alpha: 0.1)
  }

  enum Radius {
    static let card: CGFloat = 10
    static let nested: CGFloat = 6
    static let pill: CGFloat = 999
  }

  enum Type {
    static let screenTitleSize: CGFloat = 20
    static let screenTitleWeight: Font.Weight = .heavy
    static let screenTitleTracking: CGFloat = -0.3
    static let cardNameSize: CGFloat = 14
    static let cardNameWeight: Font.Weight = .bold
    static let heroNumeralSize: CGFloat = 34
    static let heroNumeralWeight: Font.Weight = .heavy
    static let valueSize: CGFloat = 13
    static let valueWeight: Font.Weight = .semibold
    static let bodySize: CGFloat = 11
    static let bodyWeight: Font.Weight = .regular
    static let eyebrowSize: CGFloat = 10
    static let eyebrowWeight: Font.Weight = .bold
    static let eyebrowTracking: CGFloat = 1.1
  }

  // Halo geometry (for a RadialGradient/EllipticalGradient reconstruction
  // of the field background's top-center highlight):
  //   geometry: ellipse 90% 45% at 50% -5%
  //   midStopPct: 55
  // The gradient runs from Colors.halo at the center, through the field
  // colors, reaching the midStopPct%-of-radius stop at Colors.fieldMid
  // before fading to Colors.fieldBase at the edge.
}
