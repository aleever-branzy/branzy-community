import React, { useState, useRef, useCallback, useMemo } from "react";
import rest from "../../../http/axios";
import { useTranslation } from "react-i18next";
import {
  FileAttachmentCard,
  ImageAttachmentCard,
  VideoAttachmentCard,
} from "../../../Components/File";
import ContextMenu from "../../../Components/ContextMenu";
import { PhotoProvider } from "react-photo-view";

export default function Files(props) {
  const { files, addFileToState, deleteFile } = props;

  const { t } = useTranslation();

  const [fileOverContainer, setFileOverContainer] = useState(false);
  const [isContextMenuOpen, setIsContextMenuOpen] = useState(false);
  const [contextMenuAnchor, setContextMenuAnchor] = useState(null);
  const [contextActiveFile, setContextActiveFile] = useState(null);

  const fileInputRef = useRef();
  const reImages = /\.(?:jpe?g|png|gif|webp)$/i;
  const reVideos = /\.(mp4|webm|mov|m4v|ogg)$/i;

  const images = useMemo(() => {
    return (files || []).filter(
      (item) => item && item.name && item.name.match(reImages),
    );
  }, [files]);

  const videos = useMemo(() => {
    return (files || []).filter(
      (item) => item && item.name && item.name.match(reVideos),
    );
  }, [files]);

  function showContextMenu(e, item) {
    if (e && typeof e.preventDefault === "function") {
      e.preventDefault();
    }

    setContextActiveFile(item);

    const pt = (e.touches && e.touches[0]) || e.nativeEvent || e;
    const X = pt.clientX || 0;
    const Y = pt.clientY || 0;

    setContextMenuAnchor({ x: X, y: Y });
    setIsContextMenuOpen(true);
  }

  function hideContextMenu() {
    setContextActiveFile(null);
    setContextMenuAnchor(null);
    setIsContextMenuOpen(false);
  }

  const contextMenuItems = useMemo(() => {
    if (!contextActiveFile || !contextActiveFile.id) return [];
    return [
      {
        id: "deleteFile",
        label: t("project.files.actions.delete", "Delete"),
        danger: true,
        onClick: function () {
          deleteFile(contextActiveFile.id);
        },
      },
    ];
  }, [contextActiveFile, t, deleteFile]);

  function addFileEvent(event) {
    const f = event.target.files;
    for (let i = 0; i < f.length; i++) {
      addFileToState(f[i]);
    }
    if (fileInputRef.current) {
      fileInputRef.current.value = "";
    }
  }

  function downloadFile(itemId) {
    let targetFile = props.files.filter((item) => item.id == itemId)[0];

    rest.defaults.responseType = "blob";
    rest
      .get(`/download_file/${itemId}`)
      .then((response) => {
        const link = document.createElement("a");
        link.href = URL.createObjectURL(response.data);
        link.setAttribute("download", targetFile.name);
        document.body.appendChild(link);
        link.click();
        URL.revokeObjectURL(link.href);
        document.body.removeChild(link);

        props.showSnackbar(t("project.files.snackbar.downloadSuccess", "File downloaded"));
        rest.defaults.responseType = "json";
      })
      .catch((error) => {
        props.showSnackbar(t("project.files.snackbar.downloadError", "File download error"), "error");
        rest.defaults.responseType = "json";
      });
  }

  const onDragOver = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    setFileOverContainer(true);
    event.dataTransfer.dropEffect = "copy";
  }, []);

  const onDragLeave = useCallback((event) => {
    event.preventDefault();
    event.stopPropagation();
    setFileOverContainer(false);
  }, []);

  const onDrop = useCallback(
    (event) => {
      event.preventDefault();
      event.stopPropagation();

      const f = event.dataTransfer.files;
      setFileOverContainer(false);

      for (let i = 0; i < f.length; i++) {
        addFileToState(f[i]);
      }
    },
    [addFileToState],
  );

  return (
    <div
      className="
        w-full border border-gray-200 bg-white p-4 rounded-2xl
        dark:border-gray-800 dark:bg-gray-800
    "
    >
      {/* Header */}
      <div className="flex flex-wrap items-center gap-2">
        <h2 className="select-none text-base font-semibold text-gray-900 transition-colors duration-200 dark:text-slate-300">
          {t("project.files.title", "Files")}
        </h2>

        <div className="ml-auto flex items-center gap-2">
          <input
            type="file"
            className="hidden"
            onChange={addFileEvent}
            ref={fileInputRef}
            multiple={true}
          />
          <button
            type="button"
            className="rounded-full border border-gray-300 bg-slate-50 px-2.5 py-1 text-xs font-medium text-slate-700 shadow-sm transition-colors duration-200 hover:bg-slate-100 focus:outline-none focus:ring-2 focus:ring-indigo-500 active:scale-[0.98] dark:border-gray-600 dark:bg-gray-800 dark:text-slate-300 dark:hover:bg-slate-700"
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
          >
            {t("project.files.actions.add", "+ Add")}
          </button>
        </div>
      </div>

      {/* Empty state: drop zone */}
      {files.length == 0 ? (
        <div className="mt-4">
          <div
            className={[
              "flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-8 text-center transition-colors duration-200",
              fileOverContainer
                ? "border-indigo-500 bg-indigo-50/60 dark:border-indigo-400 dark:bg-indigo-950/40"
                : "border-gray-300 bg-slate-50 hover:bg-slate-100 dark:border-gray-600 dark:bg-gray-900 dark:hover:bg-slate-800",
            ].join(" ")}
            onDragOver={onDragOver}
            onDrop={onDrop}
            onDragLeave={onDragLeave}
            onClick={() => fileInputRef.current && fileInputRef.current.click()}
          >
            <span className="text-sm text-slate-600 dark:text-slate-300">
              {t("project.files.dropzone.hint", "Drag files here")}
            </span>
          </div>
        </div>
      ) : null}

      {/* Images grid (previewable) */}
      {images.length > 0 ? (
        <div
          className={[
            "mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 ",
            fileOverContainer ? "" : "",
          ].join(" ")}
          onDragOver={onDragOver}
          onDrop={onDrop}
          onDragLeave={onDragLeave}
        >
          <PhotoProvider>
            {images.map((item) => (
              <div
                key={item.id}
                onContextMenu={function (e) {
                  showContextMenu(e, item);
                }}
              >
                <ImageAttachmentCard
                  id={item.id}
                  name={item.name}
                  enablePreview={true}
                  isContextActive={
                    isContextMenuOpen &&
                    contextActiveFile &&
                    String(contextActiveFile.id) === String(item.id)
                  }
                  metaText={t("project.files.meta.daysAgo", { defaultValue: "{{count}}d ago",
                    count: item.daysFromPublication,
                  })}
                  showDownload={false}
                />
              </div>
            ))}
          </PhotoProvider>
        </div>
      ) : null}

      {/* Videos grid (previewable) */}
      {videos.length > 0 ? (
        <div
          className="mt-4 grid grid-cols-2 gap-3 sm:grid-cols-3 md:grid-cols-4"
          onDragOver={onDragOver}
          onDrop={onDrop}
          onDragLeave={onDragLeave}
        >
          {videos.map((item) => (
            <div
              key={item.id}
              onContextMenu={function (e) {
                showContextMenu(e, item);
              }}
            >
              <VideoAttachmentCard
                id={item.id}
                name={item.name}
                enablePreview={true}
                showDownload={true}
                isContextActive={
                  isContextMenuOpen &&
                  contextActiveFile &&
                  String(contextActiveFile.id) === String(item.id)
                }
                metaText={t("project.files.meta.daysAgo", { defaultValue: "{{count}}d ago",
                  count: item.daysFromPublication,
                })}
              />
            </div>
          ))}
        </div>
      ) : null}

      {/* Other files */}
      {files.length > 0 ? (
        <div
          className="mt-4 grid grid-cols-1 gap-3"
          onDragOver={onDragOver}
          onDrop={onDrop}
          onDragLeave={onDragLeave}
        >
          {files.map(function (item) {
            return item.name.match(reImages) ||
              item.name.match(reVideos) ? null : (
              <div
                key={item.id}
                onContextMenu={function (e) {
                  showContextMenu(e, item);
                }}
              >
                <FileAttachmentCard
                  id={item.id}
                  name={item.name}
                  isContextActive={
                    isContextMenuOpen &&
                    contextActiveFile &&
                    String(contextActiveFile.id) === String(item.id)
                  }
                  thumbSrc={null}
                  downloadLabel={t("project.files.actions.downloadFileAria", "Download file")}
                  metaText={t("project.files.meta.daysAgo", { defaultValue: "{{count}}d ago",
                    count: item.daysFromPublication,
                  })}
                  onDownload={function () {
                    downloadFile(item.id);
                  }}
                />
              </div>
            );
          })}
        </div>
      ) : null}

      <ContextMenu
        isOpen={isContextMenuOpen}
        anchorPoint={contextMenuAnchor}
        onClose={hideContextMenu}
        items={contextMenuItems}
      />
    </div>
  );
}
