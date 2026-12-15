import React from "react";
import { useTranslation } from "react-i18next";
import { PhotoProvider } from "react-photo-view";
import { HOST } from "../AppConfig";
import {
  FileAttachmentCard,
  ImageAttachmentCard,
  VideoAttachmentCard,
  getAttachmentTypeFromMeta,
} from "../Components/File";
import { isStickerMeta } from "./stickerService";
import { buildCollageLayout } from "./collageLayout";
import AudioMessagePlayer from "./SoundBar/AudioMessagePlayer";

export default function AttachmentList({ filesMeta, bare = false, audioTrailingMeta = null }) {
  const { t } = useTranslation();

  const files = Array.isArray(filesMeta) ? filesMeta.filter((f) => f && !isStickerMeta(f)) : [];
  if (files.length === 0) return null;

  return (
    <PhotoProvider>
      <div className={bare ? "space-y-2" : "mt-2 space-y-2"}>
        {groupImageRuns(files).map(function (group) {
          if (group.length === 1 && !group.isImageRun) return renderFile(group[0].f, group[0].idx);
          return (
            <ImageCollage
              key={"collage_" + group[0].idx}
              items={group}
              renderFile={renderFile}
            />
          );
        })}
      </div>
    </PhotoProvider>
  );

  function renderFile(f, idx, opts) {
          const fileId = f && (f.id || f.fileId) ? Number(f.id || f.fileId) : 0;
          const fileName =
            f && typeof (f.name || f.fileName) === "string"
              ? String(f.name || f.fileName)
              : "file";

          const uploading = !!(f && f.uploading);
          const uploadError = !!(f && f.uploadError);
          const thumbSrc =
            f && typeof f.thumbPath === "string" && !f.thumbPath.startsWith("blob:")
              ? f.thumbPath
              : null;
          const attachmentType = getAttachmentTypeFromMeta(f);
          const metaText = uploadError
            ? t("messages.fileUploadFailed", "File upload failed")
            : uploading
              ? t("messages.fileUploading", "Uploading file...")
              : null;
          const attachmentKey = (fileId ? String(fileId) : "file") + "_" + String(idx);

          return attachmentType === "audio" ? (
            <AudioMessagePlayer
              key={attachmentKey}
              id={fileId}
              uploading={uploading}
              metaText={metaText}
              trailingMeta={bare && idx === files.length - 1 ? audioTrailingMeta : null}
            />
          ) : attachmentType === "image" ? (
            <ImageAttachmentCard
              key={attachmentKey}
              id={fileId}
              name={fileName}
              previewSrc={thumbSrc}
              enablePreview={true}
              size={f && (f.size || null)}
              mediaMeta={f && typeof f.meta === "object" ? f.meta : null}
              chatAttachment={true}
              bare={bare || !!(opts && opts.fill)}
              fill={!!(opts && opts.fill)}
              metaText={metaText}
              showDownload={true}
            />
          ) : attachmentType === "video" ? (
            <VideoAttachmentCard
              key={attachmentKey}
              id={fileId}
              name={fileName}
              poster={fileId > 0 && f.meta?.videoPoster === true ? `${HOST}/api/view_thumb/${fileId}` : thumbSrc}
              localVideoSrc={typeof f.filePath === "string" && f.filePath.startsWith("blob:") ? f.filePath : null}
              metaText={metaText}
              chatAttachment={true}
            />
          ) : (
            <FileAttachmentCard
              key={attachmentKey}
              id={fileId}
              name={fileName}
              size={f && (f.size || null)}
              thumbSrc={thumbSrc}
              metaText={metaText}
              showDownload={!uploading && !uploadError && !!fileId}
            />
          );
  }
}

// Подряд идущие картинки (две и больше) выводим одним рядом с горизонтальной
// прокруткой; остальные вложения остаются по одному.
function groupImageRuns(files) {
  const groups = [];
  let run = [];
  const flush = function () {
    if (run.length >= 2) {
      run.isImageRun = true;
      groups.push(run);
    } else {
      run.forEach(function (g) { groups.push([g]); });
    }
    run = [];
  };
  files.forEach(function (f, idx) {
    if (getAttachmentTypeFromMeta(f) === "image") {
      run.push({ f: f, idx: idx });
    } else {
      flush();
      groups.push([{ f: f, idx: idx }]);
    }
  });
  flush();
  return groups;
}

// Две и больше картинок подряд — коллаж: ячейки сетки, картинки заполняют их целиком.
function ImageCollage({ items, renderFile }) {
  const layout = buildCollageLayout(items.length);
  return (
    <div
      className="grid w-full gap-0.5 overflow-hidden rounded-xl"
      style={{
        maxWidth: "420px",
        aspectRatio: String(layout.aspect),
        gridTemplateColumns: "repeat(" + layout.cols + ", minmax(0, 1fr))",
        gridTemplateRows: "repeat(" + layout.rows + ", minmax(0, 1fr))",
      }}
    >
      {items.map(function (g, i) {
        const c = layout.cells[i];
        return (
          <div
            key={"cell_" + g.idx}
            className="min-h-0 min-w-0"
            style={{
              gridColumn: c.col + 1 + " / span " + c.colSpan,
              gridRow: c.row + 1 + " / span " + c.rowSpan,
            }}
          >
            {renderFile(g.f, g.idx, { fill: true })}
          </div>
        );
      })}
    </div>
  );
}
