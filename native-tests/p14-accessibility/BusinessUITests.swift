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
    func testP15NativeDatePickerReferenceDiagnosis() {
        for renderer in ["native-string", "native-localized", "native-labelled", "kinetix"] {
            let app = launch("date-compact", extra: ["--renderer=" + renderer])
            let picker = app.datePickers["datePicker"]
            XCTAssertTrue(picker.exists); XCTAssertEqual(picker.elementType, .datePicker)
            let action = picker.buttons.firstMatch
            XCTAssertTrue(action.exists)
            XCTAssertEqual(value(action), "Jan 15, 2026")
            let record: [String: Any] = [
                "renderer": renderer,
                "containerRole": picker.elementType.rawValue,
                "containerLabel": picker.label,
                "actionRole": action.elementType.rawValue,
                "actionLabel": action.label,
                "actionValue": value(action),
                "visibleStaticTexts": app.staticTexts.allElementsBoundByIndex.map { $0.label },
                "executedAtBoundary": "real launched iOS XCUI, not AT speech"
            ]
            let json = try! JSONSerialization.data(withJSONObject: record, options: [.sortedKeys, .prettyPrinted])
            let a = XCTAttachment(data: json, uniformTypeIdentifier: "public.json")
            a.name = "p15-native-date-" + renderer + "-observations"; a.lifetime = .keepAlways; add(a)
            capture(app, "p15-native-date-" + renderer)
            action.tap()
            XCTAssertTrue(app.buttons["Friday, 16 January"].waitForExistence(timeout: 3))
            app.buttons["Friday, 16 January"].tap()
            XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-01-16")
            capture(app, "p15-native-date-" + renderer + "-selected")
            app.terminate()
        }
    }

    func dateRowTitle(_ app: XCUIApplication, _ picker: XCUIElement) -> String {
        let rowTexts = app.staticTexts.allElementsBoundByIndex.filter {
            $0.frame.maxY > picker.frame.minY && $0.frame.minY < picker.frame.maxY
        }
        XCTAssertEqual(rowTexts.count, 1, "The deterministic closed native field must expose exactly one generated title in its row")
        return rowTexts.first?.label ?? "<no generated date title>"
    }
    func testP15CompactNativeReferenceAndWrapperContract() {
        var referenceActionLabel: String?
        var referenceContainerLabel: String?
        for renderer in ["native-string", "native-localized", "kinetix"] {
            let app = launch("date-compact", extra: ["--renderer=" + renderer])
            let picker = app.datePickers["datePicker"]
            XCTAssertTrue(picker.exists); XCTAssertEqual(picker.elementType, .datePicker)
            let action = picker.buttons.firstMatch
            XCTAssertTrue(action.exists); XCTAssertEqual(action.elementType, .button)
            XCTAssertEqual(dateRowTitle(app, picker), "Appointment date", "The native-generated visible title must preserve the caller string; a wrong title is not an element-absence proof")
            XCTAssertEqual(value(action), "Jan 15, 2026")
            XCTAssertFalse(action.label.isEmpty)
            if renderer == "native-string" {
                referenceActionLabel = action.label
                referenceContainerLabel = picker.label
            } else {
                XCTAssertEqual(action.label, referenceActionLabel)
                XCTAssertEqual(picker.label, referenceContainerLabel)
            }
            element(app, "replaceDate").tap()
            XCTAssertEqual(value(action), "Feb 3, 2026", "Parent replacement must update the real native value")
            XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-02-03")
            action.tap()
            let next = app.buttons["Wednesday, 4 February"]
            XCTAssertTrue(next.waitForExistence(timeout: 3))
            next.tap()
            XCTAssertEqual(app.staticTexts["parentDate"].label, "Parent date 2026-02-04", "Native selection must reach the caller binding")
            capture(app, "p15-native-contract-" + renderer)
            app.terminate()
        }
    }
    func testP15NativeContainerLabelReference() {
        let native = launch("date-compact", extra: ["--renderer=native-string"])
        let baseline = native.datePickers["datePicker"].buttons.firstMatch.label
        native.terminate()
        let app = launch("date-compact", extra: ["--renderer=native-labelled"])
        let picker = app.datePickers["datePicker"], action = picker.buttons.firstMatch
        XCTAssertTrue(picker.exists); XCTAssertTrue(action.exists)
        XCTAssertEqual(picker.label, "Appointment date")
        XCTAssertEqual(action.label, baseline, "Container context and native leaf naming are distinct on the executed SDK")
        XCTAssertEqual(value(action), "Jan 15, 2026")
        capture(app, "p15-native-container-label-reference")
    }

}
