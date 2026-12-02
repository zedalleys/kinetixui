package com.kinetixui.ui

import androidx.compose.runtime.mutableStateOf
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.text.TextLayoutResult
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.assertIsNotEnabled
import androidx.compose.ui.test.onAllNodesWithContentDescription
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.performClick
import androidx.compose.ui.test.performSemanticsAction
import org.junit.Assert.assertEquals
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

class P11FileMetadataTest {
    @Test fun known_zero_is_not_missing() { assertEquals("0 B", formatBytes(0L)) }
    @Test fun missing_and_invalid_sizes_are_not_fabricated_zero() {
        assertEquals("", formatBytes(null))
        assertEquals("", formatBytes(-1L))
    }
    @Test fun existing_nonzero_byte_format_survives() {
        assertEquals("1 B", formatBytes(1L))
        assertEquals("820 B", formatBytes(820L))
    }
}

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class P11FileUploadSemanticsTest {
    @get:Rule val rule = createComposeRule()
    private val progressNode = SemanticsMatcher.keyIsDefined(SemanticsProperties.ProgressBarRangeInfo)

    @Test fun supplied_progress_does_not_acknowledge_upload_completion() {
        rule.setContent {
            KinetixTheme(darkTheme = false) {
                KinetixFileUploadItem(KinetixUploadFile("zero", "synthetic.txt", size = 0L, status = KinetixUploadStatus.Loading, progress = 100f))
            }
        }
        rule.onNodeWithText("synthetic.txt").assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Uploading"))
        rule.onNode(progressNode).assert(SemanticsMatcher.expectValue(SemanticsProperties.ProgressBarRangeInfo, ProgressBarRangeInfo(1f, 0f..1f)))
        rule.onNodeWithText("0 B").assertExists()
    }

    @Test fun unknown_and_invalid_progress_remain_indeterminate() {
        val progress = mutableStateOf<Float?>(null)
        rule.setContent {
            KinetixTheme(darkTheme = false) {
                KinetixFileUploadItem(KinetixUploadFile("id", "synthetic.txt", status = KinetixUploadStatus.Loading, progress = progress.value))
            }
        }
        for (value in listOf(null, Float.NaN, Float.POSITIVE_INFINITY, -1f, 101f)) {
            rule.runOnIdle { progress.value = value }
            rule.onNode(progressNode).assert(SemanticsMatcher.expectValue(SemanticsProperties.ProgressBarRangeInfo, ProgressBarRangeInfo.Indeterminate))
        }
    }

    @Test fun supplied_error_is_not_hidden_without_recovery() {
        var removed: String? = null
        rule.setContent {
            KinetixTheme(darkTheme = true) {
                KinetixFileUploadItem(KinetixUploadFile("stable-2", "same.txt", status = KinetixUploadStatus.Error, error = "Supplied rejection"), onRemove = { removed = it })
            }
        }
        rule.onNodeWithText("same.txt").assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Upload error"))
        rule.onNodeWithText("Supplied rejection").assertExists()
        assertEquals(null, removed)
    }
    @Test fun supplied_file_identity_preserves_focus_through_reorder() {
        val files = mutableStateOf(listOf(KinetixUploadFile("a", "alpha.txt"), KinetixUploadFile("b", "beta.txt")))
        rule.setContent { KinetixTheme(darkTheme = false) {
            KinetixFileUpload(onBrowse = {}, files = files.value, onRemove = {})
        } }
        rule.onNodeWithContentDescription("Remove alpha.txt").performSemanticsAction(SemanticsActions.RequestFocus)
        rule.onNodeWithContentDescription("Remove alpha.txt").assertIsFocused()
        rule.runOnIdle { files.value = files.value.reversed() }
        rule.onNodeWithContentDescription("Remove alpha.txt").assertIsFocused()
    }

    @Test fun duplicate_names_emit_exact_ids_and_parent_rejection_remains_authoritative() {
        val files = mutableStateOf(listOf(KinetixUploadFile("a", "same.txt"), KinetixUploadFile("b", "same.txt")))
        var lastIntent: String? = null
        rule.setContent { KinetixTheme(darkTheme = false) {
            KinetixFileUpload(onBrowse = {}, files = files.value, onRemove = { lastIntent = it })
        } }
        rule.onAllNodesWithContentDescription("Remove same.txt")[1].performClick()
        rule.runOnIdle { assertEquals("b", lastIntent) }
        rule.onAllNodesWithContentDescription("Remove same.txt").assertCountEquals(2)
        rule.runOnIdle { files.value = files.value.filterNot { it.id == lastIntent } }
        rule.onAllNodesWithContentDescription("Remove same.txt").assertCountEquals(1)
    }

    @Test fun unrelated_updates_do_not_clear_supplied_error() {
        val files = mutableStateOf(listOf(KinetixUploadFile("failed", "error.txt", status = KinetixUploadStatus.Error, error = "Supplied rejection")))
        rule.setContent { KinetixTheme(darkTheme = true) {
            KinetixFileUpload(onBrowse = {}, files = files.value)
        } }
        rule.runOnIdle { files.value = files.value + KinetixUploadFile("other", "other.txt", 0L) }
        rule.onNodeWithText("Supplied rejection").assertExists()
        rule.onNodeWithText("error.txt").assert(SemanticsMatcher.expectValue(SemanticsProperties.StateDescription, "Upload error"))
    }

    @Test fun disabled_browse_does_not_emit_selection_intent() {
        var count = 0
        rule.setContent { KinetixTheme(darkTheme = false) {
            KinetixFileUpload(onBrowse = { count++ }, enabled = false)
        } }
        rule.onNodeWithText("Browse files").assertIsNotEnabled().performClick()
        rule.runOnIdle { assertEquals(0, count) }
    }

    @Test fun known_byte_value_preserves_numeric_unit_order_in_rtl() {
        rule.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl) {
                KinetixTheme(darkTheme = false) { KinetixFileUploadItem(KinetixUploadFile("size", "synthetic.txt", 0L)) }
            }
        }
        val layouts = mutableListOf<TextLayoutResult>()
        rule.onNodeWithText("0 B", useUnmergedTree = true).performSemanticsAction(SemanticsActions.GetTextLayoutResult) { it(layouts) }
        assertEquals(1, layouts.size)
        val zeroX = layouts.single().getHorizontalPosition(0, usePrimaryDirection = true)
        val unitX = layouts.single().getHorizontalPosition(2, usePrimaryDirection = true)
        assertTrue("known numeric value precedes its Latin unit physically; zero=$zeroX B=$unitX", zeroX < unitX)
    }

}
