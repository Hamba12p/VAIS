$ErrorActionPreference = 'Stop'
$ownerEmail = Read-Host 'Owner email address'
$ownerPassword = Read-Host 'Owner password (at least 12 characters)' -AsSecureString
$passwordPointer = [Runtime.InteropServices.Marshal]::SecureStringToBSTR($ownerPassword)
try {
    $env:SUPERIOR_SETUP_EMAIL = $ownerEmail
    $env:SUPERIOR_SETUP_PASSWORD = [Runtime.InteropServices.Marshal]::PtrToStringBSTR($passwordPointer)
    node scripts/superior/create-owner.mjs
    if ($LASTEXITCODE -ne 0) { throw 'Owner setup did not complete.' }
} finally {
    Remove-Item Env:SUPERIOR_SETUP_PASSWORD -ErrorAction SilentlyContinue
    Remove-Item Env:SUPERIOR_SETUP_EMAIL -ErrorAction SilentlyContinue
    [Runtime.InteropServices.Marshal]::ZeroFreeBSTR($passwordPointer)
    $ownerPassword.Dispose()
}
