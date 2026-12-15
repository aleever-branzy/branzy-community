import React, { useState, useRef, useEffect, useContext } from "react";
import rest from "../http/axios";
import AppContext from "../Context/AppContext";
import { useTranslation } from "react-i18next";
import ModalView from "../Components/ModalView";
import { extractResponseText } from "../utils/errorText";

export default function UserImage(props) {
  const { currentUser, updateUserProfileEvent } = useContext(AppContext);
  const { t } = useTranslation();

  const { showSnackbar } = props;
  const [loadValue, setLoadValue] = useState(0); // шкала загрузки progress bar
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadFileUrl, setUploadFileUrl] = useState(currentUser.userPic);
  const [showModal, setShowModal] = useState(false);
  const [zoom, setZoom] = useState(1);

  // размеры контейнера и оригинального изображения
  const [containerSize, setContainerSize] = useState({ width: 0, height: 0 });
  const [imageSize, setImageSize] = useState({ width: 0, height: 0 });

  // смещение изображения внутри окна превью
  const [imageOffset, setImageOffset] = useState({ x: 0, y: 0 });

  // drag-состояние
  const [isDragging, setIsDragging] = useState(false);
  const dragStartRef = useRef({ x: 0, y: 0 });
  const offsetStartRef = useRef({ x: 0, y: 0 });

  const previewContainerRef = useRef(null);
  const uploadImageRef = useRef();

  const imageMimeType = /image\/(png|jpg|jpeg)/i;

  function openModal() {
    setUploadFile(null);
    setUploadFileUrl(currentUser.userPic);
    setZoom(1);
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
    setIsDragging(false);
  }

  function preloadPic(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) {
      return;
    }
    if (!file.type.match(imageMimeType)) {
      return;
    }
    setUploadFileUrl(null);
    setUploadFile(file);
    setZoom(1);
    setImageSize({ width: 0, height: 0 });
    setLoadValue(0);
    event.target.value = "";
  }

  useEffect(
    function () {
      let fileReader;
      let isCancel = false;
      if (uploadFile) {
        fileReader = new FileReader();
        fileReader.onload = function (e) {
          const result = e.target && e.target.result;
          if (result && !isCancel) {
            setUploadFileUrl(result);
          }
        };
        fileReader.readAsDataURL(uploadFile);
      }
      return function () {
        isCancel = true;
        if (fileReader && fileReader.readyState === 1) {
          fileReader.abort();
        }
      };
    },
    [uploadFile],
  );

  // Keep the crop coordinates in sync with the responsive preview.
  useEffect(function () {
    const container = previewContainerRef.current;
    if (!showModal || !container) return;
    function measure() {
      setContainerSize({ width: container.clientWidth, height: container.clientHeight });
    }
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(container);
    return function () { observer.disconnect(); };
  }, [showModal]);

  function handleImageLoad(e) {
    setImageSize({ width: e.target.naturalWidth, height: e.target.naturalHeight });
  }

  function clampOffset(offset, scale) {
    return {
      x: Math.min(0, Math.max(containerSize.width - imageSize.width * scale, offset.x)),
      y: Math.min(0, Math.max(containerSize.height - imageSize.height * scale, offset.y)),
    };
  }

  const baseScale = imageSize.width && imageSize.height && containerSize.width && containerSize.height
    ? Math.max(containerSize.width / imageSize.width, containerSize.height / imageSize.height)
    : 0;
  const displayScale = baseScale * zoom;

  useEffect(function () {
    if (!baseScale) return;
    setImageOffset({
      x: (containerSize.width - imageSize.width * baseScale) / 2,
      y: (containerSize.height - imageSize.height * baseScale) / 2,
    });
    setZoom(1);
  }, [imageSize.width, imageSize.height, containerSize.width, containerSize.height, baseScale]);

  function handleZoom(e) {
    const nextZoom = Number(e.target.value);
    const ratio = nextZoom / zoom;
    setImageOffset(clampOffset({
      x: containerSize.width / 2 - (containerSize.width / 2 - imageOffset.x) * ratio,
      y: containerSize.height / 2 - (containerSize.height / 2 - imageOffset.y) * ratio,
    }, baseScale * nextZoom));
    setZoom(nextZoom);
  }

  function handlePointerDown(e) {
    if (!uploadFileUrl || !displayScale || e.button !== 0) return;
    e.preventDefault();
    e.currentTarget.setPointerCapture(e.pointerId);
    setIsDragging(true);
    dragStartRef.current = { x: e.clientX, y: e.clientY };
    offsetStartRef.current = { ...imageOffset };
  }

  function handlePointerMove(e) {
    if (!isDragging) return;
    setImageOffset(clampOffset({
      x: offsetStartRef.current.x + e.clientX - dragStartRef.current.x,
      y: offsetStartRef.current.y + e.clientY - dragStartRef.current.y,
    }, displayScale));
  }

  // получаем файл с учетом текущего положения изображения в окне превью
  function getCroppedFile() {
    return new Promise(function (resolve) {
      if (!uploadFile || !uploadFileUrl) {
        resolve(null);
        return;
      }

      const img = new Image();
      img.onload = function () {
        const naturalWidth = img.naturalWidth;
        const naturalHeight = img.naturalHeight;

        const containerWidth = containerSize.width;
        const containerHeight = containerSize.height;

        if (!containerWidth || !containerHeight) {
          resolve(uploadFile);
          return;
        }

        // тот же scale, что и при отрисовке
        const scale = Math.max(
          containerWidth / naturalWidth,
          containerHeight / naturalHeight,
        ) * zoom;

        const offsetX = imageOffset.x;
        const offsetY = imageOffset.y;

        // область кропа в координатах исходного изображения
        let sx = (0 - offsetX) / scale;
        let sy = (0 - offsetY) / scale;
        let sSize = containerWidth / scale; // контейнер квадратный из-за aspect-square

        // подстраховка по высоте, если вдруг не квадрат
        const sSizeY = containerHeight / scale;
        if (sSizeY < sSize) {
          sSize = sSizeY;
        }

        // защита от выхода за границы
        if (sx < 0) {
          sx = 0;
        }
        if (sy < 0) {
          sy = 0;
        }
        if (sx + sSize > naturalWidth) {
          sSize = naturalWidth - sx;
        }
        if (sy + sSize > naturalHeight) {
          sSize = naturalHeight - sy;
        }

        const canvas = document.createElement("canvas");
        canvas.width = sSize;
        canvas.height = sSize;
        const ctx = canvas.getContext("2d");

        if (!ctx) {
          resolve(uploadFile);
          return;
        }

        ctx.drawImage(img, sx, sy, sSize, sSize, 0, 0, sSize, sSize);

        canvas.toBlob(
          function (blob) {
            if (!blob) {
              resolve(uploadFile);
              return;
            }
            const croppedFile = new File([blob], uploadFile.name, {
              type: blob.type || uploadFile.type || "image/jpeg",
            });
            resolve(croppedFile);
          },
          uploadFile.type || "image/jpeg",
          0.95,
        );
      };
      img.onerror = function () {
        resolve(uploadFile);
      };
      img.src = uploadFileUrl;
    });
  }

  async function uploadPic() {
    if (!uploadFile) {
      return;
    }

    setLoadValue(0);

    const fileToUpload = await getCroppedFile();
    if (!fileToUpload) {
      return;
    }

    const formData = new FormData();
    formData.append("userPic", fileToUpload, fileToUpload.name);

    rest
      .post("/update_user_pic", formData, {
        onUploadProgress: function (progressEvent) {
          if (!progressEvent.total) {
            return;
          }
          const value = (progressEvent.loaded / progressEvent.total) * 100;
          setLoadValue(value);
        },
      })
      .then(function (resp) {
        showSnackbar(
          extractResponseText(resp && resp.data, t("globalSettings.userImage.notifications.uploaded", "Profile photo updated")),
        );
        updateUserProfileEvent({ userPic: resp.data.imgPath });
        closeModal();
      });
  }

  return (
    <>
      <div className="flex items-center gap-x-6">
        <div className="shrink-0">
          <div className="content-wrapper bg-slate-50 dark:bg-gray-900 transition-colors duration-300 rounded-xl">
            <button
              type="button"
              aria-label={t("globalSettings.userImage.actions.change", "Change picture")}
              className="relative h-32 w-32 cursor-pointer overflow-hidden rounded-xl border border-gray-200 shadow-sm shadow-slate-200/70 transition-opacity hover:opacity-85 dark:border-gray-800 dark:shadow-slate-950/70"
              onClick={openModal}
            >
              {currentUser.userPic ? (
                  <img
                    src={currentUser.userPic}
                  alt={t("globalSettings.userImage.accessibility.avatar", "User avatar")}
                  className="h-full w-full object-cover"
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center bg-gray-200 text-lg font-medium text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                  {currentUser.name
                    ? currentUser.name.charAt(0).toUpperCase()
                    : "?"}
                </div>
              )}
            </button>
          </div>
        </div>
      </div>

      {showModal ? (
        <ModalView
          onClose={closeModal}
          title={t("globalSettings.userImage.modal.title", "Select picture")}
          variant="auto"
          smWidth="min(38rem, calc(100vw - 2rem))"
          maxWidthClass="sm:max-w-[38rem]"
          footer={
            <div className="flex items-center justify-end gap-3">
              <button
                type="button"
                className="inline-flex cursor-pointer items-center rounded-2xl bg-indigo-600 px-4 py-2 text-sm font-medium text-white shadow-sm transition-colors duration-200 hover:bg-indigo-700 active:scale-[0.99] disabled:cursor-not-allowed disabled:opacity-50 dark:bg-indigo-500 dark:hover:bg-indigo-600"
                onClick={uploadPic}
                disabled={!uploadFile || !uploadFileUrl || !displayScale}
              >
                {t("globalSettings.userImage.actions.save", "Save")}
              </button>
            </div>
          }
        >
          <div className="content-wrapper space-y-4">
            {/* Превью: фиксированный квадрат, двигаем внутри картинку */}
            <div
              ref={previewContainerRef}
              className="relative mx-auto aspect-square w-full max-w-[min(100%,28rem,50dvh)] touch-none overflow-hidden rounded-xl bg-slate-100 shadow-sm dark:bg-gray-800"
              onPointerDown={handlePointerDown}
              onPointerMove={handlePointerMove}
              onPointerUp={() => setIsDragging(false)}
              onPointerCancel={() => setIsDragging(false)}
              onLostPointerCapture={() => setIsDragging(false)}
            >
              {uploadFileUrl ? (
                <img
                  src={uploadFileUrl}
                  alt={t("globalSettings.userImage.accessibility.preview", "Preview")}
                  draggable={false}
                  onLoad={handleImageLoad}
                  className="absolute select-none"
                  style={{
                    left: imageOffset.x,
                    top: imageOffset.y,
                    width: imageSize.width * displayScale,
                    height: imageSize.height * displayScale,
                    maxWidth: "none",
                    cursor: isDragging ? "grabbing" : "grab",
                  }}
                />
              ) : (
                <div className="flex h-full w-full items-center justify-center text-sm text-slate-500 dark:text-slate-400">
                  {t("globalSettings.userImage.modal.noImage", "No image selected")}
                </div>
              )}
            </div>

            {uploadFileUrl && displayScale > 0 && (
              <div className="mx-auto w-full max-w-md space-y-2">
                <p className="text-center text-sm text-slate-500 dark:text-slate-400">
                  {t("globalSettings.userImage.modal.dragHint", "Drag the picture to position it")}
                </p>
                <label className="flex items-center gap-3 text-sm text-slate-600 dark:text-slate-300">
                  <span>{t("globalSettings.userImage.modal.zoom", "Zoom")}</span>
                  <input type="range" min="1" max="3" step="0.01" value={zoom} onChange={handleZoom} className="w-full accent-indigo-600" />
                </label>
              </div>
            )}

            {/* Кнопка выбора файла */}
            <div className="flex justify-center">
              <button
                type="button"
                className="inline-flex cursor-pointer items-center rounded-2xl bg-slate-100 px-4 py-2 text-sm font-medium text-slate-800 shadow-sm transition-colors duration-200 hover:bg-slate-200 active:scale-[0.99] dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
                onClick={function () {
                  if (uploadImageRef.current) {
                    uploadImageRef.current.click();
                  }
                }}
              >
                {t("globalSettings.userImage.modal.selectButton", "Select picture")}
              </button>

              <input
                type="file"
                accept="image/*"
                ref={uploadImageRef}
                onChange={preloadPic}
                className="hidden"
              />
            </div>

            {/* Прогресс-бар */}
            {loadValue > 0 && <div className="mt-2">
              <div className="h-2 w-full rounded-full bg-slate-200 dark:bg-gray-800">
                <div
                  className="h-2 rounded-full bg-indigo-600 transition-[width] duration-150 ease-linear dark:bg-indigo-500"
                  style={{ width: loadValue + "%" }}
                />
              </div>
            </div>}
          </div>
        </ModalView>
      ) : null}
    </>
  );
}
