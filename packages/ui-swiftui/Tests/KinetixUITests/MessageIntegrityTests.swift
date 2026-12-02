import XCTest
@testable import KinetixUI
final class MessageIntegrityTests:XCTestCase {
 func testDeliveryWordsAreDistinct() {let words=[KinetixMessageStatus.sent,.delivered,.read].map{$0.label(overrides:[:])};XCTAssertEqual(words,["Sent","Delivered","Read"]);XCTAssertEqual(Set(words).count,3)}
 func testLocalizedStatusPreservesSuppliedWord() {XCTAssertEqual(KinetixMessageStatus.read.label(overrides:[.read:"تمت القراءة"]),"تمت القراءة")}
 func testEmptyLocalizedStatusUsesSemanticFallback() {XCTAssertEqual(KinetixMessageStatus.read.label(overrides:[.read:" "]),"Read")}
}
