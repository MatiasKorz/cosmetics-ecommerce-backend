param([switch]$Copy)
$ErrorActionPreference = 'Stop'
function Read-AtlasUri([string]$Label) {
    $secure = Read-Host $Label -AsSecureString
    return [System.Net.NetworkCredential]::new('', $secure).Password
}
Push-Location $PSScriptRoot
$previousSource=$env:SOURCE_MONGODB_URI
$previousTarget=$env:MONGODB_URI
try {
    $env:SOURCE_MONGODB_URI=Read-AtlasUri 'URI Atlas de lectura para sample_mflix'
    if ($Copy) {
        $env:MONGODB_URI=Read-AtlasUri 'URI Atlas de escritura exclusiva para ort_pnt2_academico'
        node recover.mjs --copy
    } else {
        node recover.mjs
    }
    if($LASTEXITCODE -ne 0) { throw 'No se completo la operacion de Atlas' }
} finally {
    $env:SOURCE_MONGODB_URI=$previousSource
    $env:MONGODB_URI=$previousTarget
    Pop-Location
}
