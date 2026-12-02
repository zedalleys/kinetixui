package com.kinetixui.ui

import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.semantics.ProgressBarRangeInfo
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.semantics.SemanticsActions
import androidx.compose.ui.test.SemanticsMatcher
import androidx.compose.ui.test.assert
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.test.onNodeWithContentDescription
import androidx.compose.ui.test.assertIsFocused
import androidx.compose.ui.test.performSemanticsAction
import org.junit.Assert.assertEquals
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

}
