package com.kinetixui.ui

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import com.kinetixui.ui.iot.*
import org.junit.Assert.assertEquals
import org.junit.Assert.assertThrows
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

class P13DeviceBatteryValueTest {
    @Test fun endpoints_and_supplied_fractions_are_valid_without_rounding() {
        for (v in listOf(0.0, -0.0, 100.0, 23.456789, Double.MIN_VALUE)) assertEquals(KinetixBatteryValidity.Valid, classifyDeviceBatteryValue(v))
        assertEquals("0", formatDeviceBatteryPercent(0.0))
        assertEquals("100", formatDeviceBatteryPercent(100.0))
        assertEquals("23.456789", formatDeviceBatteryPercent(23.456789))
        assertEquals(Double.MIN_VALUE, formatDeviceBatteryPercent(Double.MIN_VALUE).toDouble(), 0.0)
    }
    @Test fun out_of_range_is_invalid_without_tolerance() {
        for (v in listOf(-1.0, -Double.MIN_VALUE, -0.0000001, 100.0000001, 101.0)) assertEquals("out-of-range supplied value $v", KinetixBatteryValidity.Invalid, classifyDeviceBatteryValue(v))
    }
    @Test fun non_finite_is_invalid_not_unknown() {
        for (v in listOf(Double.NaN, Double.POSITIVE_INFINITY, Double.NEGATIVE_INFINITY)) assertEquals("non-finite supplied value $v", KinetixBatteryValidity.Invalid, classifyDeviceBatteryValue(v))
    }
    @Test fun missing_value_is_unknown_not_a_zero_measurement() {
        assertEquals(KinetixBatteryValidity.Unknown, classifyDeviceBatteryValue(null))
    }
    @Test fun formatter_refuses_invalid_values_instead_of_fabricating_percent() {
        for (v in listOf(-1.0, 101.0, Double.NaN)) assertThrows(IllegalArgumentException::class.java) { formatDeviceBatteryPercent(v) }
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class P13DeviceBatterySemanticsTest {
    @get:Rule val rule = createComposeRule()
    @Test fun known_zero_and_unknown_are_distinct() {
        val value = mutableStateOf<Double?>(0.0)
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(value.value) } }
        rule.onNodeWithContentDescription("Battery 0 percent").assertExists()
        rule.runOnIdle { value.value = null }
        rule.onNodeWithContentDescription("Battery level unknown").assertExists()
        rule.onNodeWithContentDescription("Battery 0 percent").assertDoesNotExist()
    }
    @Test fun invalid_report_never_becomes_full_or_empty_battery() {
        val value = mutableStateOf<Double?>(100.0000001)
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(value.value) } }
        rule.onNodeWithContentDescription("Battery reading invalid").assertExists()
        rule.runOnIdle { value.value = Double.NaN }
        rule.onNodeWithContentDescription("Battery reading invalid").assertExists()
        rule.onNodeWithContentDescription("Battery 100 percent").assertDoesNotExist()
    }
    @Test fun full_supplied_fraction_is_accessible_once() {
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(23.456789) } }
        rule.onNodeWithContentDescription("Battery 23.456789 percent").assertExists()
        rule.onAllNodesWithText("23.456789%", useUnmergedTree = true).assertCountEquals(0)
    }
    @Test fun charging_and_freshness_remain_independent_supplied_facts() {
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(100.0, charging = KinetixBatteryCharging.Unknown, freshness = KinetixBatteryFreshness.Stale) } }
        rule.onNodeWithContentDescription("Battery 100 percent, Charging unknown, stale reading").assertExists()
        rule.onNodeWithContentDescription("offline", substring = true).assertDoesNotExist()
    }
    @Test fun unsupported_wins_without_inventing_a_zero_measurement() {
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(0.0, support = KinetixBatterySupport.Unsupported, charging = KinetixBatteryCharging.Charging) } }
        rule.onNodeWithContentDescription("No battery").assertExists()
        rule.onNodeWithContentDescription("Charging", substring = true).assertDoesNotExist()
    }
    @Test fun readings_are_not_live_announcements_and_do_not_steal_focus() {
        val value = mutableStateOf<Double?>(50.0)
        rule.setContent { KinetixTheme(darkTheme = false) { androidx.compose.foundation.layout.Column { KinetixButton(onClick = {}) { androidx.compose.material3.Text("External action") }; KinetixDeviceBattery(value.value) } } }
        rule.onNodeWithText("External action").performSemanticsAction(SemanticsActions.RequestFocus) { it() }
        for (v in listOf(Double.NaN, null, 0.0, 100.0000001, 42.123456789)) rule.runOnIdle { value.value = v }
        rule.onNodeWithText("External action").assertIsFocused()
        rule.onNodeWithContentDescription("Battery 42.123456789 percent").assert(SemanticsMatcher.keyNotDefined(SemanticsProperties.LiveRegion))
    }
    @Test fun rtl_dark_large_text_and_localized_label_preserve_full_value() {
        rule.setContent { CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl, LocalDensity provides Density(1f, 2f)) { KinetixTheme(darkTheme = true) { KinetixDeviceBattery(23.456789, accessibleLabel = "بطارية 23.456789 بالمئة") } } }
        rule.onNodeWithContentDescription("بطارية 23.456789 بالمئة").assertExists()
    }
    @Test fun blank_localized_label_falls_back_to_truthful_generated_value() {
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(null, accessibleLabel = "   ") } }
        rule.onNodeWithContentDescription("Battery level unknown").assertExists()
    }
    @Test fun explicit_charging_true_false_and_unknown_are_not_inferred_from_full() {
        val state = mutableStateOf(KinetixBatteryCharging.NotReported)
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(100.0, charging = state.value) } }
        rule.onNodeWithContentDescription("Battery 100 percent").assertExists()
        rule.runOnIdle { state.value = KinetixBatteryCharging.Charging }
        rule.onNodeWithContentDescription("Battery 100 percent, Charging").assertExists()
        rule.runOnIdle { state.value = KinetixBatteryCharging.NotCharging }
        rule.onNodeWithContentDescription("Battery 100 percent, Not charging").assertExists()
        rule.runOnIdle { state.value = KinetixBatteryCharging.Unknown }
        rule.onNodeWithContentDescription("Battery 100 percent, Charging unknown").assertExists()
    }
    @Test fun support_unknown_and_read_only_remain_supplied_presentation_facts() {
        val support = mutableStateOf(KinetixBatterySupport.Unknown)
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(42.0, support = support.value) } }
        rule.onNodeWithContentDescription("Battery 42 percent, Support unknown").assertExists()
        rule.runOnIdle { support.value = KinetixBatterySupport.ReadOnly }
        rule.onNodeWithContentDescription("Battery 42 percent").assertExists()
    }
    @Test fun stale_missing_observation_is_not_zero_or_offline() {
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixDeviceBattery(null, freshness = KinetixBatteryFreshness.Stale) } }
        rule.onNodeWithContentDescription("Battery level unknown, last reading is stale").assertExists()
        rule.onNodeWithContentDescription("offline", substring = true).assertDoesNotExist()
    }

}
