package com.kinetixui.ui.iot

import androidx.compose.foundation.background
import androidx.compose.foundation.border
import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.Box
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.foundation.layout.fillMaxHeight
import androidx.compose.foundation.layout.fillMaxWidth
import androidx.compose.foundation.layout.height
import androidx.compose.foundation.layout.padding
import androidx.compose.foundation.layout.width
import androidx.compose.foundation.shape.RoundedCornerShape
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Alignment
import androidx.compose.ui.Modifier
import androidx.compose.ui.res.dimensionResource
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.text.TextStyle
import androidx.compose.ui.text.style.TextDirection
import androidx.compose.ui.unit.dp
import androidx.compose.ui.unit.sp
import com.kinetixui.ui.KinetixColorScheme
import com.kinetixui.ui.R

/** Existing IoT DeviceBattery identity, first bounded local Compose presentation. */
enum class KinetixBatteryValidity { Valid, Unknown, Invalid }
enum class KinetixBatteryCharging { NotReported, Charging, NotCharging, Unknown }
enum class KinetixBatteryFreshness { Unknown, Fresh, Stale }
enum class KinetixBatterySupport { NotReported, Supported, ReadOnly, Unsupported, Unknown }

/** No tolerance and no clamping: a reporting error must not become an empty or full battery. */
fun classifyDeviceBatteryValue(value: Double?): KinetixBatteryValidity = when {
    value == null -> KinetixBatteryValidity.Unknown
    !value.isFinite() || value < 0.0 || value > 100.0 -> KinetixBatteryValidity.Invalid
    else -> KinetixBatteryValidity.Valid
}

/** Shortest round-trip representation preserves all significant supplied Double digits. */
fun formatDeviceBatteryPercent(value: Double): String {
    require(classifyDeviceBatteryValue(value) == KinetixBatteryValidity.Valid) { "Battery percentage must be finite and within 0..100" }
    return if (value == 0.0) "0" else value.toString().removeSuffix(".0")
}

data class KinetixDeviceBatteryLabels(
    val battery: String = "Battery",
    val percent: String = "percent",
    val unknownSentence: String = "Battery level unknown",
    val invalidSentence: String = "Battery reading invalid",
    val unsupported: String = "No battery",
    val unknown: String = "Unknown",
    val invalid: String = "Invalid",
    val charging: String = "Charging",
    val notCharging: String = "Not charging",
    val chargingUnknown: String = "Charging unknown",
    val stale: String = "Stale",
    val staleReading: String = "stale reading",
    val lastReadingStale: String = "last reading is stale",
    val supportUnknown: String = "Support unknown",
)

/**
 * Read-only reported facts. This does not select a device, issue or acknowledge a command,
 * infer connectivity, inspect hardware, derive freshness from wall-clock time, or announce updates.
 * The product owns observation identity/revision and rejects stale service results before supplying
 * this snapshot. It may supply a localized full sentence; blank overrides use the truthful default.
 * React age/timestamp/custom-threshold policy APIs are intentionally not claimed by this first port.
 */
@Composable
fun KinetixDeviceBattery(
    value: Double?,
    modifier: Modifier = Modifier,
    charging: KinetixBatteryCharging = KinetixBatteryCharging.NotReported,
    freshness: KinetixBatteryFreshness = KinetixBatteryFreshness.Unknown,
    support: KinetixBatterySupport = KinetixBatterySupport.NotReported,
    labels: KinetixDeviceBatteryLabels = KinetixDeviceBatteryLabels(),
    accessibleLabel: String? = null,
) {
    val colors = KinetixColorScheme.current
    val validity = classifyDeviceBatteryValue(value)
    val unsupported = support == KinetixBatterySupport.Unsupported
    val known = !unsupported && validity == KinetixBatteryValidity.Valid
    val percent = if (known) formatDeviceBatteryPercent(value!!) else null
    val chargingWord = when (charging) {
        KinetixBatteryCharging.NotReported -> null
        KinetixBatteryCharging.Charging -> labels.charging
        KinetixBatteryCharging.NotCharging -> labels.notCharging
        KinetixBatteryCharging.Unknown -> labels.chargingUnknown
    }
    val generated = if (unsupported) labels.unsupported else buildList {
        add(when (validity) {
            KinetixBatteryValidity.Valid -> "${labels.battery} $percent ${labels.percent}"
            KinetixBatteryValidity.Unknown -> labels.unknownSentence
            KinetixBatteryValidity.Invalid -> labels.invalidSentence
        })
        chargingWord?.let { add(it) }
        if (freshness == KinetixBatteryFreshness.Stale) add(if (known) labels.staleReading else labels.lastReadingStale)
        if (support == KinetixBatterySupport.Unknown) add(labels.supportUnknown)
    }.joinToString(", ")
    val sentence = accessibleLabel?.takeIf { it.isNotBlank() } ?: generated
    val textColor = when {
        !unsupported && validity == KinetixBatteryValidity.Invalid -> colors.destructive
        freshness == KinetixBatteryFreshness.Stale -> colors.mutedForeground
        else -> colors.foreground
    }
    val textSize = dimensionResource(R.dimen.font_size_body_sm).value.sp
    val shape = RoundedCornerShape(dimensionResource(R.dimen.radius_sm))
    FlowRow(
        modifier = modifier.clearAndSetSemantics { contentDescription = sentence },
        horizontalArrangement = Arrangement.spacedBy(dimensionResource(R.dimen.spacing_2)),
        verticalArrangement = Arrangement.spacedBy(dimensionResource(R.dimen.spacing_1)),
    ) {
        if (unsupported) {
            Text(labels.unsupported, modifier = Modifier.clearAndSetSemantics {}, color = colors.mutedForeground, fontSize = textSize)
        } else {
            // Decorative battery geometry; not an operation-progress/completion promise. Logical
            // start follows RTL, while the supplied numeric text retains its own LTR value order.
            Box(
                Modifier.width(dimensionResource(R.dimen.spacing_8)).height(14.dp)
                    .border(dimensionResource(R.dimen.border_width_default), colors.border, shape)
                    .padding(2.dp),
                contentAlignment = Alignment.CenterStart,
            ) {
                if (known) Box(Modifier.fillMaxHeight().fillMaxWidth((value!! / 100.0).toFloat()).background(textColor, shape))
            }
            Text(percent?.let { "$it%" } ?: "—", modifier = Modifier.clearAndSetSemantics {}, color = textColor, fontSize = textSize, style = TextStyle(textDirection = TextDirection.Ltr))
            if (!known) Text(if (validity == KinetixBatteryValidity.Invalid) labels.invalid else labels.unknown, modifier = Modifier.clearAndSetSemantics {}, color = textColor, fontSize = textSize)
            chargingWord?.let { Text(it, modifier = Modifier.clearAndSetSemantics {}, color = textColor, fontSize = textSize) }
            if (freshness == KinetixBatteryFreshness.Stale) Text(labels.stale, modifier = Modifier.clearAndSetSemantics {}, color = colors.mutedForeground, fontSize = textSize)
            if (support == KinetixBatterySupport.Unknown) Text(labels.supportUnknown, modifier = Modifier.clearAndSetSemantics {}, color = colors.mutedForeground, fontSize = textSize)
        }
    }
}
