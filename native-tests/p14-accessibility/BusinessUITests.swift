import XCTest

final class BusinessUITests: XCTestCase {
    func launch(_ scene: String, extra: [String] = []) -> XCUIApplication {
        let app = XCUIApplication()
        app.launchArguments = ["--scene=" + scene] + extra
        app.launch()
        XCTAssertEqual(app.state, .runningForeground, "A real fixture app must launch before semantic assertions")
        XCTAssertTrue(app.staticTexts["fixtureScene"].waitForExistence(timeout: 5))
        XCTAssertEqual(app.staticTexts["fixtureScene"].label, "Scene: " + scene)
        return app
    }
    func element(_ app: XCUIApplication, _ id: String) -> XCUIElement {
        app.descendants(matching: .any).matching(identifier: id).firstMatch
    }
    func capture(_ app: XCUIApplication, _ name: String) {
        let tree = XCTAttachment(string: app.debugDescription)
        tree.name = name + "-native-tree"; tree.lifetime = .keepAlways; add(tree)
        let image = XCTAttachment(screenshot: app.screenshot())
        image.name = name; image.lifetime = .keepAlways; add(image)
    }
    func value(_ e: XCUIElement) -> String {
        (e.value as? String) ?? (e.value as? NSNumber)?.stringValue ?? "<nil>"
    }
    func testButtonLabelRoleActionAndDisabled() {
        let app = launch("button")
        let enabled = element(app, "enabledButton"), disabled = element(app, "disabledButton")
        XCTAssertTrue(enabled.exists)
        XCTAssertEqual(enabled.elementType, .button)
        XCTAssertEqual(enabled.label, "Save record", "Wrong accessible label must fail while the same identified control still exists")
        XCTAssertTrue(enabled.isEnabled)
        XCTAssertTrue(disabled.exists)
        XCTAssertEqual(disabled.elementType, .button)
        XCTAssertEqual(disabled.label, "Delete record")
        XCTAssertFalse(disabled.isEnabled)
        enabled.tap()
        XCTAssertEqual(app.staticTexts["actionCount"].label, "Action count 1")
        disabled.tap()
        XCTAssertEqual(app.staticTexts["actionCount"].label, "Action count 1", "Disabled action must refuse the mutation")
        capture(app, "button-enabled-disabled")
    }
    func testCheckboxBothDirections() {
        let app = launch("checkbox"), control = element(app, "checkbox")
        XCTAssertTrue(control.exists); XCTAssertEqual(control.elementType, .button)
        XCTAssertEqual(control.label, "Accept terms")
        XCTAssertEqual(value(control), "Unchecked")
        XCTAssertFalse(control.isSelected)
        control.tap()
        XCTAssertEqual(value(control), "Checked", "Checked glyph/model must expose Checked through the launched native client")
        XCTAssertTrue(control.isSelected)
        XCTAssertEqual(app.staticTexts["parentState"].label, "Parent checked true")
        control.tap()
        XCTAssertEqual(value(control), "Unchecked")
        XCTAssertFalse(control.isSelected)
        XCTAssertEqual(app.staticTexts["parentState"].label, "Parent checked false")
        capture(app, "checkbox-roundtrip")
    }
    func testMixedCheckboxIsNeitherCheckedNorSelected() {
        let app = launch("mixed"), control = element(app, "checkbox")
        XCTAssertTrue(control.exists); XCTAssertEqual(control.elementType, .button)
        XCTAssertEqual(control.label, "Accept terms")
        XCTAssertEqual(value(control), "Mixed", "Wrong mixed value must fail with the identified control still present")
        XCTAssertFalse(control.isSelected, "Mixed must not be represented as fully selected")
        capture(app, "checkbox-mixed")
    }
    func testSwitchBothDirections() {
        let app = launch("switch"), control = element(app, "switch")
        XCTAssertTrue(control.exists)
        XCTAssertEqual(control.label, "Notifications")
        XCTAssertEqual(value(control), "Off")
        control.tap()
        XCTAssertEqual(value(control), "On")
        XCTAssertEqual(app.staticTexts["parentState"].label, "Parent switched true")
        control.tap()
        XCTAssertEqual(value(control), "Off")
        XCTAssertEqual(app.staticTexts["parentState"].label, "Parent switched false")
        capture(app, "switch-roundtrip")
    }
    func testToggleBothDirections() {
        let app = launch("toggle"), control = element(app, "toggle")
        XCTAssertTrue(control.exists); XCTAssertEqual(control.elementType, .button)
        XCTAssertEqual(control.label, "Pin record")
        XCTAssertFalse(control.isSelected)
        control.tap(); XCTAssertTrue(control.isSelected)
        XCTAssertEqual(app.staticTexts["parentState"].label, "Parent pressed true")
        control.tap(); XCTAssertFalse(control.isSelected)
        XCTAssertEqual(app.staticTexts["parentState"].label, "Parent pressed false")
        capture(app, "toggle-roundtrip")
    }
    func testTabsSelectedAndUnselectedRemainOperable() {
        let app = launch("tabs"), overview = element(app, "overviewTab"), history = element(app, "historyTab")
        XCTAssertTrue(overview.exists); XCTAssertTrue(history.exists)
        XCTAssertEqual(overview.elementType, .button); XCTAssertEqual(history.elementType, .button)
        XCTAssertEqual(overview.label, "Overview"); XCTAssertEqual(history.label, "History")
        XCTAssertTrue(overview.isSelected); XCTAssertFalse(history.isSelected)
        overview.tap(); XCTAssertEqual(app.staticTexts["selectedPanel"].label, "Panel Overview")
        history.tap()
        XCTAssertFalse(overview.isSelected); XCTAssertTrue(history.isSelected)
        XCTAssertEqual(app.staticTexts["selectedPanel"].label, "Panel History")
        history.tap(); XCTAssertEqual(app.staticTexts["selectedPanel"].label, "Panel History")
        overview.tap(); XCTAssertTrue(overview.isSelected)
        XCTAssertEqual(app.staticTexts["selectedPanel"].label, "Panel Overview")
        capture(app, "tabs-roundtrip")
    }
    func testDatePickerDiagnostic() {
        for scene in ["date", "date-compact"] {
            let app = launch(scene)
            XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-01-15")
            capture(app, scene + "-initial")
            element(app, "replaceDate").tap()
            XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-02-03")
            capture(app, scene + "-parent-replacement")
            app.terminate()
        }
    }
}
