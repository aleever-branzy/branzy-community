from PIL import Image
import requests
from io import BytesIO
import os

ALLOWED_EXTENSIONS = {"png", "jpeg", "jpg", "gif", "webp"}
CONVERTED_EXTENSIONS = {"png", "gif", "webp"}


def allowed_file(filename):
    return "." in filename and filename.rsplit(".", 1)[1].lower() in ALLOWED_EXTENSIONS


def crop_image(image_from_form, size):
    # Включаем PIL для дальнейшей работы с изображением
    # image_from_form - это данные, получаемые из формы
    img = Image.open(image_from_form)
    if img.format.lower() in CONVERTED_EXTENSIONS:
        # ЕСЛИ ПОЛУЧАЕМ КАРТИНКУ PNG, ВСТАВЛЯЕМ ЕЕ НА БЕЛЫЙ ФОН
        img = img.convert("RGBA")
        bg = Image.new("RGB", img.size, (255, 255, 255))
        bg.paste(im=img, box=(0, 0))
        img = bg

    # ОБРЕЗАЕМ КАРТИНКУ
    width, height = img.size
    site = min([width, height]) / 2
    box = (width / 2 - site, height / 2 - site, width / 2 + site, height / 2 + site)
    img = img.crop(box)
    params = size, size
    img.thumbnail(params)

    return img


# не используется в Branzy
def crop_image_from_url(url, size, folder, name, thumb="False"):
    if url == "" or size == "" or folder == "" or name == "":
        return {"respond": "400"}

    headers = {
        "User-Agent": "Mozilla/5.0 (Windows NT 6.0; WOW64; rv:24.0) Gecko/20100101 Firefox/24.0"
    }
    try:
        response = requests.get(url, timeout=3, headers=headers)
        with Image.open(BytesIO(response.content)) as img:
            crop_path = crop_image(img, size)
            if thumb == "True":
                thumb_dir = os.path.join(folder, "thumb")

                if not os.path.exists(thumb_dir):
                    os.makedirs(thumb_dir)

                thumb_path = crop_image(img, 144)
    except IOError:
        crop_path = "./Share/brands/icons/basic.jpg"

    return crop_path
