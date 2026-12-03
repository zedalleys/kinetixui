package com.kinetixui.ui.iot

import androidx.compose.foundation.layout.Arrangement
import androidx.compose.foundation.layout.FlowRow
import androidx.compose.material3.Text
import androidx.compose.runtime.Composable
import androidx.compose.ui.Modifier
import androidx.compose.ui.semantics.clearAndSetSemantics
import androidx.compose.ui.semantics.contentDescription
import androidx.compose.ui.unit.dp
import com.kinetixui.ui.KinetixColorScheme

/** Existing IoT connectivity vocabulary. A stale report does not establish an offline link. */
enum class KinetixConnectivityState { Online, Offline, Unreachable, Stale, Connecting, Unknown }

/** Canonical vocabulary with spelling folding, matching the transferred Claude local correction; no guessed aliases. */
fun normalizeDeviceConnectivity(state: String?): KinetixConnectivityState = when (state?.trim()?.lowercase(java.util.Locale.ROOT)) {
    "online" -> KinetixConnectivityState.Online
    "offline" -> KinetixConnectivityState.Offline
    "unreachable" -> KinetixConnectivityState.Unreachable
    "stale" -> KinetixConnectivityState.Stale
    "connecting" -> KinetixConnectivityState.Connecting
    else -> KinetixConnectivityState.Unknown
}

data class KinetixDeviceConnectionLabels(
    val online: String = "Online",
    val offline: String = "Offline",
    val unreachable: String = "Unreachable",
    val stale: String = "Data is out of date",
    val connecting: String = "Connecting",
    val unknown: String = "Connection unknown",
)

fun describeDeviceConnectivity(state: KinetixConnectivityState, labels: KinetixDeviceConnectionLabels = KinetixDeviceConnectionLabels()): String = when (state) {
    KinetixConnectivityState.Online -> labels.online
    KinetixConnectivityState.Offline -> labels.offline
    KinetixConnectivityState.Unreachable -> labels.unreachable
    KinetixConnectivityState.Stale -> labels.stale
    KinetixConnectivityState.Connecting -> labels.connecting
    KinetixConnectivityState.Unknown -> labels.unknown
}

/**
 * First bounded native equivalent of the existing IoT DeviceConnection identity.
 * Caller supplies the current link fact and owns identity, revision, transport, stale-response
 * rejection and announcements. No probing, retries, command confirmation, timestamp clock,
 * inferred freshness, signal conversion or live-region policy lives here.
 * React last-seen/connected timestamps, signal and density APIs are intentionally not ported.
 */
@Composable
fun KinetixDeviceConnection(
    state: String?,
    modifier: Modifier = Modifier,
    transportLabel: String? = null,
    labels: KinetixDeviceConnectionLabels = KinetixDeviceConnectionLabels(),
    accessibleLabel: String? = null,
    hideIndicator: Boolean = false,
) {
    val colors = KinetixColorScheme.current
    val resolved = normalizeDeviceConnectivity(state)
    val fallback = describeDeviceConnectivity(resolved)
    val word = describeDeviceConnectivity(resolved, labels).takeIf { it.isNotBlank() } ?: fallback
    val transport = transportLabel?.trim()?.takeIf { it.isNotEmpty() }
    val generated = listOfNotNull(word, transport).joinToString(", ")
    val sentence = accessibleLabel?.takeIf { it.isNotBlank() } ?: generated
    val marker = when (resolved) {
        KinetixConnectivityState.Online -> "●"
        KinetixConnectivityState.Offline -> "○"
        KinetixConnectivityState.Unreachable -> "⊗"
        KinetixConnectivityState.Stale -> "◷"
        KinetixConnectivityState.Connecting -> "◐"
        KinetixConnectivityState.Unknown -> "—"
    }
    val emphasis = if (resolved == KinetixConnectivityState.Unreachable) colors.destructive else colors.foreground
    FlowRow(modifier = modifier.clearAndSetSemantics { contentDescription = sentence }, horizontalArrangement = Arrangement.spacedBy(6.dp), verticalArrangement = Arrangement.spacedBy(4.dp)) {
        if (!hideIndicator) Text(marker, modifier = Modifier.clearAndSetSemantics {}, color = emphasis)
        Text(word, modifier = Modifier.clearAndSetSemantics {}, color = emphasis)
        if (transport != null) Text(transport, modifier = Modifier.clearAndSetSemantics {}, color = colors.mutedForeground)
    }
}
