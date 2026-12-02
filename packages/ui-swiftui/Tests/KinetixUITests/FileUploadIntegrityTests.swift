import XCTest
@testable import KinetixUI
final class FileUploadIntegrityTests:XCTestCase {
 func testSuppliedIdentitySurvivesReconstruction() {
  let id=UUID();let a=KinetixFileItem(id:id,name:"same.txt",status:.pending);let b=KinetixFileItem(id:id,name:"same.txt",status:.done)
  XCTAssertEqual(a.id,b.id);XCTAssertEqual(b.name,"same.txt")
 }
 func testDuplicateFilenamesHaveIndependentProductIdentity() {
  let a=KinetixFileItem(id:UUID(),name:"same.txt");let b=KinetixFileItem(id:UUID(),name:"same.txt")
  XCTAssertNotEqual(a.id,b.id)
 }
 func testExistingInitializerRetainsUniqueDefaults() {XCTAssertNotEqual(KinetixFileItem(name:"x").id,KinetixFileItem(name:"x").id)}
 func testStatusWordsAndLocalizedValues() {
  XCTAssertEqual(KinetixFileStatus.done.label(overrides:[:]),"Uploaded");XCTAssertEqual(KinetixFileStatus.error.label(overrides:[:]),"Failed")
  XCTAssertEqual(KinetixFileStatus.done.label(overrides:[.done:"  تم الرفع  "]),"  تم الرفع  ");XCTAssertEqual(KinetixFileStatus.done.label(overrides:[.done:""]),"Uploaded")
 }
}
