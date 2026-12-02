import SwiftUI
import KinetixUI
@main struct BusinessHost: App {
 var body: some Scene { WindowGroup { KinetixTheme { MultiFixture() }.preferredColorScheme(ProcessInfo.processInfo.arguments.contains("--dark") ? .dark:.light) } }
}
struct MultiFixture: View {
 @State private var selected: Set<String> = ["alpha"]
 @State private var accepts = true
 @State private var disabled = false
 @State private var intent = "none"
 @State private var reversed = false
 private var options: [KinetixMultiSelectOption] {
  let values = [KinetixMultiSelectOption(value:"alpha",label:"Alpha"),KinetixMultiSelectOption(value:"beta",label:"Beta"),KinetixMultiSelectOption(value:"arabic",label:"خدمة ABC 12")]
  return reversed ? values.reversed():values
 }
 var body: some View {
  ScrollView { VStack(alignment:.leading,spacing:16) {
   Text("Synthetic service selection").font(.headline)
   KinetixMultiSelect(options:options, selected:Binding(get:{selected},set:{next in intent=next.sorted().joined(separator:",");if accepts {selected=next}}),placeholder:"Choose services")
    .disabled(disabled)
   Text("Accepted: " + selected.sorted().joined(separator:",")).accessibilityIdentifier("accepted")
   Text("Intent: " + intent).accessibilityIdentifier("intent")
   Toggle("Accept updates",isOn:$accepts)
   Toggle("Disable selection",isOn:$disabled)
   Button("Reverse options"){reversed.toggle()}
   Button("Parent replacement"){selected=["beta"]}
   TextField("External field",text:.constant("Synthetic"))
  }.padding() }
  .environment(\.layoutDirection,ProcessInfo.processInfo.arguments.contains("--rtl") ? .rightToLeft:.leftToRight)
  .dynamicTypeSize(ProcessInfo.processInfo.arguments.contains("--large") ? .accessibility3:.large)
 }
}
