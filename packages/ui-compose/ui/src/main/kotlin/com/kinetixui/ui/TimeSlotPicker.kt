package com.kinetixui.ui

import androidx.compose.foundation.layout.*
import androidx.compose.foundation.selection.selectable
import androidx.compose.foundation.selection.selectableGroup
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.runtime.key
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.Role
import androidx.compose.ui.unit.dp

data class KinetixTimeSlot(val value: String, val label: String, val unavailable: Boolean = false, val unavailableReason: String? = null, val note: String? = null)
/** Hoisted selection; UI never converts times or confirms a booking. */
@Composable
fun KinetixTimeSlotPicker(
    label: String, timeZoneLabel: String, slots: List<KinetixTimeSlot>, value: String?, onValueChange: (String) -> Unit,
    modifier: Modifier = Modifier, loadingMessage: String? = null, errorMessage: String? = null,
    emptyMessage: String = "No times are available.", unavailableLabel: String = "Unavailable",
) {
    val colors = KinetixColorScheme.current
    Column(modifier.selectableGroup()) {
        Text(label, color = colors.foreground)
        Text(timeZoneLabel, color = colors.mutedForeground)
        if (loadingMessage != null) Text(loadingMessage, color = colors.foreground)
        if (errorMessage != null) Text(errorMessage, color = colors.foreground)
        if (slots.isEmpty()) Text(emptyMessage, color = colors.foreground)
        slots.forEach { slot -> key(slot.value) {
            val enabled = !slot.unavailable && loadingMessage == null && errorMessage == null
            Row(Modifier.fillMaxWidth().heightIn(min = 48.dp).selectable(
                selected = value == slot.value, enabled = enabled, role = Role.RadioButton,
                onClick = { if (enabled) onValueChange(slot.value) },
            ).padding(8.dp)) {
                Column {
                    Text((if(value == slot.value) "✓ " else "○ ") + slot.label, color = colors.foreground)
                    if (slot.unavailable) Text(unavailableLabel + (slot.unavailableReason?.let { ": $it" } ?: ""), color = colors.mutedForeground)
                    else if (slot.note != null) Text(slot.note, color = colors.mutedForeground)
                }
            }
        } }
    }
}
