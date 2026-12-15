import { TextStyle } from "@tiptap/extension-text-style";
import { Color } from "@tiptap/extension-color";
import Underline from "@tiptap/extension-underline";
import {
  Table,
  TableRow,
  TableHeader,
  TableCell,
} from "@tiptap/extension-table";
import TaskList from "@tiptap/extension-task-list";
import TaskItem from "@tiptap/extension-task-item";

import { AttachmentNode } from "./AttachmentNode";

export const DataColor = Color.extend({
  addGlobalAttributes() {
    return [
      {
        types: ["textStyle"],
        attributes: {
          color: {
            default: null,
            parseHTML: (element) =>
              element.getAttribute("data-color") || element.style.color || null,
            renderHTML: (attributes) => {
              if (!attributes.color) return {};
              return {
                "data-color": attributes.color,
                style: "color: " + attributes.color,
              };
            },
          },
        },
      },
    ];
  },
});

export const DataTextStyle = TextStyle.extend({
  parseHTML() {
    return [{ tag: "span[data-color]" }].concat(this.parent?.() || []);
  },
});

export function buildDocumentEditorExtensions(StarterKitExtension, extraExtensions) {
  var extras = Array.isArray(extraExtensions) ? extraExtensions : [];

  return [
    StarterKitExtension.configure({
      blockquote: false,
    }),
    Table.configure({
      resizable: true,
    }),
    TableRow,
    TableHeader,
    TableCell,
    TaskList,
    TaskItem.configure({
      nested: true,
    }),
    Underline,
    DataTextStyle,
    DataColor.configure({ types: ["textStyle"] }),
    AttachmentNode,
  ].concat(extras);
}
