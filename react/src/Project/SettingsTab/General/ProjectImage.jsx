import React, { useState, useRef, useEffect } from "react";
import rest from "../../../http/axios";
import { MdImageSearch } from "react-icons/md";
import { useTranslation } from "react-i18next";

export default function ProjectImage(props) {
  const { t } = useTranslation();
  const isEmbedded = props && props.embedded === true;
  const [loadValue, setLoadValue] = useState(0);
  const [showCover, setShowCover] = useState(false);
  const [uploadFile, setUploadFile] = useState(null);
  const [uploadFileUrl, setUploadFileUrl] = useState(props.projectPic);
  const [showModal, setShowModal] = useState(false);
  const uploadImageRef = useRef();

  const imageMimeType = /image\/(png|jpg|jpeg)/i;

  function openModal() {
    setShowModal(true);
  }

  function closeModal() {
    setShowModal(false);
  }

  function preloadPic(event) {
    const file =
      event && event.target && event.target.files
        ? event.target.files[0]
        : null;
    if (!file) return;
    if (!file.type.match(imageMimeType)) {
      return;
    }
    setUploadFile(file);
  }

  useEffect(
    function () {
      var fileReader;
      var isCancel = false;
      if (uploadFile) {
        fileReader = new FileReader();
        fileReader.onload = function (e) {
          const result = e && e.target ? e.target.result : null;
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
    [uploadFile]
  );

  useEffect(
    function () {
      if (!uploadFile) setUploadFileUrl(props.projectPic);
    },
    [props.projectPic, uploadFile]
  );

  function uploadPic() {
    if (uploadFile) {
      const formData = new FormData();
      formData.append("projectPic", uploadFile, uploadFile.name);
      formData.append("projectId", props.projectId);

      rest
        .post("/update_project_pic", formData, {
          onUploadProgress: function (progressEvent) {
            const loaded =
              progressEvent && progressEvent.loaded ? progressEvent.loaded : 0;
            const total =
              progressEvent && progressEvent.total ? progressEvent.total : 1;
            const value = (loaded / total) * 100;
            setLoadValue(value);
          },
        })
        .then(function (resp) {
          const rsp = resp && resp.data ? resp.data : {};
          const imgPath = rsp && typeof rsp.imgPath === "string" ? rsp.imgPath : "";
          const message =
            rsp && typeof rsp.message === "string" ? rsp.message : "";

          if (imgPath) {
            setUploadFileUrl(imgPath);
            setUploadFile(null);
          }

          props.adoptProjectPicEvent(imgPath, message);
          setLoadValue(0);
          closeModal();
        });
    }
  }

  return (
    <section
      className={
        isEmbedded
          ? ""
          : "rounded-2xl border border-gray-200 bg-slate-50 p-4 shadow-sm transition-colors duration-300 dark:border-gray-700 dark:bg-gray-900"
      }
    >
      <div
        className="relative aspect-[4/3] w-full overflow-hidden rounded-xl border border-gray-200 bg-slate-100 bg-cover bg-center shadow-sm shadow-slate-200/70 transition-colors duration-300 dark:border-gray-800 dark:bg-gray-800 dark:shadow-slate-950/70"
        style={{ backgroundImage: `url(${props.projectPic})` }}
        onMouseEnter={function () {
          setShowCover(true);
        }}
        onMouseLeave={function () {
          setShowCover(false);
        }}
        onClick={openModal}
      >
        {showCover ? (
          <div
            className="absolute inset-0 flex cursor-pointer items-center justify-center bg-gray-900/40 transition-colors duration-300"
            onClick={openModal}
          >
            <MdImageSearch className="h-8 w-8 text-slate-50" />
          </div>
        ) : null}
      </div>

      {showModal ? (
        <div className="fixed inset-0 z-50 flex items-center justify-center">
          <div
            className="absolute inset-0 bg-gray-900/50 transition-colors duration-300"
            onClick={closeModal}
          />
          <div className="relative z-10 w-full max-w-md rounded-2xl border border-gray-200 bg-slate-50 p-6 shadow-lg transition-colors duration-300 dark:border-gray-700 dark:bg-gray-900">
            <div className="mb-4 border-b border-gray-200 pb-2 transition-colors duration-300 dark:border-gray-700">
              <h1 className="text-xl font-semibold text-gray-900 transition-colors duration-300 dark:text-gray-300">
                {t(
                  "project.settings.general.projectImage.imageModalTitle",
                  "Choose an image",
                )}
              </h1>
            </div>

            <div className="mx-auto mb-4 w-full max-w-sm">
              <div
                className="mb-3 aspect-[4/3] w-full rounded-2xl bg-slate-100 bg-cover bg-center shadow-sm transition-colors duration-300 dark:bg-gray-800"
                style={{ backgroundImage: `url(${uploadFileUrl})` }}
              />

              <div className="flex justify-center">
                <button
                  className="cursor-pointer rounded-xl border border-gray-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-800 shadow-sm transition-colors duration-200 hover:bg-slate-100 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-slate-800"
                  onClick={function () {
                    if (uploadImageRef && uploadImageRef.current)
                      uploadImageRef.current.click();
                  }}
                >
                  {t(
                    "project.settings.general.projectImage.imageChooseButton",
                    "Choose image",
                  )}
                </button>
                <input
                  type="file"
                  accept="image/*"
                  ref={uploadImageRef}
                  onChange={preloadPic}
                  className="hidden"
                />
              </div>

              <div className="mt-4">
                <div className="h-2 w-full rounded-full bg-slate-200 transition-colors duration-300 dark:bg-gray-700">
                  <div
                    className="h-2 rounded-full bg-indigo-600 transition-[width] duration-200"
                    style={{ width: `${loadValue}%` }}
                  />
                </div>
                <div className="mt-1 text-right text-xs text-slate-600 transition-colors duration-300 dark:text-slate-400">
                  {Math.round(loadValue)}%
                </div>
              </div>
            </div>

            <div className="mt-6 flex justify-end gap-3">
              <button
                className="cursor-pointer rounded-lg border border-gray-300 bg-slate-50 px-4 py-2 text-sm font-medium text-slate-700 shadow-sm transition-colors duration-200 hover:bg-slate-100 dark:border-gray-600 dark:bg-gray-900 dark:text-gray-300 dark:hover:bg-slate-800"
                onClick={closeModal}
              >
                {t(
                  "project.settings.general.projectImage.imageCloseButton",
                  "Close",
                )}
              </button>
              <button
                className="cursor-pointer rounded-lg bg-indigo-600 px-4 py-2 text-sm font-medium text-slate-50 shadow-sm transition-colors duration-200 hover:bg-indigo-700"
                onClick={uploadPic}
              >
                {t(
                  "project.settings.general.projectImage.imageSaveButton",
                  "Save",
                )}
              </button>
            </div>
          </div>
        </div>
      ) : null}
    </section>
  );
}
