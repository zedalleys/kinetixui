package com.kinetixui.ui
import androidx.compose.foundation.layout.Column
import androidx.compose.material3.Text
import androidx.compose.runtime.key
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.*
import androidx.compose.ui.test.junit4.v2.createComposeRule
import com.kinetixui.ui.iot.*
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config
@RunWith(RobolectricTestRunner::class) @Config(sdk=[34])
class P15IoTCompositionTest {
 @get:Rule val rule=createComposeRule()
 @Test fun independent_parent_updates_keep_other_reading() {
  val link=mutableStateOf("online");val battery=mutableStateOf<Double?>(23.456789)
  rule.setContent{KinetixTheme{Column{KinetixDeviceConnection(link.value);KinetixDeviceBattery(battery.value)}}}
  rule.onNodeWithContentDescription("Online").assertExists();rule.onNodeWithContentDescription("Battery 23.456789 percent").assertExists()
  rule.runOnIdle{link.value="offline"};rule.onNodeWithContentDescription("Offline").assertExists();rule.onNodeWithContentDescription("Battery 23.456789 percent").assertExists()
  rule.runOnIdle{battery.value=0.0};rule.onNodeWithContentDescription("Battery 0 percent").assertExists();rule.onNodeWithContentDescription("Offline").assertExists()
 }
 @Test fun removed_reading_uses_current_parent_snapshot_on_reinsert() {
  val show=mutableStateOf(true);val link=mutableStateOf("online")
  rule.setContent{KinetixTheme{Column{if(show.value)KinetixDeviceConnection(link.value);KinetixDeviceBattery(42.0)}}}
  rule.runOnIdle{show.value=false;link.value="stale"};rule.onNodeWithContentDescription("Online").assertDoesNotExist();rule.onNodeWithContentDescription("Data is out of date").assertDoesNotExist();rule.onNodeWithContentDescription("Battery 42 percent").assertExists()
  rule.runOnIdle{show.value=true};rule.onNodeWithContentDescription("Data is out of date").assertExists();rule.onNodeWithContentDescription("Online").assertDoesNotExist()
 }
 @Test fun external_focus_survives_independent_updates_reorder_and_remount() {
  val link=mutableStateOf("online");val battery=mutableStateOf<Double?>(42.0);val reverse=mutableStateOf(false);val show=mutableStateOf(true)
  rule.setContent{KinetixTheme{Column{KinetixButton(onClick={}){Text("Focus anchor")};for(id in if(reverse.value)listOf("battery","link")else listOf("link","battery")){key(id){if(id=="battery")KinetixDeviceBattery(battery.value)else if(show.value)KinetixDeviceConnection(link.value)}}}}}
  rule.onNodeWithText("Focus anchor").performSemanticsAction(SemanticsActions.RequestFocus){it()};rule.onNodeWithText("Focus anchor").assertIsFocused()
  rule.runOnIdle{link.value="offline"};rule.onNodeWithText("Focus anchor").assertIsFocused()
  rule.runOnIdle{battery.value=0.0;reverse.value=true};rule.onNodeWithText("Focus anchor").assertIsFocused()
  rule.runOnIdle{show.value=false};rule.onNodeWithText("Focus anchor").assertIsFocused()
  rule.runOnIdle{show.value=true};rule.onNodeWithText("Focus anchor").assertIsFocused()
 }
}
