import XCTest
final class BusinessUITests: XCTestCase {
 func launch(_ data:String) -> XCUIApplication {let app=XCUIApplication();app.launchArguments=["--data="+data];app.launch();return app}
 func capture(_ app:XCUIApplication,_ name:String){let t=XCTAttachment(string:app.debugDescription);t.name=name+"-native-tree";t.lifetime = .keepAlways;add(t);let i=XCTAttachment(screenshot:app.screenshot());i.name=name;i.lifetime = .keepAlways;add(i)}
 func testNativeFiniteAndZeroObservationAudit(){for data in ["finite","zero"]{let app=launch(data);capture(app,"baseline-"+data);XCTAssertEqual(app.state,.runningForeground);app.terminate()}}
 func testNativeEmptyObservationAudit(){let app=launch("empty");capture(app,"baseline-empty");XCTAssertEqual(app.state,.runningForeground)}
 func testNativeNonfiniteObservationAudit(){for data in ["nan","infinity","minus-infinity","mixed"]{let app=launch(data);capture(app,"baseline-"+data);XCTAssertEqual(app.state,.runningForeground);app.terminate()}}
}
