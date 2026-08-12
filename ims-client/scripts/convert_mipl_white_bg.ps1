Add-Type -AssemblyName System.Drawing

$filePath = Resolve-Path ".\po-client\public\mipl.png"
$src = [System.Drawing.Image]::FromFile($filePath)
$w = $src.Width
$h = $src.Height

# Create a new bitmap filled with solid white background
$bmp = New-Object System.Drawing.Bitmap $w, $h
$g = [System.Drawing.Graphics]::FromImage($bmp)
$g.Clear([System.Drawing.Color]::White)
$g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::HighQuality
$g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

# Draw original image on top of solid white background
$g.DrawImage($src, 0, 0, $w, $h)

$src.Dispose()
$g.Dispose()

# Save to temporary path first, then overwrite mipl.png
$tempPath = Resolve-Path ".\po-client\public"
$tempFile = Join-Path $tempPath "mipl_white.png"
$bmp.Save($tempFile, [System.Drawing.Imaging.ImageFormat]::Png)
$bmp.Dispose()

Remove-Item $filePath -Force
Move-Item $tempFile $filePath -Force

Write-Host "Successfully converted po-client/public/mipl.png to have a solid white background."
