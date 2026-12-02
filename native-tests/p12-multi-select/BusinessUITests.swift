import XCTest
final class BusinessUITests: XCTestCase {
 func launch(_ args:[String]=[]) -> XCUIApplication { let app=XCUIApplication();app.launchArguments=args;app.launch();return app }
 func open(_ app:XCUIApplication) { app.buttons["Choose services"].tap();XCTAssertTrue(app.buttons["Beta"].waitForExistence(timeout:3)) }
 func capture(_ app:XCUIApplication,_ name:String) { let tree=XCTAttachment(string:app.debugDescription);tree.name=name+"-tree";tree.lifetime = .keepAlways;add(tree);let image=XCTAttachment(screenshot:app.screenshot());image.name=name;image.lifetime = .keepAlways;add(image) }
 func testSelectedOptionSemanticState() {
  let app=launch();open(app)
  XCTAssertTrue(app.buttons["Alpha"].isSelected,"Selected option must expose native selected state, not only a tick glyph")
  XCTAssertFalse(app.buttons["Beta"].isSelected)
  capture(app,"selected-ltr-light")
 }
 func testRemovalIsIndependentAndAccepted() {
  let app=launch();let remove=app.buttons["Remove Alpha"]
  XCTAssertTrue(remove.exists,"Chip removal must remain a separate native accessible action")
  guard remove.exists else { return } // Preserve the intended failure without cascading query/setup errors.
  XCTAssertGreaterThanOrEqual(remove.frame.width,44);XCTAssertGreaterThanOrEqual(remove.frame.height,44)
  remove.tap();XCTAssertEqual(app.staticTexts["accepted"].label,"Accepted: ")
  XCTAssertTrue(app.buttons["Choose services"].isHittable,"Empty collection retains a meaningful native selection action")
  XCTAssertFalse(app.textFields["Search…"].exists,"Removal must not activate the disclosure action")
 }
 func testParentRejectedRemovalKeepsRecord() {
  let app=launch();app.switches["Accept updates"].tap();app.buttons["Remove Alpha"].tap()
  XCTAssertEqual(app.staticTexts["accepted"].label,"Accepted: alpha")
  XCTAssertEqual(app.staticTexts["intent"].label,"Intent: ")
  XCTAssertTrue(app.buttons["Remove Alpha"].isHittable)
  XCTAssertFalse(app.textFields["Search…"].exists)
 }
 func testControlledOptionToggleAndRejection() {
  let app=launch();open(app);app.buttons["Beta"].tap();XCTAssertTrue(app.buttons["Beta"].isSelected);app.buttons["Alpha"].tap();XCTAssertFalse(app.buttons["Alpha"].isSelected)
  app.terminate();let rejected=launch();rejected.switches["Accept updates"].tap();open(rejected);rejected.buttons["Beta"].tap();XCTAssertFalse(rejected.buttons["Beta"].isSelected,"Parent rejection remains authoritative")
 }
 func testParentReplacementReorderAndDisabled() {
  let app=launch();app.buttons["Parent replacement"].tap();XCTAssertFalse(app.buttons["Remove Alpha"].exists);XCTAssertTrue(app.buttons["Remove Beta"].exists)
  app.buttons["Reverse options"].tap();XCTAssertTrue(app.buttons["Remove Beta"].isHittable)
  app.switches["Disable selection"].tap();XCTAssertFalse(app.buttons["Choose services"].isEnabled);XCTAssertFalse(app.buttons["Remove Beta"].isEnabled)
 }
 func testRTLDarkLargeTextNativeSemantics() {
  let app=launch(["--rtl","--dark","--large"]);let choose=app.buttons["Choose services"];XCTAssertTrue(choose.isHittable)
  XCTAssertLessThanOrEqual(choose.frame.maxX,app.frame.maxX);XCTAssertGreaterThanOrEqual(choose.frame.minX,app.frame.minX)
  open(app);XCTAssertTrue(app.buttons["Alpha"].isSelected);XCTAssertTrue(app.buttons["خدمة ABC 12"].exists)
  let title=app.buttons["Alpha"].staticTexts["Alpha"]
  XCTAssertGreaterThan(title.frame.height,20,"Native popover text must inherit accessibility Dynamic Type")
  XCTAssertGreaterThan(title.frame.midX,app.frame.midX,"Native options must inherit RTL leading alignment")
  capture(app,"rtl-dark-accessibility3")
 }
}
