package com.kinetixui.ui

import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.width
import androidx.compose.runtime.CompositionLocalProvider
import androidx.compose.runtime.mutableStateOf
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.semantics.SemanticsProperties
import androidx.compose.ui.test.assertCountEquals
import androidx.compose.ui.test.getUnclippedBoundsInRoot
import androidx.compose.ui.test.junit4.v2.createComposeRule
import androidx.compose.ui.test.onAllNodesWithText
import androidx.compose.ui.test.onNodeWithText
import androidx.compose.ui.unit.Density
import androidx.compose.ui.unit.LayoutDirection
import androidx.compose.ui.unit.dp
import org.junit.Assert.assertTrue
import org.junit.Rule
import org.junit.Test
import org.junit.runner.RunWith
import org.robolectric.RobolectricTestRunner
import org.robolectric.annotation.Config

@RunWith(RobolectricTestRunner::class)
@Config(sdk = [34])
class P11MessageBubbleTest {
    @get:Rule val rule = createComposeRule()

    @Test fun delivery_status_is_not_only_a_colored_tick() {
        val status = mutableStateOf(KinetixMessageStatus.Delivered)
        rule.setContent { KinetixTheme(darkTheme = false) {
            KinetixMessageBubble("Synthetic message", variant = KinetixMessageVariant.Sent, timestamp = "14:20", status = status.value)
        } }
        rule.onNodeWithText("Delivered").assertExists()
        rule.runOnIdle { status.value = KinetixMessageStatus.Read }
        rule.onNodeWithText("Delivered").assertDoesNotExist()
        rule.onNodeWithText("Read").assertExists()
        rule.onAllNodesWithText("✓✓").assertCountEquals(0)
    }

    @Test fun large_rtl_metadata_does_not_overflow_a_narrow_parent() {
        rule.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl, LocalDensity provides Density(1f, fontScale = 2f)) {
                KinetixTheme(darkTheme = true) {
                    Box(Modifier.width(180.dp)) {
                        KinetixMessageBubble("رسالة synthetic ABC-123", variant = KinetixMessageVariant.Sent, timestamp = "14:20 — Synthetic context", status = KinetixMessageStatus.Read)
                    }
                }
            }
        }
        val bounds = rule.onNodeWithText("14:20 — Synthetic context").getUnclippedBoundsInRoot()
        assertTrue("timestamp fits supplied 180dp container: $bounds", bounds.left >= 0.dp && bounds.right <= 180.dp)
        // Inspect the actual status geometry too: a first text child can fit while the second
        // overflows. Read is the repaired word; the legacy source exposes only double ticks.
        val hasRead = rule.onAllNodesWithText("Read").fetchSemanticsNodes().isNotEmpty()
        val statusBounds = rule.onNodeWithText(if (hasRead) "Read" else "✓✓").getUnclippedBoundsInRoot()
        assertTrue("delivery status fits supplied 180dp container: $statusBounds", statusBounds.left >= 0.dp && statusBounds.right <= 180.dp)
    }
    @Test fun caller_localized_status_words_wrap_and_preserve_exact_body() {
        val body = "رسالة ABC-123 — synthetic\nSecond line"
        val label = "تمت القراءة — Supplied delivery context"
        rule.setContent {
            CompositionLocalProvider(LocalLayoutDirection provides LayoutDirection.Rtl, LocalDensity provides Density(1f, 2f)) {
                KinetixTheme(darkTheme = true) {
                    Box(Modifier.width(180.dp)) {
                        KinetixMessageBubble(text = body, statusLabels = mapOf(KinetixMessageStatus.Read to label), variant = KinetixMessageVariant.Sent, status = KinetixMessageStatus.Read, timestamp = "14:20")
                    }
                }
            }
        }
        rule.onNodeWithText(body).assertExists()
        val labelBounds = rule.onNodeWithText(label).getUnclippedBoundsInRoot()
        assertTrue("localized delivery words fit: $labelBounds", labelBounds.left >= 0.dp && labelBounds.right <= 180.dp)
    }

    @Test fun legacy_trailing_avatar_lambda_and_received_state_stay_compatible() {
        rule.setContent { KinetixTheme(darkTheme = false) {
            KinetixMessageBubble("Received synthetic", status = KinetixMessageStatus.Read) {
                androidx.compose.material3.Text("Synthetic avatar")
            }
        } }
        rule.onNodeWithText("Synthetic avatar").assertExists()
        rule.onNodeWithText("Received synthetic").assertExists()
        rule.onNodeWithText("Read").assertDoesNotExist()
    }

}
