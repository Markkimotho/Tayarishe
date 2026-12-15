"""Export the hummingbird to app, PWA and sign-in sizes.

Run with Pillow, rsvg-convert and the mobile Manrope dependency installed.
Edit frontend/public/favicon.svg to change the shape everywhere.
"""
from io import BytesIO
from pathlib import Path
import subprocess

from PIL import Image, ImageDraw, ImageFont

ROOT = Path(__file__).resolve().parents[2]
FONT = ROOT / 'mobile/node_modules/@expo-google-fonts/manrope/800ExtraBold/Manrope_800ExtraBold.ttf'
PUBLIC = ROOT / 'frontend/public'
MOBILE = ROOT / 'mobile/assets/images'
BRAND = PUBLIC / 'brand'
PAPER = '#e1fff0'


def mark(size):
    svg = PUBLIC / 'favicon.svg'
    png = subprocess.check_output(['rsvg-convert', '-w', str(size * 2), str(svg)])
    return Image.open(BytesIO(png)).resize((size, size), Image.Resampling.LANCZOS)


def tile(size, fraction, paper=True):
    icon = Image.new('RGBA', (size, size), PAPER if paper else (0, 0, 0, 0))
    width = round(size * fraction)
    inset = (size - width) // 2
    icon.alpha_composite(mark(width), (inset, inset))
    return icon.convert('RGB') if paper else icon


def logo(text_colour):
    height = 144
    font = ImageFont.truetype(str(FONT), 92)
    label = 'Tayarishe'
    left, top, right, bottom = font.getbbox(label)
    image = Image.new('RGBA', (height + 32 + right - left, height))
    image.alpha_composite(mark(height))
    ImageDraw.Draw(image).text((height + 21 - left, (height - bottom - top) // 2),
                               label, font=font, fill=text_colour)
    return image


if __name__ == '__main__':
    logo('#172c2b').save(BRAND / 'logo.png', optimize=True)
    logo('#eefaf7').save(BRAND / 'logo-dark.png', optimize=True)
    mark(192).save(BRAND / 'mark.png', optimize=True)
    mark(256).save(MOBILE / 'mark.png', optimize=True)
    for size, file in [(192, 'icon-192'), (512, 'icon-512'), (180, 'apple-touch-icon'), (512, 'maskable-512')]:
        tile(size, .59 if file.startswith('maskable') else .81).save(PUBLIC / 'icons' / (file + '.png'))
    tile(1024, .81).save(MOBILE / 'icon.png')
    tile(64, .85).save(MOBILE / 'favicon.png')
    Image.new('RGB', (1024, 1024), PAPER).save(MOBILE / 'android-icon-background.png')
    adaptive = tile(1024, .47, paper=False)
    adaptive.save(MOBILE / 'android-icon-foreground.png')
    monochrome = Image.new('RGBA', adaptive.size, 'white')
    monochrome.putalpha(adaptive.getchannel('A'))
    monochrome.save(MOBILE / 'android-icon-monochrome.png')
    mark(1024).save(MOBILE / 'splash-icon.png')
