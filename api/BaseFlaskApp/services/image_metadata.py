"""Image dimensions and thumbnails for file attachments.

The original file is never modified.  EXIF orientation is applied only while
reading dimensions and building a preview, so the UI can reserve the correct
space and previews never crop photos.
"""

from PIL import Image, ImageOps
from pillow_heif import register_heif_opener


# Pillow does not decode HEIC/HEIF by itself. Register the decoder once when
# this service is imported so both metadata extraction and thumbnail creation
# can use the existing Image.open() code path for iPhone photos.
register_heif_opener()


def extract_image_meta(source):
    """Return display dimensions after EXIF orientation, or an empty dict."""
    try:
        with Image.open(source) as image:
            oriented = ImageOps.exif_transpose(image)
            width, height = oriented.size
            if width <= 0 or height <= 0:
                return {}
            return {"imageWidth": int(width), "imageHeight": int(height)}
    except Exception:
        return {}


def build_image_thumbnail(source, max_side=400):
    """Build a non-cropped, EXIF-corrected preview image."""
    with Image.open(source) as opened:
        image = ImageOps.exif_transpose(opened)
        image.thumbnail((max_side, max_side), Image.Resampling.LANCZOS)
        if image.mode != "RGB":
            if image.mode in ("RGBA", "LA"):
                background = Image.new("RGB", image.size, "white")
                background.paste(image, mask=image.getchannel("A"))
                image = background
            else:
                image = image.convert("RGB")
        return image.copy()
