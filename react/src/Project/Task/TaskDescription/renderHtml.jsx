import parse, { domToReact } from "html-react-parser";
import {
  FileAttachmentCard,
  ImageAttachmentCard,
  VideoAttachmentCard,
  getAttachmentType,
} from "../../../Components/File";
import { PhotoProvider } from "react-photo-view";
import { sanitizeInlineHref } from "../../../Components/BlockEditor/blockModel/inlineHtml";

export default function renderTaskDescriptionHtml(html, options) {
  if (!html || typeof html !== "string") return null;

  var t = options && options.t ? options.t : null;
  var showSnackbar =
    options && typeof options.showSnackbar === "function"
      ? options.showSnackbar
      : null;
  var checkboxInteractive = options && options.checkboxInteractive === true;
  var colorRe = /^#(?:[0-9a-fA-F]{3}|[0-9a-fA-F]{6})$/;
  var hasCheckboxInput = function hasCheckboxInput(node) {
    if (!node) return false;
    if (
      node.name === "input" &&
      node.attribs &&
      String(node.attribs.type || "").toLowerCase() === "checkbox"
    ) {
      return true;
    }
    const children = node.children || [];
    for (let i = 0; i < children.length; i += 1) {
      if (hasCheckboxInput(children[i])) return true;
    }
    return false;
  };

  return parse(html, {
    replace: function (domNode) {
      if (domNode && domNode.name === "attachment" && domNode.attribs) {
        var attrs = domNode.attribs;

        var fileName = attrs["data-name"] || "file";
        var fileSize = attrs["data-size"] || "";
        var mime = attrs["data-mime"] || "";
        var id = attrs["data-id"] || null;
        var url = attrs["data-url"] || null;

        var attachmentType = attrs["data-kind"] === "image" ? "image" : getAttachmentType(mime, fileName);

        if (attachmentType === "image") {
          var resolvedImageSrc =
            url && url.indexOf("/download_file/") === -1 ? url : null;

          return (
            <div className="my-2">
              <PhotoProvider>
                <ImageAttachmentCard
                  id={id}
                  src={resolvedImageSrc}
                  name={fileName}
                  size={fileSize}
                  fullSizePreview={true}
                />
              </PhotoProvider>
            </div>
          );
        }

        if (attachmentType === "video") {
          return (
            <div className="my-2">
              <VideoAttachmentCard id={id} name={fileName} size={fileSize} />
            </div>
          );
        }

        return (
          <div className="my-2">
            <FileAttachmentCard
              id={id}
              name={fileName}
              size={fileSize}
              onDownloadSuccess={function () {
                if (showSnackbar && t) {
                  showSnackbar(t("project.files.snackbar.downloadSuccess", "File downloaded"));
                }
              }}
              onDownloadError={function () {
                if (showSnackbar && t) {
                  showSnackbar(
                    t("project.files.snackbar.downloadError", "File download error"),
                    "error",
                  );
                }
              }}
            />
          </div>
        );
      }

      if (
        domNode &&
        domNode.name === "span" &&
        domNode.attribs &&
        domNode.attribs["data-color"]
      ) {
        var rawColor = String(domNode.attribs["data-color"] || "").trim();
        if (!colorRe.test(rawColor)) {
          return undefined;
        }

        return (
          <span style={{ color: rawColor }}>
            {domToReact(domNode.children || [])}
          </span>
        );
      }

      if (
        domNode &&
        domNode.name === "a" &&
        domNode.attribs &&
        domNode.attribs.href
      ) {
        var href = sanitizeInlineHref(domNode.attribs.href);
        if (!href) return domToReact(domNode.children || []);

        return (
          <a
            href={href}
            target="_blank"
            rel="noreferrer"
            className="text-indigo-600 hover:underline dark:text-indigo-300"
          >
            {domToReact(domNode.children || [])}
          </a>
        );
      }

      if (
        domNode &&
        domNode.name === "input" &&
        domNode.attribs &&
        String(domNode.attribs.type || "").toLowerCase() === "checkbox"
      ) {
        var rawChecked = domNode.attribs.checked;
        var isChecked =
          rawChecked !== undefined &&
          rawChecked !== null &&
          String(rawChecked).toLowerCase() !== "false";

        return (
          <input
            type="checkbox"
            defaultChecked={isChecked}
            data-checkbox-id={domNode.attribs["data-checkbox-id"]}
            disabled={!checkboxInteractive}
          />
        );
      }

      if (
        domNode &&
        domNode.name === "li" &&
        domNode.attribs &&
        domNode.attribs["data-type"] === "taskItem" &&
        !hasCheckboxInput(domNode)
      ) {
        var checkedAttr = String(domNode.attribs["data-checked"] || "")
          .trim()
          .toLowerCase();
        var isCheckedFallback = checkedAttr === "true";
        var safeChildren = (domNode.children || []).filter(function (child) {
          return !(child && child.name === "label");
        });

        return (
          <li data-type="taskItem" data-checked={isCheckedFallback ? "true" : "false"}>
            <label>
              <input
                type="checkbox"
                defaultChecked={isCheckedFallback}
                disabled={!checkboxInteractive}
              />
              <span></span>
            </label>
            <div>{domToReact(safeChildren)}</div>
          </li>
        );
      }

      return undefined;
    },
  });
}
