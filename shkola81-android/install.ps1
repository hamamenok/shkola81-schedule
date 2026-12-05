# Установка APK на подключённый Android-телефон (USB-отладка включена).
$ErrorActionPreference = "Stop"
$project = $PSScriptRoot
$apk = Join-Path $project "Raspisanie81.apk"
$adb = Join-Path $env:LOCALAPPDATA "Android\Sdk\platform-tools\adb.exe"

if (-not (Test-Path $apk)) { throw "APK не найден: $apk. Сначала выполните build.ps1" }
if (-not (Test-Path $adb)) { throw "Не найден adb: $adb" }

$devices = & $adb devices
Write-Host $devices
if ($devices -notmatch "device`r?`n") {
    throw "Телефон не подключён. Включите «Отладка по USB» и разрешите доступ на телефоне."
}

& $adb install -r $apk
if ($LASTEXITCODE -ne 0) { throw "Не удалось установить APK" }

& $adb shell monkey -p com.shkola81.schedule -c android.intent.category.LAUNCHER 1
Write-Host "Готово: приложение установлено и запущено." -ForegroundColor Green
