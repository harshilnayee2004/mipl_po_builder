Add-Type -AssemblyName System.Drawing
$imgPath = Resolve-Path ".\public\mipl.png"
$src = [System.Drawing.Image]::FromFile($imgPath)
$w = $src.Width
$h = $src.Height

function Make-SquarePng($size, $outputPath) {
    $bmp = New-Object System.Drawing.Bitmap $size, $size
    $g = [System.Drawing.Graphics]::FromImage($bmp)
    $g.Clear([System.Drawing.Color]::Transparent)
    $g.SmoothingMode = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.InterpolationMode = [System.Drawing.Drawing2D.InterpolationMode]::HighQualityBicubic

    # Create rounded rectangle graphics path
    $radius = [int]($size * 0.20)
    $diameter = $radius * 2
    $path = New-Object System.Drawing.Drawing2D.GraphicsPath
    $rect = New-Object System.Drawing.Rectangle 0, 0, ($size - 1), ($size - 1)
    
    $path.AddArc($rect.X, $rect.Y, $diameter, $diameter, 180, 90)
    $path.AddArc(($rect.Right - $diameter), $rect.Y, $diameter, $diameter, 270, 90)
    $path.AddArc(($rect.Right - $diameter), ($rect.Bottom - $diameter), $diameter, $diameter, 0, 90)
    $path.AddArc($rect.X, ($rect.Bottom - $diameter), $diameter, $diameter, 90, 90)
    $path.CloseFigure()

    # Fill white background inside rounded card
    $g.FillPath([System.Drawing.Brushes]::White, $path)

    # Set clip region to rounded path
    $g.SetClip($path)

    # Scale and center company logo inside rounded card with padding
    $padding = [int]($size * 0.08)
    $availSize = $size - ($padding * 2)
    $scale = [Math]::Min([double]$availSize / $w, [double]$availSize / $h)
    $nw = [int]($w * $scale)
    $nh = [int]($h * $scale)
    $nx = [int](($size - $nw) / 2)
    $ny = [int](($size - $nh) / 2)

    $g.DrawImage($src, $nx, $ny, $nw, $nh)

    # Reset clip and draw subtle border outline
    $g.ResetClip()
    $pen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(40, 0, 0, 0), 2.0)
    $g.DrawPath($pen, $path)

    $bmp.Save($outputPath, [System.Drawing.Imaging.ImageFormat]::Png)
    $pen.Dispose()
    $path.Dispose()
    $g.Dispose()
    $bmp.Dispose()
    Write-Host "Created $outputPath ($size x $size) with rounded corners"
}

Make-SquarePng 192 ".\public\icon-192.png"
Make-SquarePng 512 ".\public\icon-512.png"
$src.Dispose()
