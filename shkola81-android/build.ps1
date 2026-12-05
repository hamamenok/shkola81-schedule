# Сборка APK для приложения «Расписание 81»
# Использует уже установленные Android SDK (build-tools 36) и JDK из Android Studio.
# Запуск:  powershell -ExecutionPolicy Bypass -File .\build.ps1

param(
    [string]$OutName = "Raspisanie81.apk"
)

$ErrorActionPreference = "Stop"

$project = $PSScriptRoot
$sdk = Join-Path $env:LOCALAPPDATA "Android\Sdk"
$buildTools = Join-Path $sdk "build-tools\36.0.0"
$androidJar = Join-Path $sdk "platforms\android-35\android.jar"
$jbr = "C:\Program Files\Android\Android Studio\jbr"

if (-not (Test-Path $buildTools)) { throw "Не найден build-tools: $buildTools" }
if (-not (Test-Path $androidJar)) { throw "Не найден android.jar: $androidJar" }
if (-not (Test-Path (Join-Path $jbr "bin\javac.exe"))) { throw "Не найден JDK: $jbr" }

$env:JAVA_HOME = $jbr
$env:PATH = (Join-Path $jbr "bin") + ";" + $buildTools + ";" + $env:PATH

$aapt2 = Join-Path $buildTools "aapt2.exe"
$d8 = Join-Path $buildTools "d8.bat"
$zipalign = Join-Path $buildTools "zipalign.exe"
$apksigner = Join-Path $buildTools "apksigner.bat"
$javac = Join-Path $jbr "bin\javac.exe"
$jarExe = Join-Path $jbr "bin\jar.exe"
$keytool = Join-Path $jbr "bin\keytool.exe"

$build = Join-Path $project "build"
$gen = Join-Path $build "gen"
$classes = Join-Path $build "classes"
$dex = Join-Path $build "dex"
$res = Join-Path $project "res"
$manifest = Join-Path $project "AndroidManifest.xml"

function Assert-Ok([string]$step) {
    if ($LASTEXITCODE -ne 0) { throw "Ошибка на шаге: $step (код $LASTEXITCODE)" }
}

Write-Host "==> Подготовка каталогов" -ForegroundColor Cyan
if (Test-Path $build) { Remove-Item $build -Recurse -Force }
New-Item -ItemType Directory -Force -Path $build, $gen, $classes, $dex | Out-Null

# ---------- иконка ----------
Write-Host "==> Генерация иконки" -ForegroundColor Cyan
Add-Type -AssemblyName System.Drawing
function New-LauncherIcon([int]$size, [string]$path) {
    $bmp = [System.Drawing.Bitmap]::new($size, $size)
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $rect = [System.Drawing.Rectangle]::new(0, 0, $size, $size)
    $rectF = [System.Drawing.RectangleF]::new(0, 0, $size, $size)
    $c1 = [System.Drawing.Color]::FromArgb(255, 33, 118, 220)
    $c2 = [System.Drawing.Color]::FromArgb(255, 13, 71, 161)
    $brush = [System.Drawing.Drawing2D.LinearGradientBrush]::new($rect, $c1, $c2, 45.0)

    $radius = [float]($size * 0.22)
    $d = $radius * 2
    $gp = [System.Drawing.Drawing2D.GraphicsPath]::new()
    $gp.AddArc(0, 0, $d, $d, 180, 90)
    $gp.AddArc($size - $d, 0, $d, $d, 270, 90)
    $gp.AddArc($size - $d, $size - $d, $d, $d, 0, 90)
    $gp.AddArc(0, $size - $d, $d, $d, 90, 90)
    $gp.CloseFigure()
    $g.FillPath($brush, $gp)

    $font = [System.Drawing.Font]::new("Segoe UI", [float]($size * 0.40),
        [System.Drawing.FontStyle]::Bold, [System.Drawing.GraphicsUnit]::Pixel)
    $sf = [System.Drawing.StringFormat]::new()
    $sf.Alignment = [System.Drawing.StringAlignment]::Center
    $sf.LineAlignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString("81", $font, [System.Drawing.Brushes]::White, $rectF, $sf)

    $bmp.Save($path, [System.Drawing.Imaging.ImageFormat]::Png)
    $g.Dispose(); $bmp.Dispose(); $font.Dispose(); $brush.Dispose(); $gp.Dispose()
}

$iconSizes = [ordered]@{ "mdpi" = 48; "hdpi" = 72; "xhdpi" = 96; "xxhdpi" = 144; "xxxhdpi" = 192 }
foreach ($density in $iconSizes.Keys) {
    $dir = Join-Path $res "mipmap-$density"
    New-Item -ItemType Directory -Force -Path $dir | Out-Null
    New-LauncherIcon $iconSizes[$density] (Join-Path $dir "ic_launcher.png")
}

# ---------- ресурсы ----------
Write-Host "==> Компиляция ресурсов (aapt2)" -ForegroundColor Cyan
$resZip = Join-Path $build "res.zip"
& $aapt2 compile --dir $res -o $resZip
Assert-Ok "aapt2 compile"

$baseApk = Join-Path $build "base.apk"
& $aapt2 link -o $baseApk -I $androidJar --manifest $manifest -R $resZip --java $gen --auto-add-overlay
Assert-Ok "aapt2 link"

# ---------- java ----------
Write-Host "==> Компиляция Java" -ForegroundColor Cyan
$sources = @()
$sources += (Get-ChildItem (Join-Path $project "java") -Recurse -Filter *.java | ForEach-Object { $_.FullName })
$sources += (Join-Path $gen "com\shkola81\schedule\R.java")

$javacArgs = @("--release", "17", "-encoding", "UTF-8", "-classpath", $androidJar, "-d", $classes) + $sources
& $javac @javacArgs
Assert-Ok "javac"

$classesJar = Join-Path $build "classes.jar"
& $jarExe cf $classesJar -C $classes .
Assert-Ok "jar"

# ---------- dex ----------
Write-Host "==> Генерация DEX (d8)" -ForegroundColor Cyan
& $d8 --release --lib $androidJar --min-api 24 --output $dex $classesJar
Assert-Ok "d8"

# ---------- упаковка ----------
Write-Host "==> Упаковка APK" -ForegroundColor Cyan
$unsigned = Join-Path $build "unsigned.apk"
Copy-Item $baseApk $unsigned -Force
Add-Type -AssemblyName System.IO.Compression.FileSystem
$zip = [System.IO.Compression.ZipFile]::Open($unsigned, "Update")
try {
    $existing = $zip.GetEntry("classes.dex")
    if ($existing) { $existing.Delete() }
    [System.IO.Compression.ZipFileExtensions]::CreateEntryFromFile(
        $zip, (Join-Path $dex "classes.dex"), "classes.dex",
        [System.IO.Compression.CompressionLevel]::Optimal) | Out-Null
} finally {
    $zip.Dispose()
}

$aligned = Join-Path $build "aligned.apk"
& $zipalign -f -p 4 $unsigned $aligned
Assert-Ok "zipalign"

# ---------- подпись ----------
Write-Host "==> Подпись APK" -ForegroundColor Cyan
$keystore = Join-Path $project "debug.keystore"
if (-not (Test-Path $keystore)) {
    & $keytool -genkeypair -v -keystore $keystore -storepass android -keypass android `
        -alias androiddebugkey -keyalg RSA -keysize 2048 -validity 10000 `
        -dname "CN=Android Debug,O=Android,C=US"
    Assert-Ok "keytool"
}

$outApk = Join-Path $project $OutName
if (Test-Path $outApk) { Remove-Item $outApk -Force }
& $apksigner sign --ks $keystore --ks-pass pass:android --key-pass pass:android --out $outApk $aligned
Assert-Ok "apksigner sign"

& $apksigner verify --verbose $outApk
Assert-Ok "apksigner verify"

Write-Host ""
Write-Host "ГОТОВО: $outApk" -ForegroundColor Green
Write-Host ("Размер: {0:N1} МБ" -f ((Get-Item $outApk).Length / 1MB))
