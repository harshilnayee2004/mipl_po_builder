Add-Type -AssemblyName System.Drawing
$pngPath = Resolve-Path ".\po-client\public\icon-512.png"
$bmp = [System.Drawing.Bitmap]::FromFile($pngPath)
$hIcon = $bmp.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)
$icoPath = Join-Path (Get-Location) "app-icon.ico"
$stream = New-Object System.IO.FileStream($icoPath, [System.IO.FileMode]::Create)
$icon.Save($stream)
$stream.Close()
$icon.Dispose()
$bmp.Dispose()
Write-Host "Generated app-icon.ico successfully at $icoPath"
