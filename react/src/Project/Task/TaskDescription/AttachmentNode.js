import { Node } from "@tiptap/core";
import { ReactNodeViewRenderer } from "@tiptap/react";
import AttachmentView from "./AttachmentView";

export const AttachmentNode = Node.create({
  name: "attachment",

  group: "block",
  atom: true,
  draggable: true,
  selectable: true,

  addAttributes() {
    return {
      id: { default: null },
      url: { default: null },
      name: { default: "" },
      size: { default: null },
      mime: { default: "" },
    };
  },

  parseHTML() {
    return [
      {
        tag: "attachment",
        getAttrs: (dom) => {
          if (!dom || !dom.getAttribute) return false;
          return {
            id: dom.getAttribute("data-id"),
            url: dom.getAttribute("data-url"),
            name: dom.getAttribute("data-name"),
            size: dom.getAttribute("data-size"),
            mime: dom.getAttribute("data-mime"),
          };
        },
      },
    ];
  },

  renderHTML({ node }) {
    const a = (node && node.attrs) || {};

    return [
      "attachment",
      {
        "data-id": a.id,
        "data-url": a.url,
        "data-name": a.name,
        "data-size": a.size,
        "data-mime": a.mime,
      },
    ];
  },

  addNodeView() {
    return ReactNodeViewRenderer(AttachmentView);
  },

  addCommands() {
    return {
      insertAttachment:
        (attrs) =>
        ({ commands }) => {
          return commands.insertContent({
            type: this.name,
            attrs: attrs,
          });
        },
    };
  },
});

