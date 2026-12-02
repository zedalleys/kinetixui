import XCTest
final class BusinessUITests: XCTestCase {
 func testSelectedOptionSemanticState() {
  let app=XCUIApplication();app.launch()
  app.buttons.element(boundBy:0).tap()
  let options=app.buttons.matching(NSPredicate(format:"label CONTAINS %@","Alpha"))
  XCTAssertGreaterThan(options.count,0)
  let option=options.element(boundBy:options.count-1)
  let tree=XCTAttachment(string:app.debugDescription);tree.name="native-selected-state-tree";tree.lifetime = .keepAlways;add(tree)
  XCTAssertTrue(option.isSelected,"Selected option must expose native selected state, not only a tick glyph")
 }
}
