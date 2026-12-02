import XCTest
final class BusinessUITests:XCTestCase {
 func testDistinctStatusWords(){let a=XCUIApplication();a.launch();XCTAssertTrue(a.staticTexts["Read"].waitForExistence(timeout:10),"read must be distinguished from delivered without color");XCTAssertTrue(a.staticTexts["Delivered"].exists);XCTAssertTrue(a.staticTexts["Sent"].exists);print(a.debugDescription);a.terminate()}
 func testSuppliedContentAndUpdate(){let a=XCUIApplication();a.launch();XCTAssertTrue(a.staticTexts["Read example مرحباً REF-21"].waitForExistence(timeout:10));a.buttons["Update unrelated"].tap();XCTAssertEqual(a.staticTexts["revision"].label,"Revision: 1");a.terminate()}
}
