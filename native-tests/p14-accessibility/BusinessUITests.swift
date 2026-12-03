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
        XCTAssertEqual(disabled.isEnabled, false, "Disabled control remains present; native enabled value must be false")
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
        XCTAssertEqual(control.elementType, .switch)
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
        control.tap(); XCTAssertEqual(control.isSelected, true, "Operated toggle remains present; native selected value must be true")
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
    func testGraphicalDatePickerNativeSelectionAndParentReplacement() {
        let app = launch("date"), picker = element(app, "datePicker")
        XCTAssertTrue(picker.exists); XCTAssertEqual(picker.elementType, .datePicker)
        XCTAssertEqual(picker.label, "Appointment date")
        let initial = app.buttons["Thursday, 15 January"], next = app.buttons["Friday, 16 January"]
        XCTAssertTrue(initial.exists); XCTAssertTrue(initial.isSelected)
        XCTAssertTrue(next.exists); XCTAssertFalse(next.isSelected)
        XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-01-15")
        next.tap()
        XCTAssertTrue(next.isSelected); XCTAssertFalse(initial.isSelected)
        XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-01-16", "Native day selection must update the caller binding without shifting the civil date")
        element(app, "replaceDate").tap()
        let replaced = app.buttons["Tuesday, 3 February"]
        XCTAssertTrue(replaced.waitForExistence(timeout: 3)); XCTAssertTrue(replaced.isSelected)
        XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-02-03")
        capture(app, "date-native-selection-parent-replacement")
    }
    func testCompactDatePickerValueAndNativePresentation() {
        let app = launch("date-compact"), picker = element(app, "datePicker")
        XCTAssertTrue(picker.exists); XCTAssertEqual(picker.elementType, .datePicker)
        XCTAssertTrue(app.staticTexts["Appointment date"].exists)
        let date = picker.buttons["Date Picker"]
        XCTAssertTrue(date.exists); XCTAssertEqual(value(date), "Jan 15, 2026")
        date.tap()
        XCTAssertTrue(app.buttons["Friday, 16 January"].waitForExistence(timeout: 3))
        app.buttons["Friday, 16 January"].tap()
        XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-01-16")
        capture(app, "compact-native-selection")
    }
    func testGraphicalDatePickerRTLDarkLargeContext() {
        let app = launch("date", extra: ["--rtl", "--dark", "--large"])
        let picker = element(app, "datePicker")
        XCTAssertTrue(picker.exists); XCTAssertEqual(picker.label, "Appointment date")
        XCTAssertTrue(app.buttons["Thursday, 15 January"].isSelected)
        XCTAssertGreaterThan(picker.frame.width, 0)
        XCTAssertGreaterThanOrEqual(picker.frame.minX, app.frame.minX)
        XCTAssertLessThanOrEqual(picker.frame.maxX, app.frame.maxX)
        capture(app, "date-rtl-dark-accessibility2")
    }
    func testP15ProgressFiniteCallerUpdates() {
        let app = launch("progress"), progress = element(app, "progress")
        XCTAssertTrue(progress.exists); XCTAssertEqual(progress.label, "Upload progress")
        XCTAssertEqual(value(progress), "25 percent")
        for amount in [0, 100, 25] {
            element(app, "setProgress" + String(amount)).tap()
            XCTAssertEqual(value(progress), String(amount) + " percent", "Known finite supplied progress must remain an exact native value")
            XCTAssertEqual(app.staticTexts["progressParent"].label, "Parent progress " + String(amount))
        }
        capture(app, "p15-progress-controlled-values")
    }
    func testP15DisclosureExpandedStateAndControlledInteraction() {
        let app = launch("disclosure"), control = element(app, "disclosureTrigger")
        XCTAssertTrue(control.exists); XCTAssertEqual(control.elementType, .button)
        XCTAssertEqual(control.label, "Supporting details")
        XCTAssertEqual(value(control), "Collapsed", "Existing native trigger must expose collapsed state, not an absent value")
        control.tap()
        XCTAssertEqual(value(control), "Expanded", "Working native expansion must expose its actual expanded state")
        XCTAssertEqual(app.staticTexts["disclosureParent"].label, "Parent expanded true")
        XCTAssertTrue(app.staticTexts["disclosedContent"].exists)
        element(app, "disclosureAccepts").tap()
        control.tap()
        XCTAssertEqual(value(control), "Expanded", "Rejected parent update must preserve supplied state")
        XCTAssertEqual(app.staticTexts["disclosureParent"].label, "Parent expanded true")
        element(app, "disclosureDisabled").tap()
        XCTAssertEqual(control.isEnabled, false)
        control.tap()
        XCTAssertEqual(value(control), "Expanded")
        XCTAssertEqual(app.staticTexts["disclosureParent"].label, "Parent expanded true")
        element(app, "disclosureDisabled").tap()
        element(app, "disclosureAccepts").tap()
        control.tap()
        XCTAssertEqual(value(control), "Collapsed")
        XCTAssertEqual(app.staticTexts["disclosureParent"].label, "Parent expanded false")
        capture(app, "p15-disclosure-controlled-roundtrip")
    }
    func testP15ChartFiniteCallerUpdates() {
        let app = launch("chart-finite")
        let north = app.otherElements["North Recorded"]
        let south = app.otherElements["South Recorded"]
        let zero = app.otherElements["Known zero Recorded"]
        XCTAssertTrue(north.exists); XCTAssertTrue(south.exists); XCTAssertTrue(zero.exists)
        XCTAssertEqual(value(north), "10"); XCTAssertEqual(value(south), "-3"); XCTAssertEqual(value(zero), "0")
        element(app, "replaceChart").tap()
        XCTAssertEqual(value(north), "7"); XCTAssertEqual(value(south), "-2"); XCTAssertEqual(value(zero), "0")
        capture(app, "p15-chart-finite-parent-updates")
    }
    func testP15PriorityRTLThemeDynamicTypeContext() {
        for scene in ["progress", "disclosure", "chart-finite"] {
            let app = launch(scene, extra: ["--rtl", "--dark", "--large", "--probe-context"])
            XCTAssertEqual(app.staticTexts["observedContext"].label, "Observed rtl dark accessibility2", "Actual descendant environment must match the requested native context")
            var measured: [String: Any] = ["scene": scene, "requestedContext": "RTL dark accessibility2", "systemReduceMotionChanged": false, "fixtureTransactionSuppressesAnimations": true]
            if scene == "progress" {
                let control = element(app, "progress")
                XCTAssertTrue(control.exists); XCTAssertEqual(control.label, "Upload progress")
                XCTAssertEqual(value(control), "25 percent")
                XCTAssertGreaterThanOrEqual(control.frame.minX, app.frame.minX)
                XCTAssertLessThanOrEqual(control.frame.maxX, app.frame.maxX)
                let text = app.staticTexts["progressParent"]
                XCTAssertGreaterThan(text.frame.height, 30, "A measured host text marker confirms that the large-type environment is active")
                measured["nativeValue"] = value(control)
                measured["hostTextHeight"] = text.frame.height
                measured["controlHeight"] = control.frame.height
            } else if scene == "disclosure" {
                let control = element(app, "disclosureTrigger")
                XCTAssertTrue(control.exists); XCTAssertEqual(value(control), "Collapsed")
                control.tap()
                XCTAssertEqual(value(control), "Expanded")
                XCTAssertEqual(app.staticTexts["disclosureParent"].label, "Parent expanded true")
                XCTAssertGreaterThanOrEqual(control.frame.minX, app.frame.minX)
                XCTAssertLessThanOrEqual(control.frame.maxX, app.frame.maxX)
                let text = app.staticTexts["disclosureParent"]
                XCTAssertGreaterThan(text.frame.height, 30)
                measured["nativeValue"] = value(control)
                measured["hostTextHeight"] = text.frame.height
                measured["controlHeight"] = control.frame.height
            } else {
                XCTAssertEqual(value(app.otherElements["North Recorded"]), "10")
                XCTAssertEqual(value(app.otherElements["South Recorded"]), "-3")
                XCTAssertEqual(value(app.otherElements["Known zero Recorded"]), "0")
                let control = element(app, "finiteChart")
                XCTAssertGreaterThanOrEqual(control.frame.minX, app.frame.minX)
                XCTAssertLessThanOrEqual(control.frame.maxX, app.frame.maxX)
                XCTAssertGreaterThan(app.staticTexts["fixtureScene"].frame.height, 30)
                measured["nativeValues"] = ["10", "-3", "0"]
                measured["hostTextHeight"] = app.staticTexts["fixtureScene"].frame.height
                measured["controlHeight"] = control.frame.height
            }
            let data = try! JSONSerialization.data(withJSONObject: measured, options: [.sortedKeys, .prettyPrinted])
            let record = XCTAttachment(data: data, uniformTypeIdentifier: "public.json")
            record.name = "p15-priority-context-" + scene + "-measurements"; record.lifetime = .keepAlways; add(record)
            capture(app, "p15-priority-context-" + scene)
            app.terminate()
        }
    }

}
