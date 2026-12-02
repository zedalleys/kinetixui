import SwiftUI
import KinetixUI
@main struct BusinessHost: App { var body: some Scene { WindowGroup { KinetixTheme { FileFixture() }.preferredColorScheme(ProcessInfo.processInfo.arguments.contains("--dark") ? .dark:.light) } } }
struct FileFixture: View {
 @State private var files = [KinetixFileItem(name: "same.txt", status: .done, detail: "Record A"), KinetixFileItem(name: "same.txt", status: .error, detail: "Record B")]
 @State private var browses=0
 @State private var removed="none"
 @State private var accepts=false
 var body: some View {
  ScrollView { VStack(alignment:.leading,spacing:12) {
   Text("Synthetic file records").font(.headline)
   KinetixFileUpload(files:files,prompt:"Choose synthetic files",onBrowse:{browses+=1},onRemove:{file in removed=file.detail ?? "unknown";if accepts {files.removeAll{$0.id==file.id}}})
   Text("Browse intents: \(browses)").accessibilityIdentifier("browse-count")
   Text("Removed intent: \(removed)").accessibilityIdentifier("remove-intent")
   Toggle("Accept removal",isOn:$accepts)
   Button("Reverse records"){files.reverse()}
   Button("Rebuild records"){files=files.map{KinetixFileItem(id:$0.id,name:$0.name,status:$0.status,detail:$0.detail)}}
   Button("Add unrelated"){files.append(KinetixFileItem(name:"other.txt",detail:"Record C"))}
   TextField("External field",text:.constant("Synthetic value"))
  }.padding() }
  .environment(\.layoutDirection,ProcessInfo.processInfo.arguments.contains("--rtl") ? .rightToLeft:.leftToRight)
  .dynamicTypeSize(ProcessInfo.processInfo.arguments.contains("--large") ? .accessibility3:.large)
  .preferredColorScheme(ProcessInfo.processInfo.arguments.contains("--dark") ? .dark:.light)
 }
}
