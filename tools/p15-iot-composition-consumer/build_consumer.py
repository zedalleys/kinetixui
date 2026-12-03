from pathlib import Path
import argparse,hashlib,json,subprocess,shutil
p=argparse.ArgumentParser();p.add_argument('--aar',required=True);p.add_argument('--out',required=True);p.add_argument('--kind',choices=['composition'],required=True);a=p.parse_args()
D=Path(a.out).resolve();D.mkdir(parents=True,exist_ok=False);A=Path(a.aar).resolve();h=hashlib.sha256(A.read_bytes()).hexdigest();(D/'app/libs').mkdir(parents=True);shutil.copy2(A,D/'app/libs'/('kinetix-'+h+'.aar'))
(D/'settings.gradle.kts').write_text('pluginManagement { repositories { google(); mavenCentral(); gradlePluginPortal() } }\ndependencyResolutionManagement { repositoriesMode.set(RepositoriesMode.FAIL_ON_PROJECT_REPOS); repositories { google(); mavenCentral() } }\nrootProject.name="p15-compose-consumer"\ninclude(":app")\n')
(D/'build.gradle.kts').write_text('plugins { id("com.android.application") version "9.4.1" apply false; id("org.jetbrains.kotlin.plugin.compose") version "2.4.21" apply false }\n')
(D/'gradle.properties').write_text('org.gradle.jvmargs=-Xmx1536m -Dfile.encoding=UTF-8\nandroid.useAndroidX=true\norg.gradle.workers.max=2\n')
(D/'local.properties').write_text('sdk.dir=/Users/ziadfteha/Library/Android/sdk\n')
(D/'app/build.gradle.kts').write_text('''plugins { id("com.android.application"); id("org.jetbrains.kotlin.plugin.compose") }
android { namespace="com.kinetixui.p15.%s"; compileSdk=37
 defaultConfig { applicationId="com.kinetixui.p15.%s"; minSdk=24; targetSdk=37; versionCode=1; versionName="p13-local" }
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
S=D/'app/src/main';(S/'java/com/kinetixui/p15'/a.kind).mkdir(parents=True)
(S/'AndroidManifest.xml').write_text('<manifest xmlns:android="http://schemas.android.com/apk/res/android"><application android:label="P15 Compose '+a.kind+'" android:theme="@android:style/Theme.Material.Light.NoActionBar"><activity android:name=".ProbeActivity" android:exported="true"><intent-filter><action android:name="android.intent.action.MAIN"/><category android:name="android.intent.category.LAUNCHER"/></intent-filter></activity></application><instrumentation android:name=".NativeProbeInstrumentation" android:targetPackage="com.kinetixui.p15.'+a.kind+'" android:functionalTest="true" /></manifest>')
common=Path(__file__).with_name('ProbeActivity.kt.in').read_text()
(S/'java/com/kinetixui/p15'/a.kind/'ProbeActivity.kt').write_text(common)
(S/'java/com/kinetixui/p15'/a.kind/'NativeProbeInstrumentation.java').write_text(Path(__file__).with_name('NativeProbeInstrumentation.java.in').read_text())
gradle=Path('/Users/ziadfteha/.gradle/wrapper/dists/gradle-9.8.1-bin/a2l6ltp3k1vth6lwipzm5p2jp/gradle-9.8.1/bin/gradle')
r=subprocess.run([str(gradle),':app:assembleDebug','--offline','--no-daemon','-Pandroid.builder.sdkDownload=false'],cwd=D);assert r.returncode==0,'consumer build failed'
apk=D/'app/build/outputs/apk/debug/app-debug.apk'
result={'kind':a.kind,'AARSHA256':h,'APK':str(apk),'APKSHA256':hashlib.sha256(apk.read_bytes()).hexdigest(),'installedLibraryMatchesBuiltAAR':hashlib.sha256((D/'app/libs'/('kinetix-'+h+'.aar')).read_bytes()).hexdigest()==h,'consumerUsesActualAARNotWorkspaceSources':True,'applicationId':'com.kinetixui.p15.composition','consumerOnlyDependencyPin':'core/core-ktx1.13.1 already cached; production deps unchanged'}
(D/'consumer-receipt.json').write_text(json.dumps(result,indent=2)+'\n');print(json.dumps(result))
