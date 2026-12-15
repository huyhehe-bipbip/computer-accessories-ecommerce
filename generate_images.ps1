Add-Type -AssemblyName System.Drawing

$baseDir = Join-Path $PSScriptRoot "CODE\EcommerceAPI\wwwroot\images"
$catDir  = Join-Path $baseDir "categories"
$prodDir = Join-Path $baseDir "products"

New-Item -ItemType Directory -Force -Path $catDir, $prodDir | Out-Null

function New-TechGearImage {
    param(
        [string]$FilePath,
        [string]$Badge,
        [string]$Title,
        [int]$Width = 600,
        [int]$Height = 450
    )

    $bmp = New-Object System.Drawing.Bitmap($Width, $Height)
    $g   = [System.Drawing.Graphics]::FromImage($bmp)
    $g.SmoothingMode     = [System.Drawing.Drawing2D.SmoothingMode]::AntiAlias
    $g.TextRenderingHint = [System.Drawing.Text.TextRenderingHint]::ClearTypeGridFit

    $bgBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(15, 23, 42))
    $g.FillRectangle($bgBrush, 0, 0, $Width, $Height)

    $redBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(220, 38, 38))
    $g.FillRectangle($redBrush, 0, 0, $Width, 10)

    $borderPen = New-Object System.Drawing.Pen([System.Drawing.Color]::FromArgb(51, 65, 85), 2)
    $g.DrawRectangle($borderPen, 1, 1, ($Width - 3), ($Height - 3))

    $g.FillRectangle($redBrush, 36, 36, 170, 30)
    $badgeFont  = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
    $whiteBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::White)
    $mutedBrush = New-Object System.Drawing.SolidBrush([System.Drawing.Color]::FromArgb(148, 163, 184))
    $g.DrawString($Badge.ToUpper(), $badgeFont, $whiteBrush, 46, 41)

    $titleFont = New-Object System.Drawing.Font("Segoe UI", 20, [System.Drawing.FontStyle]::Bold)
    $rectWidth = [float]($Width - 72)
    $rect      = New-Object System.Drawing.RectangleF(36.0, 110.0, $rectWidth, 220.0)
    $format    = New-Object System.Drawing.StringFormat
    $format.Alignment     = [System.Drawing.StringAlignment]::Near
    $format.LineAlignment = [System.Drawing.StringAlignment]::Center
    $g.DrawString($Title, $titleFont, $whiteBrush, $rect, $format)

    $footerFont = New-Object System.Drawing.Font("Segoe UI", 11, [System.Drawing.FontStyle]::Bold)
    $footerY    = [float]($Height - 48)
    $g.DrawString("TECHGEAR GAMING STORE", $footerFont, $mutedBrush, 36.0, $footerY)

    $bmp.Save($FilePath, [System.Drawing.Imaging.ImageFormat]::Png)

    $g.Dispose()
    $bmp.Dispose()
}

$categories = @(
    @{ file = "keyboards.png";   title = "KEYBOARDS`nMechanical & Optical" },
    @{ file = "gaming-mice.png"; title = "GAMING MICE`nUltra-Light Esports" },
    @{ file = "headsets.png";    title = "HEADSETS`nWireless & Spatial Audio" },
    @{ file = "monitors.png";    title = "MONITORS`n240Hz OLED & Fast IPS" },
    @{ file = "controllers.png"; title = "CONTROLLERS`nPro PC & Console Pads" },
    @{ file = "accessories.png"; title = "ACCESSORIES`nPads, Decks & Cables" }
)

foreach ($c in $categories) {
    New-TechGearImage -FilePath (Join-Path $catDir $c.file) -Badge "CATEGORY" -Title $c.title -Width 600 -Height 400
}

$products = @(
    @{ file = "keychron-q1-pro.png";            cat = "KEYBOARDS";   title = "Keychron Q1 Pro`nQMK/VIA Wireless Custom" },
    @{ file = "logitech-g-pro-x-tkl.png";       cat = "KEYBOARDS";   title = "Logitech G Pro X TKL`nLightspeed Wireless" },
    @{ file = "razer-huntsman-v3-pro.png";      cat = "KEYBOARDS";   title = "Razer Huntsman V3 Pro`nTenkeyless Analog Optical" },
    @{ file = "asus-rog-azoth.png";             cat = "KEYBOARDS";   title = "ASUS ROG Azoth`n75% OLED Custom Keyboard" },

    @{ file = "logitech-gpx-superlight-2.png";  cat = "GAMING MICE"; title = "Logitech G Pro X`nSuperlight 2 Lightspeed" },
    @{ file = "razer-viper-v3-pro.png";         cat = "GAMING MICE"; title = "Razer Viper V3 Pro`n8000Hz Esports Mouse" },
    @{ file = "asus-rog-harpe-ace.png";         cat = "GAMING MICE"; title = "ASUS ROG Harpe Ace`nAim Lab Edition Wireless" },
    @{ file = "pulsar-x2v2.png";                cat = "GAMING MICE"; title = "Pulsar X2V2 Wireless`n53g Esports Mouse" },

    @{ file = "hyperx-cloud-3-wireless.png";    cat = "HEADSETS";    title = "HyperX Cloud III`n120H Wireless Headset" },
    @{ file = "steelseries-arctis-nova-pro.png";cat = "HEADSETS";    title = "SteelSeries Arctis`nNova Pro Wireless ANC" },
    @{ file = "logitech-g733.png";              cat = "HEADSETS";    title = "Logitech G733`nLightspeed RGB Wireless" },
    @{ file = "razer-blackshark-v2-pro.png";    cat = "HEADSETS";    title = "Razer BlackShark V2 Pro`n2023 Esports Edition" },

    @{ file = "lg-ultragear-27gr95qe.png";      cat = "MONITORS";    title = "LG UltraGear 27GR95QE`n27`" QHD 240Hz OLED" },
    @{ file = "asus-rog-pg27aqdm.png";          cat = "MONITORS";    title = "ASUS ROG Swift PG27AQDM`n27`" 1440p 240Hz OLED" },
    @{ file = "samsung-odyssey-g7.png";         cat = "MONITORS";    title = "Samsung Odyssey G7`n28`" 4K UHD IPS 144Hz" },
    @{ file = "benq-zowie-xl2546k.png";         cat = "MONITORS";    title = "BenQ ZOWIE XL2546K`n24.5`" 240Hz DyAc+" },

    @{ file = "sony-dualsense.png";             cat = "CONTROLLERS"; title = "Sony DualSense`nWireless Controller" },
    @{ file = "sony-dualsense-edge.png";        cat = "CONTROLLERS"; title = "Sony DualSense Edge`nPro Wireless Controller" },
    @{ file = "xbox-wireless-controller.png";   cat = "CONTROLLERS"; title = "Xbox Wireless Controller`nCarbon Black + USB-C" },
    @{ file = "8bitdo-ultimate-24g.png";        cat = "CONTROLLERS"; title = "8BitDo Ultimate 2.4G`nHall Effect + Dock" },

    @{ file = "artisan-zero-xl.png";            cat = "ACCESSORIES"; title = "Artisan Ninja FX Zero`nSoft XL Mousepad" },
    @{ file = "elgato-stream-deck-mk2.png";     cat = "ACCESSORIES"; title = "Elgato Stream Deck MK.2`n15 LCD Studio Keys" },
    @{ file = "keychron-coiled-cable.png";      cat = "ACCESSORIES"; title = "Keychron Coiled Aviator`nUSB-C Custom Cable" },
    @{ file = "asus-rog-herculx.png";           cat = "ACCESSORIES"; title = "ASUS ROG Herculx`nARGB Anti-Sag GPU Holder" }
)

foreach ($p in $products) {
    New-TechGearImage -FilePath (Join-Path $prodDir $p.file) -Badge $p.cat -Title $p.title -Width 640 -Height 480
}

Write-Host "Generated 6 category images and 24 product images in $baseDir" -ForegroundColor Green