Add-Type -AssemblyName System.Drawing

$miplPath = Resolve-Path ".\po-client\public\mipl.png"
$src = [System.Drawing.Image]::FromFile($miplPath)
$w = $src.Width
$h = $src.Height

# Create 256x256 square icon container
$size = 256
$bmp = New-Object System.Drawing.Bitmap $size, $size
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic
$g.PixelOffsetMode = [System.Drawing.Drawing2D.PixelOffsetMode]::HighQuality

# Clear background to transparent (outside the rounded card)
$g.Clear([System.Drawing.Color]::Transparent)

# Create rounded card path (20% corner radius)
$margin = 4
$rect = New-Object System.Drawing.Rectangle $margin, $margin, ($size - ($margin * 2) - 1), ($size - ($margin * 2) - 1)
$radius = [int]($rect.Width * 0.20)
$diameter = $radius * 2

$path = New-Object System.Drawing.Drawing2D.GraphicsPath
$path.AddArc($rect.X, $rect.Y, $diameter, $diameter, 180, 90)
$path.AddArc(($rect.Right - $diameter), $rect.Y, $diameter, $diameter, 270, 90)
$path.AddArc(($rect.Right - $diameter), ($rect.Bottom - $diameter), $diameter, $diameter, 0, 90)
$path.AddArc($rect.X, ($rect.Bottom - $diameter), $diameter, $diameter, 90, 90)
$path.CloseFigure()

# Fill white background inside the rounded card
$g.FillPath([System.Drawing.Brushes]::White, $path)

# Set clip region to rounded card path
$g.SetClip($path)

# Scale and center logo inside card with padding
$padding = [int]($size * 0.14)
$availSize = $size - ($padding * 2)
$scale = [Math]::Min([double]$availSize / $w, [double]$availSize / $h)
$nw = [int]($w * $scale)
$nh = [int]($h * $scale)
$nx = [int](($size - $nw) / 2)
$ny = [int](($size - $nh) / 2)

$g.DrawImage($src, $nx, $ny, $nw, $nh)

# Reset clip and draw subtle crisp border around rounded white card
$g.ResetClip()
$pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(40, 0, 0, 0), 1.5)
$g.DrawPath($pen, $path)

# Save to icon files
$icoPath = Join-Path (Get-Location) "app-icon.ico"
$icoWhitePath = Join-Path (Get-Location) "app-icon-white.ico"
$icoRoundedPath = Join-Path (Get-Location) "app-icon-rounded.ico"

$hIcon = $bmp.GetHicon()
$icon = [System.Drawing.Icon]::FromHandle($hIcon)

$stream = New-Object System.IO.FileStream($icoRoundedPath, [System.IO.FileMode]::Create)
$icon.Save($stream)
$stream.Close()

$stream2 = New-Object System.IO.FileStream($icoWhitePath, [System.IO.FileMode]::Create)
$icon.Save($stream2)
$stream2.Close()

$stream3 = New-Object System.IO.FileStream($icoPath, [System.IO.FileMode]::Create)
$icon.Save($stream3)
$stream3.Close()

$icon.Dispose()
$pen.Dispose()
$path.Dispose()
$bmp.Dispose()
$g.Dispose()
$src.Dispose()

Write-Host "Successfully generated desktop icon with white rounded corners at $icoRoundedPath"



