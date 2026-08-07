Add-Type -AssemblyName System.Drawing

$miplPath = Resolve-Path ".\client\public\mipl.png"
$src = [System.Drawing.Image]::FromFile($miplPath)
$w = $src.Width
$h = $src.Height

# Create 256x256 square icon container preserving exact mipl.png logo image
$size = 256
$bmp = New-Object System.Drawing.Bitmap $size, $size
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::Transparent)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

# Scale mipl.png logo into 256x256 container
$scale = [Math]::Min([double]$size / $w, [double]$size / $h)
$nw = [int]($w * $scale)
$nh = [int]($h * $scale)
$nx = [int](($size - $nw) / 2)
$ny = [int](($size - $nh) / 2)

$g.DrawImage($src, $nx, $ny, $nw, $nh)

# Save to app-icon.ico
$icoPath = Join-Path (Get-Location) "app-icon.ico"
$hIcon = $bmp.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)

$stream = New-Object System.IO.FileStream($icoPath, [System.IO.FileMode]::Create)
$icon.Save($stream)
$stream.Close()

$icon.Dispose()
$bmp.Dispose()
$g.Dispose()
$src.Dispose()

Write-Host "Successfully generated app-icon.ico from mipl.png logo at $icoPath"
