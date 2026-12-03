package com.kinetixui.ui

import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import com.kinetixui.ui.iot.*
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

class P14DeviceConnectionValueTest {
 @Test fun missing_and_unrecognized_are_unknown_never_offline() { for(v in listOf(null,"","connected","idle")) assertEquals("supplied:$v",KinetixConnectivityState.Unknown,normalizeDeviceConnectivity(v)) }
 @Test fun spelling_folds_without_guessing_aliases() { for(v in listOf("ONLINE","Online"," online ")) assertEquals(KinetixConnectivityState.Online,normalizeDeviceConnectivity(v)); assertEquals(KinetixConnectivityState.Unknown,normalizeDeviceConnectivity("connected")) }
 @Test fun six_exact_states_have_distinct_words() { val states=listOf("online","offline","unreachable","stale","connecting","unknown"); assertEquals(6,states.map{normalizeDeviceConnectivity(it)}.toSet().size);assertEquals(6,states.map{describeDeviceConnectivity(normalizeDeviceConnectivity(it))}.toSet().size) }
 @Test fun stale_is_not_offline_and_connecting_is_not_online() { assertEquals("Data is out of date",describeDeviceConnectivity(normalizeDeviceConnectivity("stale")));assertEquals("Connecting",describeDeviceConnectivity(normalizeDeviceConnectivity("connecting"))) }
}
@RunWith(RobolectricTestRunner::class) @Config(sdk=[34])
class P14DeviceConnectionSemanticsTest {
 @get:Rule val rule=createComposeRule()
 @Test fun missing_remains_unknown() { rule.setContent{KinetixTheme{KinetixDeviceConnection(null)}};rule.onNodeWithContentDescription("Connection unknown").assertExists();rule.onNodeWithContentDescription("Offline").assertDoesNotExist() }
 @Test fun caller_replacement_reorders_observations_without_inference() { val value=mutableStateOf<String?>("online");rule.setContent{KinetixTheme{KinetixDeviceConnection(value.value)}};for(pair in listOf("online" to "Online","stale" to "Data is out of date","connecting" to "Connecting","offline" to "Offline","unreachable" to "Unreachable","bad" to "Connection unknown")){rule.runOnIdle{value.value=pair.first};rule.onNodeWithContentDescription(pair.second).assertExists()} }
 @Test fun transport_exact_display_and_sentence() { rule.setContent{KinetixTheme{KinetixDeviceConnection("online",transportLabel="  Thread via Hall hub  ")}};rule.onNodeWithContentDescription("Online, Thread via Hall hub").assertExists() }
 @Test fun words_are_not_duplicate_spoken_children() { rule.setContent{KinetixTheme{KinetixDeviceConnection("stale")}};rule.onAllNodesWithText("Data is out of date",useUnmergedTree=true).assertCountEquals(0);rule.onNodeWithContentDescription("Data is out of date").assertExists() }
 @Test fun blank_labels_do_not_suppress_unknown_or_color_only_state() { rule.setContent{KinetixTheme{KinetixDeviceConnection(null,labels=KinetixDeviceConnectionLabels(unknown=" "),accessibleLabel=" ")}};rule.onNodeWithContentDescription("Connection unknown").assertExists() }
 @Test fun caller_localized_sentence_and_rtl_dark_large_type() { rule.setContent{CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl,LocalDensity provides Density(1f,2f)){KinetixTheme(darkTheme=true){KinetixDeviceConnection("connecting",transportLabel="بوابة Hub-A",labels=KinetixDeviceConnectionLabels(connecting="جار الاتصال"))}}};rule.onNodeWithContentDescription("جار الاتصال, بوابة Hub-A").assertExists() }
 @Test fun no_command_range_or_forced_announcement() { rule.setContent{KinetixTheme{KinetixDeviceConnection("online")}};rule.onNodeWithContentDescription("Online").assert(SemanticsMatcher.keyNotDefined(SemanticsProperties.LiveRegion)).assert(SemanticsMatcher.keyNotDefined(SemanticsProperties.ProgressBarRangeInfo)).assert(SemanticsMatcher.keyNotDefined(SemanticsActions.OnClick)) }
 @Test fun unrelated_focus_is_retained_across_supplied_state_updates() { val value=mutableStateOf<String?>("online");rule.setContent{KinetixTheme{androidx.compose.foundation.layout.Column{KinetixButton(onClick={}){androidx.compose.material3.Text("External action")};KinetixDeviceConnection(value.value)}}};rule.onNodeWithText("External action").performSemanticsAction(SemanticsActions.RequestFocus){it()};for(v in listOf("offline","stale",null,"connecting"))rule.runOnIdle{value.value=v};rule.onNodeWithText("External action").assertIsFocused() }
 @Test fun parent_rejection_keeps_current_report_authoritative() { val value=mutableStateOf("offline");rule.setContent{KinetixTheme{KinetixDeviceConnection(value.value)}};rule.runOnIdle{val ignoredRequestedState="online";check(ignoredRequestedState!=value.value)};rule.onNodeWithContentDescription("Offline").assertExists();rule.onNodeWithContentDescription("Online").assertDoesNotExist() }
}
