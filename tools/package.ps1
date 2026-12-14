# Run after npm run build and node tools/verify.cjs. Use a new filename for each build.
param([string]$Suffix = '')
$ErrorActionPreference = 'Stop'
if ($Suffix -and $Suffix -notmatch '^[a-zA-Z0-9-]+$') { throw 'Invalid filename suffix' }
Set-Location -LiteralPath (Split-Path -Parent $PSScriptRoot)
$version = (Get-Content package.json -Raw | ConvertFrom-Json).version
if ($version -notmatch '^[0-9a-zA-Z.-]+$') { throw 'Invalid version' }
$root = (Resolve-Path -LiteralPath dist).Path
$name = "gravity-shift-$version$Suffix.zip"
$target = Join-Path 'artifacts' $name
if ((Test-Path -LiteralPath $target) -or (Test-Path -LiteralPath "$target.sha256")) {
    throw 'Existing package found. Choose a new -Suffix.'
}
$files = @(Get-ChildItem -LiteralPath $root -Recurse -File)
if ($files.Count -ne 18) { throw 'Unexpected file count' }
[void](New-Item -ItemType Directory -Path artifacts -Force)
[System.IO.Compression.ZipFile]::CreateFromDirectory($root, (Join-Path $PWD.Path $target))
$archive = [System.IO.Compression.ZipFile]::OpenRead((Join-Path $PWD.Path $target))
try {
    if ($archive.Entries.Count -ne $files.Count) { throw 'Incorrect ZIP entry count' }
    foreach ($file in $files) {
        $relative = $file.FullName.Substring($root.Length + 1).Replace('\','/')
        $stream = $archive.GetEntry($relative).Open()
        try {
            $value = (Get-FileHash -Algorithm SHA256 -InputStream $stream).Hash
            if ($value -ne (Get-FileHash -Algorithm SHA256 -LiteralPath $file.FullName).Hash) {
                throw "Archive hash mismatch for $relative"
            }
        } finally { $stream.Dispose() }
    }
} finally { $archive.Dispose() }
$hash = (Get-FileHash -Algorithm SHA256 -LiteralPath $target).Hash.ToLowerInvariant()
"$hash  $name" | Set-Content -LiteralPath "$target.sha256" -Encoding ascii
Get-Item -LiteralPath $target | Select-Object Name, Length
Write-Output "$hash - $($files.Count) verified entries"
