"""Exercise the installed OCR engine on synthetic study material only."""
from pathlib import Path
from tempfile import TemporaryDirectory

import pymupdf as fitz
from PIL import Image

from app.ingestion import load_and_chunk_image


def check(directory: Path):
    with fitz.open() as pdf:
        page = pdf.new_page(width=520, height=260)
        page.insert_text((30, 55), 'Newton second law of motion', fontsize=25)
        page.insert_text((30, 105), 'Force = mass x acceleration', fontsize=24)
        page.draw_rect((30, 150, 165, 207))
        page.draw_rect((325, 150, 465, 207))
        page.draw_line((165, 178), (325, 178))
        page.insert_text((53, 186), 'Input', fontsize=24)
        page.insert_text((346, 186), 'Output', fontsize=24)
        raster = page.get_pixmap(matrix=fitz.Matrix(3, 3))
        sheet = Image.frombytes('RGB', (raster.width, raster.height), raster.samples)
    for orientation, rotation in [(1, None), (6, Image.Transpose.ROTATE_90), (8, Image.Transpose.ROTATE_270)]:
        path = directory / f'fixture-{orientation}.jpg'
        tags = Image.Exif()
        tags[274] = orientation
        pixels = sheet if rotation is None else sheet.transpose(rotation)
        pixels.save(path, quality=95, exif=tags)
        chunks = load_and_chunk_image(path)
        text = ' '.join(' '.join(c.page_content for c in chunks).lower().split())
        print(f'EXIF {orientation}  {text!r}')
        if not chunks or any(c.metadata.get('extraction') != 'ocr' for c in chunks):
            raise RuntimeError('Missing OCR provenance')
        labels = chunks[0].metadata.get('ocr_extra', '').lower()
        print(f'Additional labels for review  {labels!r}')
        for phrase in ('newton', 'force = mass x acceleration', 'input', 'output'):
            readable = text if phrase in ('newton', 'force = mass x acceleration') else text + ' ' + labels
            if phrase not in readable:
                raise RuntimeError(f'EXIF {orientation} missed {phrase!r}')


if __name__ == '__main__':
    with TemporaryDirectory() as temp:
        check(Path(temp))
