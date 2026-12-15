import React, { useMemo } from "react";
import { useTranslation } from "react-i18next";
import {
  FileAttachmentCard,
  ImageAttachmentCard,
} from "../../../Components/File";

export default function FilesReadOnly(props) {
  const { files, showSnackbar } = props;
  const { t } = useTranslation();

  const reImages = /\.(?:jpe?g|png|gif|webp)$/i;

  const images = useMemo(() => {
    return (files || []).filter(
      (item) => item && item.name && item.name.match(reImages),
    );
  }, [files]);

  return (
    <div className="content-wrapper bg-slate-50 text-gray-900 dark:bg-gray-900 dark:text-slate-300 transition-colors duration-300">
      <div className="row">
        <div className="col min vertical-center">
          <h2 className="h2 text-gray-900 dark:text-slate-300 transition-colors duration-300">
            {t("project.files.title", "Files")}
          </h2>
        </div>
      </div>

      <div className="files-container flex flex-wrap gap-3 bg-slate-50 dark:bg-gray-900 transition-colors duration-300">
        {images.map((item) => (
          <ImageAttachmentCard
            key={item.id}
            variant="short"
            id={item.id}
            name={item.name}
            enablePreview={true}
            metaText={t("project.files.meta.daysAgo", { defaultValue: "{{count}}d ago",
              count: item.daysFromPublication,
            })}
            showDownload={false}
            showDelete={false}
          />
        ))}
      </div>

      <div className="files-container mt-4 flex flex-wrap gap-3 bg-slate-50 dark:bg-gray-900 transition-colors duration-300">
        {files.map((item) =>
          item.name.match(reImages) ? null : (
            <FileAttachmentCard
              key={item.id}
              variant="short"
              id={item.id}
              name={item.name}
              thumbSrc={null}
              metaText={t("project.files.meta.daysAgo", { defaultValue: "{{count}}d ago",
                count: item.daysFromPublication,
              })}
              showDelete={false}
              onDownloadSuccess={function () {
                if (typeof showSnackbar === "function") {
                  showSnackbar(t("project.files.snackbar.downloadSuccess", "File downloaded"));
                }
              }}
              onDownloadError={function () {
                if (typeof showSnackbar === "function") {
                  showSnackbar(
                    t("project.files.snackbar.downloadError", "File download error"),
                    "error",
                  );
                }
              }}
            />
          ),
        )}
      </div>
    </div>
  );
}
