package com.kinetixui.ui

import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.performTextInput
import androidx.compose.ui.test.hasSetTextAction
import androidx.compose.ui.test.performKeyInput
import androidx.compose.ui.test.pressKey
import androidx.compose.ui.input.key.Key
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.performSemanticsAction
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.state.ToggleableState
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.assertIsOn
import androidx.compose.ui.test.assertIsOff
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.hasText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.performClick
import org.junit.Assert.assertEquals
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class P12MultiSelectTest {
    @get:Rule val rule = createComposeRule()
    private val options = listOf(KinetixMultiSelectOption("alpha-id", "Alpha service"), KinetixMultiSelectOption("beta-id", "Beta service"))

    @Test fun option_exposes_native_checked_state_and_role() {
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixMultiSelect(options, emptySet(), {}, placeholder = "Pick services") } }
        rule.onNodeWithText("Pick services").performClick()
        rule.onNodeWithText("Alpha service").assertIsOff().assert(SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Checkbox))
    }

    @Test fun rejected_intent_stays_unchecked_until_parent_accepts() {
        val selected = mutableStateOf<Set<String>>(emptySet())
        var intent: Set<String>? = null
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixMultiSelect(options, selected.value, { intent = it }, placeholder = "Pick services") } }
        rule.onNodeWithText("Pick services").performClick()
        rule.onNodeWithText("Alpha service").performClick()
        rule.runOnIdle { assertEquals(setOf("alpha-id"), intent) }
        rule.onNodeWithText("Alpha service").assertIsOff()
        rule.runOnIdle { selected.value = intent!! }
        rule.onNode(hasText("Alpha service") and SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Checkbox)).assertIsOn()
        rule.onNodeWithText("Beta service").assertIsOff()
    }
    @Test fun option_focus_follows_identity_during_parent_reorder() {
        val supplied = mutableStateOf(options)
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixMultiSelect(supplied.value, emptySet(), {}, placeholder = "Pick services") } }
        rule.onNodeWithText("Pick services").performClick()
        rule.onNodeWithText("Beta service").performSemanticsAction(SemanticsActions.RequestFocus) { it() }
        rule.onNodeWithText("Beta service").assertIsFocused()
        rule.runOnIdle { supplied.value = supplied.value.reversed() }
        rule.onNodeWithText("Beta service").assertIsFocused()
    }

    @Test fun duplicate_labels_emit_distinct_supplied_values() {
        var intent: Set<String>? = null
        val repeated = listOf(KinetixMultiSelectOption("one", "Same service"), KinetixMultiSelectOption("two", "Same service"))
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixMultiSelect(repeated, emptySet(), { intent = it }, placeholder = "Pick services") } }
        rule.onNodeWithText("Pick services").performClick()
        rule.onAllNodes(hasText("Same service"))[1].performClick()
        rule.runOnIdle { assertEquals(setOf("two"), intent) }
        rule.onAllNodes(hasText("Same service"))[0].performClick()
        rule.runOnIdle { assertEquals(setOf("one"), intent) }
    }

    @Test fun selected_indicator_is_not_extra_spoken_tick() {
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixMultiSelect(options, setOf("alpha-id"), {}, placeholder = "Pick services") } }
        rule.onNodeWithText("Alpha service").performClick()
        rule.onNode(hasText("Alpha service") and SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Checkbox)).assertIsOn()
        rule.onAllNodes(hasText("✓"), useUnmergedTree = true).assertCountEquals(0)
    }

    @Test fun creatable_intent_remains_parent_owned() {
        var intent: Set<String>? = null
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixMultiSelect(options, emptySet(), { intent = it }, placeholder = "Pick services", creatable = true) } }
        rule.onNodeWithText("Pick services").performClick()
        rule.onNode(hasSetTextAction()).performTextInput("New supplied")
        rule.onNodeWithText("Create “New supplied”").performClick()
        rule.runOnIdle { assertEquals(setOf("New supplied"), intent) }
        rule.onNodeWithText("Alpha service").assertIsOff()
    }

    @Test fun rtl_dark_large_text_preserves_native_selection_contract() {
        rule.setContent { CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl, LocalDensity provides Density(1f,2f)) {
            KinetixTheme(darkTheme = true) { KinetixMultiSelect(listOf(KinetixMultiSelectOption("ar-id", "خدمة ABC-123")), emptySet(), {}, placeholder = "اختيار الخدمات") }
        } }
        rule.onNodeWithText("اختيار الخدمات").performClick()
        rule.onNodeWithText("خدمة ABC-123").assertIsOff().assert(SemanticsMatcher.expectValue(SemanticsProperties.Role, Role.Checkbox))
    }

    @Test fun focused_option_supports_keyboard_activation_without_forcing_parent_state() {
        var intent: Set<String>? = null
        rule.setContent { KinetixTheme(darkTheme = false) { KinetixMultiSelect(options, emptySet(), { intent = it }, placeholder = "Pick services") } }
        rule.onNodeWithText("Pick services").performClick()
        rule.onNodeWithText("Alpha service").performSemanticsAction(SemanticsActions.RequestFocus) { it() }
        rule.onNodeWithText("Alpha service").performKeyInput { pressKey(Key.Spacebar) }
        rule.runOnIdle { assertEquals(setOf("alpha-id"), intent) }
        rule.onNodeWithText("Alpha service").assertIsOff().assertIsFocused()
    }

    @Test fun popup_retains_supplied_rtl_and_font_scale_context() {
        rule.setContent { CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl, LocalDensity provides Density(1f,2f)) {
            KinetixTheme(darkTheme = true) { KinetixMultiSelect(options, emptySet(), {}, placeholder = "Pick services") }
        } }
        rule.onNodeWithText("Pick services").performClick()
        val layouts = mutableListOf<TextLayoutResult>()
        rule.onNodeWithText("Alpha service").performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layouts) }
        rule.runOnIdle { assertEquals(1, layouts.size); assertEquals(2f, layouts.single().layoutInput.density.fontScale); assertEquals(LayoutDirection.Rtl, layouts.single().layoutInput.layoutDirection) }
    }

    @Test fun open_popup_updates_when_parent_text_scale_and_direction_change() {
        val scale = mutableStateOf(1f)
        val direction = mutableStateOf(LayoutDirection.Ltr)
        rule.setContent { CompositionLocalProvider(LocalLayoutDirection provides direction.value, LocalDensity provides Density(1f,scale.value)) {
            KinetixTheme(darkTheme = false) { KinetixMultiSelect(options, emptySet(), {}, placeholder = "Pick services") }
        } }
        rule.onNodeWithText("Pick services").performClick()
        rule.runOnIdle { scale.value = 2f; direction.value = LayoutDirection.Rtl }
        val layouts = mutableListOf<TextLayoutResult>()
        rule.onNodeWithText("Alpha service").performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layouts) }
        rule.runOnIdle { assertEquals(2f, layouts.single().layoutInput.density.fontScale); assertEquals(LayoutDirection.Rtl, layouts.single().layoutInput.layoutDirection) }
        rule.onNodeWithText("Alpha service").assertIsOff()
    }

}
