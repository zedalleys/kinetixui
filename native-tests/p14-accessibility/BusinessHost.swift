import SwiftUI
import KinetixUI

@main struct BusinessHost: App {
    var body: some Scene { WindowGroup { Fixture() } }
}
struct Fixture: View {
    private let args = ProcessInfo.processInfo.arguments
    @State private var checked = false
    @State private var switched = false
    @State private var pressed = false
    @State private var selectedTab = "Overview"
    @State private var count = 0
    @State private var progress = 25.0
    @State private var disclosureExpanded = false
    @State private var disclosureAccepts = true
    @State private var disclosureDisabled = false
    @State private var chartReplaced = false
    @State private var selection = Date(timeIntervalSince1970: 1768478400) // 2026-01-15 12:00 UTC
    private var scene: String { args.first(where: {$0.hasPrefix("--scene=")})?.dropFirst(8).description ?? "button" }
    private var isRTL: Bool { args.contains("--rtl") }
    private var dark: Bool { args.contains("--dark") }
    private var large: Bool { args.contains("--large") }
    private var calendar: Calendar {
        var c = Calendar(identifier: .gregorian)
        c.timeZone = TimeZone(secondsFromGMT: 0)!
        return c
    }
    private var dateText: String {
        let c = calendar.dateComponents([.year,.month,.day], from: selection)
        return String(format: "%04d-%02d-%02d", c.year!, c.month!, c.day!)
    }
    var body: some View {
        KinetixTheme {
            ScrollView {
                VStack(alignment: .leading, spacing: 24) {
                    Text("KinetixUI native accessibility fixture").font(.headline)
                    Text("Scene: \(scene)").accessibilityIdentifier("fixtureScene")
                    if args.contains("--probe-context") { NativeContextObservation() }
                    fixture
                }.padding(24).frame(maxWidth: .infinity, alignment: .leading)
            }
        }
        .preferredColorScheme(dark ? .dark : .light)
        .environment(\.layoutDirection, isRTL ? .rightToLeft : .leftToRight)
        .environment(\.dynamicTypeSize, large ? .accessibility2 : .large)
        .transaction { $0.animation = nil; $0.disablesAnimations = true }
        .environment(\.locale, Locale(identifier: "en_US"))
        .environment(\.calendar, calendar)
        .environment(\.timeZone, TimeZone(secondsFromGMT: 0)!)
    }
    @ViewBuilder private var fixture: some View {
        switch scene {
        case "button":
            KinetixButton(action: { count += 1 }) { Text("Save record") }
                .accessibilityIdentifier("enabledButton")
            KinetixButton(action: { count += 100 }) { Text("Delete record") }
                .disabled(true).accessibilityIdentifier("disabledButton")
            Text("Action count \(count)").accessibilityIdentifier("actionCount")
        case "checkbox", "mixed":
            KinetixCheckbox(isOn: $checked, indeterminate: scene == "mixed")
                .accessibilityLabel("Accept terms")
                .accessibilityIdentifier("checkbox")
            Text("Parent checked \(checked ? "true" : "false")").accessibilityIdentifier("parentState")
        case "switch":
            KinetixSwitch(isOn: $switched)
                .accessibilityLabel("Notifications")
                .accessibilityIdentifier("switch")
            Text("Parent switched \(switched ? "true" : "false")").accessibilityIdentifier("parentState")
        case "toggle":
            KinetixToggle(isOn: $pressed) { Text("Pin record") }
                .accessibilityIdentifier("toggle")
            Text("Parent pressed \(pressed ? "true" : "false")").accessibilityIdentifier("parentState")
        case "tabs":
            KinetixTabsList {
                KinetixTabsTrigger("Overview", isSelected: selectedTab == "Overview", action: { selectedTab = "Overview" })
                    .accessibilityIdentifier("overviewTab")
                KinetixTabsTrigger("History", isSelected: selectedTab == "History", action: { selectedTab = "History" })
                    .accessibilityIdentifier("historyTab")
            }
            KinetixTabsContent { Text("Panel \(selectedTab)").accessibilityIdentifier("selectedPanel") }
        case "progress":
            KinetixProgress(value: progress)
                .accessibilityLabel("Upload progress").accessibilityIdentifier("progress")
            Text("Parent progress \(Int(progress))").accessibilityIdentifier("progressParent")
            ForEach([0, 25, 100], id: \.self) { amount in
                KinetixButton(action: { progress = Double(amount) }) { Text("Set progress \(amount)") }
                    .accessibilityIdentifier("setProgress\(amount)")
            }
        case "disclosure":
            KinetixAccordion {
                KinetixAccordionItem {
                    KinetixAccordionTrigger("Supporting details", isExpanded: disclosureExpanded, action: {
                        if disclosureAccepts { disclosureExpanded.toggle() }
                    })
                    .disabled(disclosureDisabled)
                    .accessibilityIdentifier("disclosureTrigger")
                    KinetixAccordionContent(isExpanded: disclosureExpanded) {
                        Text("Synthetic supporting details").accessibilityIdentifier("disclosedContent")
                    }
                }
            }
            Text("Parent expanded \(disclosureExpanded ? "true" : "false")").accessibilityIdentifier("disclosureParent")
            Toggle("Accept disclosure changes", isOn: $disclosureAccepts).accessibilityIdentifier("disclosureAccepts")
            Toggle("Disable disclosure", isOn: $disclosureDisabled).accessibilityIdentifier("disclosureDisabled")
        case "chart-finite":
            KinetixChart([
                KinetixChartPoint(label: "North", value: chartReplaced ? 7 : 10, series: "Recorded"),
                KinetixChartPoint(label: "South", value: chartReplaced ? -2 : -3, series: "Recorded"),
                KinetixChartPoint(label: "Known zero", value: 0, series: "Recorded")
            ])
            .frame(height: 240).accessibilityIdentifier("finiteChart")
            KinetixButton(action: { chartReplaced = true }) { Text("Replace finite observations") }
                .accessibilityIdentifier("replaceChart")
        case "date", "date-compact":
            KinetixDatePicker("Appointment date", selection: $selection, style: scene == "date" ? .graphical : .compact)
                .accessibilityIdentifier("datePicker")
            Text("Parent date \(dateText)").accessibilityIdentifier("parentDate")
            KinetixButton(action: { selection = calendar.date(from: DateComponents(year: 2026, month: 2, day: 3, hour: 12))! }) {
                Text("Parent replaces date")
            }.accessibilityIdentifier("replaceDate")
        default: Text("Unknown fixture")
        }
    }
}

private struct NativeContextObservation: View {
    @Environment(\.layoutDirection) private var direction
    @Environment(\.colorScheme) private var scheme
    @Environment(\.dynamicTypeSize) private var size
    var body: some View {
        let directionWord = direction == .rightToLeft ? "rtl" : "ltr"
        let schemeWord = scheme == .dark ? "dark" : "light"
        Text("Observed " + directionWord + " " + schemeWord + " " + String(describing: size))
            .font(.system(size: 10))
            .accessibilityIdentifier("observedContext")
    }
}
