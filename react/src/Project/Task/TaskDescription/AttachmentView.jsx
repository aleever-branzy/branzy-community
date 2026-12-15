import React, { useMemo, useState } from "react";
import { NodeViewWrapper } from "@tiptap/react";
import {
  FileAttachmentCard,
  ImageAttachmentCard,
  VideoAttachmentCard,
  getAttachmentType,
} from "../../../Components/File";
import { PhotoProvider } from "react-photo-view";

export default function AttachmentView(props) {
  const { node } = props;
  const { id, url, name, size, mime } = node.attrs;
  const editor = props.editor;
  const deleteNode = props.deleteNode;

  const attachmentType = useMemo(() => {
    return getAttachmentType(mime, name);
  }, [mime, name]);

  const [deleting, setDeleting] = useState(false);

  async function handleDeleteAttachment() {
    const fileId = id ? Number(id) : 0;
    if (!fileId) return;

    const deleteFileFromTask =
      editor &&
      editor.storage &&
      editor.storage.branzy &&
      typeof editor.storage.branzy.deleteFileFromTask === "function"
        ? editor.storage.branzy.deleteFileFromTask
        : null;

    if (!deleteFileFromTask) return;

    setDeleting(true);
    try {
      await Promise.resolve(deleteFileFromTask(fileId));

      if (typeof deleteNode === "function") {
        deleteNode();
      }

      const saveDocument =
        editor &&
        editor.storage &&
        editor.storage.branzy &&
        typeof editor.storage.branzy.saveDocument === "function"
          ? editor.storage.branzy.saveDocument
          : null;

      if (saveDocument) saveDocument();
    } catch (e) {
      // deleteFileHandler shows snackbar; keep node in editor
    } finally {
      setDeleting(false);
    }
  }

  return (
    <NodeViewWrapper className="my-2" draggable="true" contentEditable={false}>
      {attachmentType === "image" ? (
        <PhotoProvider>
          <ImageAttachmentCard
            id={id}
            name={name}
            size={size}
            showDragHandle={true}
            showDelete={true}
            onDelete={handleDeleteAttachment}
            fullSizePreview={true}
          />
        </PhotoProvider>
      ) : attachmentType === "video" ? (
        <VideoAttachmentCard
          id={id}
          name={name}
          size={size}
          enablePreview={true}
          showDragHandle={true}
          showDelete={true}
          onDelete={handleDeleteAttachment}
        />
      ) : (
        <FileAttachmentCard
          id={id}
          name={name}
          size={size}
          showDownload={false}
          showDragHandle={true}
          showDelete={true}
          onDelete={handleDeleteAttachment}
        />
      )}
    </NodeViewWrapper>
  );
}
