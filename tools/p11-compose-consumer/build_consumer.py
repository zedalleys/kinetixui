from pathlib import Path
import argparse,hashlib,json,subprocess,shutil
p=argparse.ArgumentParser();p.add_argument('--aar',required=True);p.add_argument('--out',required=True);p.add_argument('--kind',choices=['file','message'],required=True);a=p.parse_args()
D=Path(a.out).resolve();D.mkdir(parents=True,exist_ok=False);A=Path(a.aar).resolve();h=hashlib.sha256(A.read_bytes()).hexdigest();(D/'app/libs').mkdir(parents=True);shutil.copy2(A,D/'app/libs'/('kinetix-'+h+'.aar'))
(D/'settings.gradle.kts').write_text('pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ndependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }\nrootProject.name="p11-compose-consumer"\ninclude(":app")\n')
(D/'build.gradle.kts').write_text('plugins { id("com.android.application") version "9.4.1" apply false; id("org.jetbrains.kotlin.plugin.compose") version "2.4.21" apply false }\n')
(D/'gradle.properties').write_text('org.gradle.jvmargs=-Xmx1536m -Dfile.encoding=UTF-8\nandroid.useAndroidX=true\norg.gradle.workers.max=2\n')
(D/'local.properties').write_text('sdk.dir=/Users/ziadfteha/Library/Android/sdk\n')
(D/'app/build.gradle.kts').write_text('''plugins { id("com.android.application"); id("org.jetbrains.kotlin.plugin.compose") }
android { namespace="com.kinetixui.p11.%s"; compileSdk=37
 defaultConfig { applicationId="com.kinetixui.p11.%s"; minSdk=24; targetSdk=37; versionCode=1; versionName="p11-local" }
 buildFeatures { compose=true }
 kotlin { compilerOptions { jvmTarget=org.jetbrains.kotlin.gradle.dsl.JvmTarget.JVM_17 } }
 compileOptions { sourceCompatibility=JavaVersion.VERSION_17; targetCompatibility=JavaVersion.VERSION_17 }
}
dependencies {
 implementation(files("libs/kinetix-%s.aar"))
 implementation(platform("androidx.compose:compose-bom:2026.09.00"))
 implementation("androidx.compose.ui:ui")
 implementation("androidx.compose.foundation:foundation")
 implementation("androidx.compose.animation:animation")
 implementation("androidx.compose.material3:material3")
 implementation("androidx.activity:activity-compose:1.11.0")
 implementation("androidx.core:core:1.13.1")
 implementation("androidx.core:core-ktx:1.13.1")
}
'''%(a.kind,a.kind,h))
S=D/'app/src/main';(S/'java/com/kinetixui/p11'/a.kind).mkdir(parents=True)
(S/'AndroidManifest.xml').write_text('<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:label="P11 Compose '+a.kind+'" android:theme="@android:style/Theme.Material.Light.NoActionBar"><activity android:name=".ProbeActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application><instrumentation android:name=".NativeProbeInstrumentation" android:targetPackage="com.kinetixui.p11.'+a.kind+'" android:functionalTest="true" /></manifest>')
common='''package com.kinetixui.p11.KIND
import android.os.Bundle
import androidx.activity.ComponentActivity
import androidx.activity.compose.setContent
import androidx.compose.foundation.layout.*
import androidx.compose.foundation.rememberScrollState
import androidx.compose.foundation.verticalScroll
import androidx.compose.material3.*
import androidx.compose.runtime.*
import androidx.compose.ui.Modifier
import androidx.compose.ui.platform.LocalDensity
import androidx.compose.ui.platform.LocalLayoutDirection
import androidx.compose.ui.unit.*
import com.kinetixui.ui.*
class ProbeActivity: ComponentActivity() {
 override fun onCreate(savedInstanceState: Bundle?) { super.onCreate(savedInstanceState)
  val mode=intent.getStringExtra("mode")?:"component"
  val scale=intent.getFloatExtra("scale",1f)
  val rtl=intent.getBooleanExtra("rtl",false)
  val dark=intent.getBooleanExtra("dark",false)
  setContent {
   CompositionLocalProvider(LocalDensity provides Density(LocalDensity.current.density,scale), LocalLayoutDirection provides (if(rtl) LayoutDirection.Rtl else LayoutDirection.Ltr)) {
    KinetixTheme(darkTheme=dark) { Surface(color=KinetixColorScheme.current.background, contentColor=KinetixColorScheme.current.foreground) { Column(Modifier.fillMaxSize().windowInsetsPadding(WindowInsets.safeDrawing).padding(16.dp).verticalScroll(rememberScrollState()),verticalArrangement=Arrangement.spacedBy(12.dp)) {
     if(mode=="minimal") { Text("P11 minimal Compose"); Button(onClick={}) { Text("Synthetic action") }; Checkbox(checked=true,onCheckedChange={}); Button(enabled=false,onClick={}) { Text("Disabled action") } }
     else { COMPONENT }
    } } }
   }
  }
 }
}
'''.replace('KIND',a.kind)
file='''var records by remember { mutableStateOf(listOf(KinetixUploadFile("a","zero-synthetic.txt",0L,KinetixUploadStatus.Loading,25f), KinetixUploadFile("b","missing-synthetic.txt",null))) }
var browseCount by remember { mutableIntStateOf(0) }; var enabled by remember { mutableStateOf(true) };var reject by remember { mutableStateOf(true) };var last by remember { mutableStateOf("None") }
Text("Synthetic chooser adapter; no real file selection")
Text("Records: "+records.joinToString { it.id })
Text("Browse count: $browseCount; last intent: $last")
KinetixFileUpload(onBrowse={browseCount++}, enabled=enabled, files=records, onRemove={id-> last="remove $id"; if(!reject) records=records.filterNot{it.id==id} }, onRetry={last="retry $it"})
KinetixButton(onClick={records=records.reversed()}) { Text("Reorder records") }
KinetixButton(onClick={records=records.map{if(it.id=="a")it.copy(progress=100f)else it}}) { Text("Bytes complete; still uploading") }
KinetixButton(onClick={records=records.map{if(it.id=="a")it.copy(progress=Float.NaN)else it}}) { Text("Invalid progress") }
KinetixButton(onClick={records=records.map{if(it.id=="a")it.copy(status=KinetixUploadStatus.Uploaded)else it}}) { Text("Acknowledge upload") }
KinetixButton(onClick={enabled=!enabled}) { Text("Toggle browse enabled") }
KinetixButton(onClick={reject=!reject}) { Text("Toggle removal rejection") }'''
message='''var status by remember { mutableStateOf(KinetixMessageStatus.Delivered) }
var text by remember { mutableStateOf("رسالة ABC-123 — synthetic\\nSecond line") }
Text("P11 synthetic delivery facts")
KinetixMessageBubble(text=text,statusLabels=mapOf(KinetixMessageStatus.Sent to "Sent — مُرسلة",KinetixMessageStatus.Delivered to "Delivered — تم التسليم",KinetixMessageStatus.Read to "Read — تمت القراءة"),variant=KinetixMessageVariant.Sent,status=status,timestamp="14:20 — supplied time",grouped=true)
KinetixMessageBubble("Received synthetic",timestamp="14:19")
KinetixButton(onClick={status=KinetixMessageStatus.Read}) { Text("Set Read") }
KinetixButton(onClick={status=KinetixMessageStatus.Delivered}) { Text("Set Delivered") }
KinetixButton(onClick={text="Replacement synthetic — بديل"}) { Text("Replace body") }'''
(S/'java/com/kinetixui/p11'/a.kind/'ProbeActivity.kt').write_text(common.replace('COMPONENT',file if a.kind=='file'else message))
(S/'java/com/kinetixui/p11'/a.kind/'NativeProbeInstrumentation.java').write_text((Path(__file__).parent/'NativeProbeInstrumentation.java.in').read_text().replace('KIND',a.kind))
gradle=Path('/Users/ziadfteha/.gradle/wrapper/dists/gradle-9.8.1-bin/a2l6ltp3k1vth6lwipzm5p2jp/gradle-9.8.1/bin/gradle')
cmd=[str(gradle),':app:assembleDebug','--offline','--no-daemon','-Pandroid.builder.sdkDownload=false']
r=subprocess.run(cmd,cwd=D);assert r.returncode==0,'consumer build failed'
apk=D/'app/build/outputs/apk/debug/app-debug.apk';result={'kind':a.kind,'AARSHA256':h,'APK':str(apk),'APKSHA256':hashlib.sha256(apk.read_bytes()).hexdigest(),'consumerSource':str(S),'installedLibraryMatchesBuiltAAR':hashlib.sha256((D/'app/libs'/('kinetix-'+h+'.aar')).read_bytes()).hexdigest()==h,'consumerUsesActualAARNotWorkspaceSources':True,'applicationId':'com.kinetixui.p11.'+a.kind,'noNativeChooserClaim':True,'consumerOnlyDependencyPin':'core/core-ktx1.13.1 cachedpatch; ActivityCompose1.11.0 requested uncached1.13.0; productiondependenciesunchanged'}
(D/'consumer-receipt.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
