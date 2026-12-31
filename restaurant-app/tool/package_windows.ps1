$ErrorActionPreference = 'Stop'

$projectRoot = [System.IO.Path]::GetFullPath((Join-Path $PSScriptRoot '..'))
$releaseDir = Join-Path $projectRoot 'build\windows\x64\runner\Release'
$packageDir = Join-Path $projectRoot 'build\windows-package'
$supportDir = Join-Path $packageDir 'support'
$archivePath = Join-Path $projectRoot 'build\restaurant-app-windows.zip'

foreach ($required in @('restaurant_app.exe', 'restaurant_app_launcher.exe', 'flutter_windows.dll', 'data')) {
  if (-not (Test-Path -LiteralPath (Join-Path $releaseDir $required))) {
    throw "Missing $required in $releaseDir. Run flutter build windows --release first."
  }
}

$resolvedPackage = [System.IO.Path]::GetFullPath($packageDir)
$resolvedBuild = [System.IO.Path]::GetFullPath((Join-Path $projectRoot 'build'))
if (-not $resolvedPackage.StartsWith($resolvedBuild + [System.IO.Path]::DirectorySeparatorChar,
    [System.StringComparison]::OrdinalIgnoreCase)) {
  throw 'Package path is outside the project build directory.'
}

if (Test-Path -LiteralPath $packageDir) {
  Remove-Item -LiteralPath $packageDir -Recurse -Force
}
New-Item -ItemType Directory -Path $supportDir -Force | Out-Null

Copy-Item -LiteralPath (Join-Path $releaseDir 'restaurant_app_launcher.exe') `
  -Destination (Join-Path $packageDir 'restaurant_app.exe')

Get-ChildItem -LiteralPath $releaseDir | Where-Object {
  $_.Name -ne 'restaurant_app_launcher.exe' -and
  $_.Extension -notin @('.lib', '.exp', '.pdb')
} | ForEach-Object {
  Copy-Item -LiteralPath $_.FullName -Destination $supportDir -Recurse
}

Compress-Archive -Path (Join-Path $packageDir '*') -DestinationPath $archivePath -Force
Write-Output "Package: $packageDir"
Write-Output "Archive: $archivePath"
