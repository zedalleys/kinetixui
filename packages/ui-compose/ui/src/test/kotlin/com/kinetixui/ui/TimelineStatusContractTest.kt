package com.kinetixui.ui
import org.junit.Assert.*
import org.junit.Test
class TimelineStatusContractTest {
 @Test fun legacyJvmDescriptorStaysAvailable() {
  val methods=Class.forName("com.kinetixui.ui.TimelineKt").declaredMethods
  assertTrue(methods.any{it.name=="KinetixTimeline"&&it.parameterTypes.size==6})
  assertTrue(KinetixTimelineItem::class.java.constructors.any{it.parameterTypes.size==3})
  assertTrue(KinetixTimelineItem::class.java.declaredMethods.any{it.name=="copy"&&it.parameterTypes.size==3})
 }
 @Test fun statusWordsAndLegacyItemStayAvailable() {
  assertEquals("Legacy", KinetixTimelineItem("Legacy").title)
  assertEquals("Completed",KinetixTimelineStatus.Complete.label)
  assertEquals("Current",KinetixTimelineStatus.Current.label)
  assertEquals("Failed",KinetixTimelineStatus.Error.label)
  assertEquals("Skipped",KinetixTimelineStatus.Skipped.label)
  assertNotEquals(KinetixTimelineStatus.Pending.glyph,KinetixTimelineStatus.Complete.glyph)
 }
}
