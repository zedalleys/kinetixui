import XCTest
import KinetixUI
final class TimelineStatusContractTests: XCTestCase {
 func testStatusWordsAndLegacyInitializer() {
  let old=KinetixTimelineItem(title:"Legacy");XCTAssertNil(old.status)
  XCTAssertEqual(KinetixTimelineStatus.complete.label,"Completed")
  XCTAssertEqual(KinetixTimelineStatus.current.label,"Current")
  XCTAssertEqual(KinetixTimelineStatus.error.label,"Failed")
  XCTAssertEqual(KinetixTimelineStatus.skipped.label,"Skipped")
  XCTAssertNotEqual(KinetixTimelineStatus.pending.glyph,KinetixTimelineStatus.complete.glyph)
 }
}
