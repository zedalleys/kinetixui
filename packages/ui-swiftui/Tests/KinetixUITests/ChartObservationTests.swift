import XCTest
@testable import KinetixUI

// Pure classification tests do not prove native rendering or AT speech.
final class ChartObservationTests: XCTestCase {
    func testNoObservationsAreEmpty() {
        XCTAssertEqual(KinetixChartObservationState.resolve([]), .empty)
    }
    func testNonfiniteIncludingMixedDataIsExplicitlyInvalid() {
        for value in [Double.nan, Double.infinity, -Double.infinity] {
            let point = KinetixChartPoint(label: "Supplied", value: value)
            XCTAssertEqual(KinetixChartObservationState.resolve([point]), .invalid,
                           "Nonfinite observations must not be classified as finite data")
            XCTAssertEqual(KinetixChartObservationState.resolve([
                KinetixChartPoint(label: "Finite", value: 12), point
            ]), .invalid, "Mixed invalid input must not become a silently partial chart")
        }
    }
    func testFiniteZeroAndNegativeValuesRemainFinite() {
        let values: [Double] = [0, -3, 10]
        let points = values.map { KinetixChartPoint(label: "Supplied", value: $0) }
        XCTAssertEqual(KinetixChartObservationState.resolve(points), .finite,
                       "Known zero and negative observations must not become missing")
        XCTAssertEqual(points.map(\.value), values)
    }
}
