#!/bin/sh
# Сборка APK из dist/index.html. Нужны пакеты Ubuntu:
#   apt install aapt apksigner zipalign dalvik-exchange android-sdk-platform-23 default-jdk
# Ключ подписи: android/key/release.jks, пароль в android/key/password.txt. Без того же ключа обновление не встанет поверх.
set -e
cd "$(dirname "$0")"
JAR=/usr/lib/android-sdk/platforms/android-23/android.jar; B=build; rm -rf $B; mkdir -p $B/cls $B/stub $B/assets key
cp ../dist/index.html $B/assets/
# Ссылки-приглашения открываются в приложении, только если адрес в манифесте — адрес опубликованной игры
SITE=$(sed -n 's#.*https://\([A-Za-z0-9._-]*\).*#\1#p' ../online.json); grep -q "android:host=\"$SITE\"" AndroidManifest.xml || { echo "AndroidManifest.xml: android:host должен быть $SITE, как в online.json"; exit 1; }
[ -f key/release.jks ] || { (umask 077; head -c 18 /dev/urandom | base64 | tr -d '/+=\n' > key/password.txt)
  keytool -genkeypair -keystore key/release.jks -storepass:file key/password.txt -keypass:file key/password.txt -alias game -keyalg RSA -keysize 2048 -validity 12000 -dname "CN=Last Wagon"; }
javac -encoding UTF-8 -nowarn -source 8 -target 8 -bootclasspath $JAR -d $B/stub $(find stub -name '*.java')
javac -encoding UTF-8 -nowarn -source 8 -target 8 -bootclasspath $JAR -cp $B/stub -d $B/cls $(find java -name '*.java')
dalvik-exchange --dex --min-sdk-version=24 --output=$B/classes.dex $B/cls
aapt package -f -M AndroidManifest.xml -S res -A $B/assets -I $JAR -0 arsc -F $B/raw.apk
(cd $B && aapt add raw.apk classes.dex > /dev/null)
zipalign -f 4 $B/raw.apk $B/al.apk
apksigner sign --ks key/release.jks --ks-pass file:key/password.txt --out ../posledniy-vagon.apk $B/al.apk
apksigner verify --min-sdk-version 24 ../posledniy-vagon.apk && echo "posledniy-vagon.apk готов"
