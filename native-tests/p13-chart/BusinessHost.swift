import SwiftUI
import KinetixUI
@main struct BusinessHost: App {
 var body: some Scene { WindowGroup { KinetixTheme { ChartFixture() }.preferredColorScheme(ProcessInfo.processInfo.arguments.contains("--dark") ? .dark:.light) } }
}
struct ChartFixture: View {
 @State private var scenario: String = ProcessInfo.processInfo.arguments.first(where:{$0.hasPrefix("--data=")})?.replacingOccurrences(of:"--data=",with:"") ?? "finite"
 @State private var kind: KinetixChartKind = .bar
 private var points: [KinetixChartPoint] {
  switch scenario {
  case "zero":return [KinetixChartPoint(label:"Known zero",value:0,series:"Recorded")]
  case "empty":return []
  case "nan":return [KinetixChartPoint(label:"Invalid observation",value:.nan,series:"Recorded")]
  case "infinity":return [KinetixChartPoint(label:"Invalid observation",value:.infinity,series:"Recorded")]
  case "minus-infinity":return [KinetixChartPoint(label:"Invalid observation",value:-Double.infinity,series:"Recorded")]
  case "mixed":return [KinetixChartPoint(label:"Finite observation",value:12,series:"Recorded"),KinetixChartPoint(label:"Invalid observation",value:.nan,series:"Recorded")]
  default:return [KinetixChartPoint(label:"North",value:10,series:"Recorded"),KinetixChartPoint(label:"South",value:-3,series:"Recorded")]
  }
 }
 var body: some View {
  ScrollView { VStack(alignment:.leading,spacing:16) {
   Text("Synthetic chart observations").font(.headline)
   Text("Dataset scenario: " + scenario).accessibilityIdentifier("scenario")
   KinetixChart(points,kind:kind,showLegend:true).frame(height:240).accessibilityIdentifier("chart-visual")
   HStack {Button("Valid input"){scenario="finite"};Button("Empty input"){scenario="empty"};Button("Invalid input"){scenario="nan"}}
   HStack {Button("Bar kind"){kind = .bar};Button("Line kind"){kind = .line};Button("Area kind"){kind = .area}}
   Button("Known zero input"){scenario="zero"}
   Text("Fixture supplies observations; no data fetching or business calculation.")
  }.padding() }
  .environment(\.layoutDirection,ProcessInfo.processInfo.arguments.contains("--rtl") ? .rightToLeft:.leftToRight)
  .dynamicTypeSize(ProcessInfo.processInfo.arguments.contains("--large") ? .accessibility3:.large)
 }
}
