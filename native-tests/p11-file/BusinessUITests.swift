import XCTest
final class BusinessUITests:XCTestCase {
 func app(_ args:[String]=[])->XCUIApplication {let a=XCUIApplication();a.launchArguments=args;a.launch();return a}
 func testBrowseIntent() {let a=app();let browse=a.buttons["Choose synthetic files"];XCTAssertTrue(browse.waitForExistence(timeout:10));browse.tap();XCTAssertEqual(a.staticTexts["browse-count"].label,"Browse intents: 1");a.terminate()}
 func testContextualRemoval() {let a=app();let remove=a.buttons["Remove same.txt"].firstMatch;XCTAssertTrue(remove.waitForExistence(timeout:10),"contextual removal action");remove.tap();XCTAssertTrue(a.staticTexts["remove-intent"].label.contains("Record A"));XCTAssertEqual(a.buttons.matching(identifier:"Remove same.txt").count,2,"rejected removal remains product-owned");a.terminate()}
 func testNonColorStatus() {let a=app();XCTAssertTrue(a.staticTexts["Uploaded"].waitForExistence(timeout:10),"uploaded status must have words");XCTAssertTrue(a.staticTexts["Failed"].exists);a.terminate()}
}
