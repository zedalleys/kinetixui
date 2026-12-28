#if canImport(UIKit)
import XCTest
import SwiftUI
import UIKit
@testable import KinetixUI

/// Rendered geometry, measured on a real UIKit host. macOS cannot host these: AppKit
/// has no Dynamic Type, so `dynamicTypeSize` is inert there and a macOS measurement
/// reports the same numbers at xSmall and at accessibility5. That blindness looks
/// exactly like a control that is square at every size, which is why these tests are
/// `canImport(UIKit)` and why the first one proves the instrument moves at all.
final class ButtonGeometryTests: XCTestCase {

    private func fit<V: View>(_ view: V, _ step: DynamicTypeSize) -> CGSize {
        let host = UIHostingController(rootView: AnyView(view.dynamicTypeSize(step)))
        host.view.setNeedsLayout()
        host.view.layoutIfNeeded()
        return host.sizeThatFits(in: CGSize(width: .max, height: .max))
    }

    private let steps: [(String, DynamicTypeSize)] = [
        ("xSmall", .xSmall), ("large", .large), ("xxxLarge", .xxxLarge),
        ("accessibility2", .accessibility2), ("accessibility5", .accessibility5),
    ]

    /// The instrument must be able to observe type scaling before any verdict it
    /// reports means anything.
    func testInstrumentObservesDynamicType() {
        let small = fit(Text("Continue").font(.body), .xSmall)
        let huge = fit(Text("Continue").font(.body), .accessibility5)
        XCTAssertGreaterThan(huge.width, small.width * 1.5,
            "the host does not scale text with dynamicTypeSize (\(small) vs \(huge)); every geometry result below would be blind")
    }

    /// The contract: the `icon` size renders square at every Dynamic Type step.
    func testIconSizeIsSquareAtEveryDynamicTypeSize() {
        var report: [String] = []
        var failures: [String] = []
        for (name, step) in steps {
            let s = fit(KinetixButton(size: .icon, action: {}) { Text("\u{2715}") }, step)
            report.append(String(format: "icon @ %@: %.2f x %.2f", name, s.width, s.height))
            if abs(s.width - s.height) > 0.5 {
                failures.append(String(format: "%@: %.2f x %.2f (delta %.2f)", name, s.width, s.height, s.width - s.height))
            }
        }
        print(report.joined(separator: "\n"))
        XCTAssertTrue(failures.isEmpty, "icon size is not square at: \(failures.joined(separator: "; "))")
    }

    /// Square is necessary but not sufficient: a control frozen at a fixed size, or
    /// shrunk to fit, would satisfy the test above at every step. The icon size must
    /// therefore also GROW, and by about as much as the text sizes do — those are the
    /// two workarounds the fix is not allowed to be.
    func testIconSizeGrowsWithDynamicTypeRatherThanFreezingOrShrinking() {
        let small = fit(KinetixButton(size: .icon, action: {}) { Text("\u{2715}") }, .xSmall)
        let huge = fit(KinetixButton(size: .icon, action: {}) { Text("\u{2715}") }, .accessibility5)
        XCTAssertGreaterThan(huge.height, small.height * 1.5,
            "the icon size does not grow with Dynamic Type (\(small) vs \(huge)) — square by freezing is not square by construction")
        let mdSmall = fit(KinetixButton(size: .md, action: {}) { Text("Continue") }, .xSmall)
        let mdHuge = fit(KinetixButton(size: .md, action: {}) { Text("Continue") }, .accessibility5)
        let iconRatio = huge.height / small.height
        let mdRatio = mdHuge.height / mdSmall.height
        XCTAssertEqual(iconRatio, mdRatio, accuracy: 0.15,
            "the icon size scales at \(iconRatio)x while md scales at \(mdRatio)x; they carry the same type role and should track")
    }

    /// The non-square sizes must still grow with type — a control frozen against
    /// Dynamic Type would otherwise pass the square test by never changing.
    func testTextSizesGrowWithDynamicType() {
        for size in [KinetixButtonSize.sm, .md, .lg] {
            let small = fit(KinetixButton(size: size, action: {}) { Text("Continue") }, .xSmall)
            let huge = fit(KinetixButton(size: size, action: {}) { Text("Continue") }, .accessibility5)
            XCTAssertGreaterThan(huge.height, small.height,
                "\(size) does not grow with Dynamic Type: \(small) vs \(huge)")
        }
    }
}
#endif
