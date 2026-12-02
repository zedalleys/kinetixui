import SwiftUI
import KinetixUI
@main struct BusinessHost:App {var body:some Scene {WindowGroup{KinetixTheme{MessageFixture()}.preferredColorScheme(ProcessInfo.processInfo.arguments.contains("--dark") ? .dark:.light)}}}
struct MessageFixture:View {
 @State private var reversed=false
 @State private var revision=0
 @State private var delivery:KinetixMessageStatus = .read
 var body:some View {
  ScrollView { VStack(alignment:.leading,spacing:16) {
   Text("Synthetic conversation").font(.headline)
   KinetixMessageBubble("Sent example",variant:.sent,timestamp:"09:00 supplied",status:.sent){EmptyView()}
   KinetixMessageBubble("Delivered example",variant:.sent,timestamp:"09:01 supplied",status:.delivered){EmptyView()}
   KinetixMessageBubble("Read example مرحباً REF-21",variant:.sent,timestamp:ProcessInfo.processInfo.arguments.contains("--long") ? "Supplied administrative timestamp 2026-12-02T09:15:00+03:00":"09:02 supplied",status:delivery,statusLabels:ProcessInfo.processInfo.arguments.contains("--arabic") ? [.read:"مقروء",.delivered:"تم التسليم",.sent:"مرسل"]:[:]){EmptyView()}
   KinetixMessageBubble("Received multiline\nالعربية Latin-ID-204 synthetic message",variant:.received,timestamp:"09:03 supplied",status:.read){EmptyView()}
   Button("Toggle delivery"){delivery = delivery == .read ? .delivered:.read}
   Button("Update unrelated"){revision+=1}
   Text("Revision: \(revision)").accessibilityIdentifier("revision")
  }.padding() }
  .environment(\.layoutDirection,ProcessInfo.processInfo.arguments.contains("--rtl") ? .rightToLeft:.leftToRight)
  .dynamicTypeSize(ProcessInfo.processInfo.arguments.contains("--large") ? .accessibility3:.large)
  .preferredColorScheme(ProcessInfo.processInfo.arguments.contains("--dark") ? .dark:.light)
 }
}
