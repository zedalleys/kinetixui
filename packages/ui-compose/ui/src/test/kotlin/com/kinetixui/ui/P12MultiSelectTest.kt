package com.kinetixui.ui

import androidx.compose.runtime.mutableStateOf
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
import androidx.compose.ui.test.onNode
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

}
