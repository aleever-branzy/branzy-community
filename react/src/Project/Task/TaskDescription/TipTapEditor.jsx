import React, {
  forwardRef,
  useEffect,
  useImperativeHandle,
  useMemo,
  useRef,
  useState,
} from "react";
import { useEditor, EditorContent } from "@tiptap/react";
import { StarterKit } from "@tiptap/starter-kit";
import { useTranslation } from "react-i18next";
import rest from "../../../http/axios";
import {
  CodeBracketIcon,
  TableCellsIcon,
} from "@heroicons/react/24/outline";

import {
  MdFormatListBulleted,
  MdFormatListNumbered,
  MdSave,
  MdUndo,
  MdFormatColorText,
  MdAttachFile,
  MdCheckBox,
} from "react-icons/md";
import { buildDocumentEditorExtensions } from "./tiptapDocumentExtensions";

const COLOR_LABELS = {
  darkGrey: "Dark gray",
  red: "Red",
  blue: "Blue",
  green: "Green",
  orange: "Orange",
  violet: "Violet",
  grey: "Gray",
  darkRed: "Dark red",
  darkBlue: "Dark blue",
  darkGreen: "Dark green",
  darkOrange: "Dark orange",
  darkViolet: "Dark violet",
  electricGrey: "Electric gray",
  electricRed: "Electric red",
  electricBlue: "Electric blue",
  electricGreen: "Electric green",
  electricOrange: "Electric orange",
  electricViolet: "Electric violet",
};

function hasMeaningfulHtmlContent(html) {
  if (typeof html !== "string") return false;

  var normalized = html
    .replace(/<br\s*\/?>/gi, "\n")
    .replace(/<\/(p|div|li|h[1-6])>/gi, "\n")
    .replace(/<[^>]+>/g, "")
    .replace(/&nbsp;/gi, " ")
    .trim();

  return normalized.length > 0;
}

function isInteractiveEditorSurfaceTarget(target) {
  if (!(target instanceof Element)) return false;

  return Boolean(
    target.closest(
      [
        "button",
        "a",
        "input",
        "select",
        "textarea",
        "label",
        "[role='button']",
        "[contenteditable='false']",
      ].join(","),
    ),
  );
}

function TextStyleMenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path
        d="M15 9L16.6343 7.36569C17.0627 6.93731 17.2769 6.72312 17.4608 6.70865C17.6203 6.69609 17.7763 6.76068 17.8802 6.88238C18 7.02265 18 7.32555 18 7.93137V18M15 18H21M3 6V18M10 12H3M10 6V18"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function PaletteMenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path
        d="M15.5 8.5H15.51M10.5 7.5H10.51M7.5 11.5H7.51M12 21C7.02944 21 3 16.9706 3 12C3 7.02944 7.02944 3 12 3C16.9706 3 21 7.02944 21 12C21 13.6569 19.6569 15 18 15H17.4C17.0284 15 16.8426 15 16.6871 15.0246C15.8313 15.1602 15.1602 15.8313 15.0246 16.6871C15 16.8426 15 17.0284 15 17.4V18C15 19.6569 13.6569 21 12 21ZM16 8.5C16 8.77614 15.7761 9 15.5 9C15.2239 9 15 8.77614 15 8.5C15 8.22386 15.2239 8 15.5 8C15.7761 8 16 8.22386 16 8.5ZM11 7.5C11 7.77614 10.7761 8 10.5 8C10.2239 8 10 7.77614 10 7.5C10 7.22386 10.2239 7 10.5 7C10.7761 7 11 7.22386 11 7.5ZM8 11.5C8 11.7761 7.77614 12 7.5 12C7.22386 12 7 11.7761 7 11.5C7 11.2239 7.22386 11 7.5 11C7.77614 11 8 11.2239 8 11.5Z"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function HeadingMenuIcon() {
  return (
    <svg
      viewBox="0 0 24 24"
      fill="none"
      className="h-4 w-4"
      aria-hidden="true"
    >
      <path
        d="M12 3V21M9 21H15M19 6V3H5V6"
        stroke="currentColor"
        strokeWidth="2"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

function ToolbarIconButton(props) {
  const {
    active,
    buttonRef,
    children,
    disabled,
    onClick,
    saved,
    title,
  } = props;
  const appearanceClass = saved
    ? "border-gray-300 bg-white text-emerald-600 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-emerald-300 dark:hover:bg-slate-800"
    : active
      ? "border-indigo-300 bg-indigo-50 text-indigo-700 hover:bg-indigo-50 dark:border-indigo-400 dark:bg-indigo-500/20 dark:text-indigo-200 dark:hover:bg-indigo-500/20"
      : "border-gray-300 bg-white text-gray-700 hover:bg-gray-50 dark:border-gray-600 dark:bg-gray-900 dark:text-slate-300 dark:hover:bg-slate-800";

  return (
    <button
      ref={buttonRef}
      type="button"
      disabled={disabled}
      onMouseDown={function (event) {
        event.preventDefault();
      }}
      onClick={onClick}
      title={title}
      className={[
        "inline-flex h-8 w-8 items-center justify-center rounded-md border shadow-sm transition-colors duration-150",
        appearanceClass,
        disabled
          ? "cursor-not-allowed opacity-50 hover:bg-white dark:hover:bg-gray-900"
          : "cursor-pointer",
      ].join(" ")}
    >
      {children}
    </button>
  );
}

function ToolbarMenuPopover(props) {
  const { children, widthClass = "w-56" } = props;

  return (
    <div className="absolute right-full top-1/2 z-[140] mr-2 -translate-y-1/2 rounded-2xl border border-black/10 bg-white/95 p-2 shadow-xl ring-1 ring-black/5 backdrop-blur dark:border-white/10 dark:bg-gray-900/95 dark:ring-white/10">
      <div className={["flex flex-col gap-1", widthClass].join(" ")}>
        {children}
      </div>
    </div>
  );
}

function MenuBar(props) {
  const {
    editor,
    onRequestAttach,
    allowAttachments,
    isReadOnly,
    onSave,
    isSaveHighlighted,
    isVisible,
  } = props;
  const { t } = useTranslation();

  const panelActionBase =
    "inline-flex w-full items-center justify-start rounded-md px-2 py-1 text-xs border border-transparent " +
    "text-gray-700 hover:bg-gray-50 dark:text-slate-300 dark:hover:bg-slate-800 transition-colors duration-150";
  const panelActionDisabled =
    "opacity-50 cursor-not-allowed hover:bg-transparent dark:hover:bg-transparent";

  const colorOptions = [
    { id: 0, name: "darkGrey", value: null },
    { id: 2, name: "red", value: "#ef4444" },
    { id: 3, name: "blue", value: "#3b82f6" },
    { id: 4, name: "green", value: "#10b981" },
    { id: 5, name: "orange", value: "#f97316" },
    { id: 6, name: "violet", value: "#8b5cf6" },
    { id: 7, name: "grey", value: "#6b7280" },
    { id: 8, name: "darkRed", value: "#b91c1c" },
    { id: 9, name: "darkBlue", value: "#1d4ed8" },
    { id: 10, name: "darkGreen", value: "#047857" },
    { id: 11, name: "darkOrange", value: "#c2410c" },
    { id: 12, name: "darkViolet", value: "#6d28d9" },
    { id: 13, name: "electricGrey", value: "#9ca3af" },
    { id: 14, name: "electricRed", value: "#f87171" },
    { id: 15, name: "electricBlue", value: "#0ea5e9" },
    { id: 16, name: "electricGreen", value: "#22c55e" },
    { id: 17, name: "electricOrange", value: "#fb923c" },
    { id: 18, name: "electricViolet", value: "#a855f7" },
  ];

  const [openMenu, setOpenMenu] = useState(null);
  const [isPointerInside, setIsPointerInside] = useState(false);
  const toolbarRootRef = useRef(null);

  const showHeadings = openMenu === "headings";
  const showFormatting = openMenu === "formatting";
  const showColors = openMenu === "colors";
  const showLists = openMenu === "lists";
  const showTable = openMenu === "table";

  const closeMenus = function () {
    setOpenMenu(null);
  };

  const toggleMenu = function (menuName) {
    setOpenMenu(function (prev) {
      return prev === menuName ? null : menuName;
    });
  };

  const applyColor = function (option) {
    if (!editor) return;

    if (option.value === null) {
      editor.chain().focus().unsetColor().run();
    } else {
      editor.chain().focus().setColor(option.value).run();
    }
    closeMenus();
  };

  const getActiveColorValue = function () {
    const attrs = editor.getAttributes("textStyle");
    return attrs && attrs.color ? attrs.color : null;
  };

  const activeColor = getActiveColorValue();
  const tableButtonActive =
    editor.isActive("table") ||
    editor.isActive("tableCell") ||
    editor.isActive("tableHeader");

  const canRunTableCommand = function (commandBuilder) {
    if (!editor || typeof commandBuilder !== "function") return false;
    try {
      return commandBuilder(editor.can().chain().focus()).run();
    } catch (_e) {
      return false;
    }
  };

  const runTableCommand = function (commandBuilder) {
    if (!editor || typeof commandBuilder !== "function") return;
    commandBuilder(editor.chain().focus()).run();
    closeMenus();
  };

  const runEditorCommand = function (commandBuilder) {
    if (!editor || typeof commandBuilder !== "function") return;
    commandBuilder(editor.chain().focus()).run();
    closeMenus();
  };

  const canInsertTable = canRunTableCommand(function (chain) {
    return chain.insertTable({ rows: 3, cols: 3, withHeaderRow: true });
  });
  const canAddColumnBefore = canRunTableCommand(function (chain) {
    return chain.addColumnBefore();
  });
  const canAddColumnAfter = canRunTableCommand(function (chain) {
    return chain.addColumnAfter();
  });
  const canDeleteColumn = canRunTableCommand(function (chain) {
    return chain.deleteColumn();
  });
  const canAddRowBefore = canRunTableCommand(function (chain) {
    return chain.addRowBefore();
  });
  const canAddRowAfter = canRunTableCommand(function (chain) {
    return chain.addRowAfter();
  });
  const canMergeCells = canRunTableCommand(function (chain) {
    return chain.mergeCells();
  });
  const canSplitCell = canRunTableCommand(function (chain) {
    return chain.splitCell();
  });
  const shouldRenderToolbar =
    Boolean(editor) &&
    (
      isVisible ||
      isPointerInside ||
      openMenu !== null
    );
  const headingsButtonActive = editor.isActive("heading");
  const formattingButtonActive =
    editor.isActive("bold") ||
    editor.isActive("italic") ||
    editor.isActive("underline") ||
    editor.isActive("strike");
  const listsButtonActive =
    editor.isActive("bulletList") ||
    editor.isActive("orderedList") ||
    editor.isActive("taskList");

  useEffect(
    function () {
      if (openMenu === null) return;

      function handleOutsideClick(event) {
        var target = event ? event.target : null;
        var rootNode = toolbarRootRef.current;
        if (!rootNode || !(target instanceof Node)) return;
        if (rootNode.contains(target)) return;

        closeMenus();
      }

      document.addEventListener("mousedown", handleOutsideClick);
      document.addEventListener("touchstart", handleOutsideClick);
      return function () {
        document.removeEventListener("mousedown", handleOutsideClick);
        document.removeEventListener("touchstart", handleOutsideClick);
      };
    },
    [openMenu],
  );

  return (
    <div className="w-11 shrink-0">
      <div
        ref={toolbarRootRef}
        onMouseEnter={function () {
          setIsPointerInside(true);
        }}
        onMouseLeave={function () {
          setIsPointerInside(false);
        }}
        className={[
          "sticky top-4 flex flex-col items-center gap-1 rounded-xl border border-gray-200 bg-white/90 p-1 backdrop-blur shadow-sm",
          "dark:border-gray-700 dark:bg-gray-900/90",
          "transition-all duration-200 ease-out",
          shouldRenderToolbar
            ? "pointer-events-auto opacity-100"
            : "pointer-events-none opacity-0",
        ].join(" ")}
      >
        <ToolbarIconButton
          disabled={isReadOnly}
          saved={isSaveHighlighted}
          onClick={function () {
            if (typeof onSave === "function") onSave();
          }}
          title={t("project.task.description.editor.actions.save", "Save")}
        >
          <MdSave />
        </ToolbarIconButton>

        <span className="my-1 h-px w-6 bg-gray-200 dark:bg-gray-700" />

        <div className="relative">
        <ToolbarIconButton
          disabled={isReadOnly}
          onClick={function () {
            toggleMenu("headings");
          }}
          active={headingsButtonActive || showHeadings}
          title={t("project.task.description.editor.toolbar.headings", "Headings")}
        >
          <TextStyleMenuIcon />
        </ToolbarIconButton>

        {showHeadings ? (
          <ToolbarMenuPopover>
            <button
              type="button"
              onMouseDown={function (event) {
                event.preventDefault();
              }}
              onClick={function () {
                runEditorCommand(function (chain) {
                  return chain.setParagraph();
                });
              }}
              className={[
                panelActionBase,
                editor.isActive("paragraph")
                  ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                  : "",
              ].join(" ")}
            >
              {t("project.task.description.editor.toolbar.paragraph", "Plain text")}
            </button>
            {[1, 2, 3].map(function (level) {
              return (
                <button
                  key={level}
                  type="button"
                  onMouseDown={function (event) {
                    event.preventDefault();
                  }}
                  onClick={function () {
                    runEditorCommand(function (chain) {
                      return chain.toggleHeading({ level: level });
                    });
                  }}
                  className={[
                    panelActionBase,
                    editor.isActive("heading", { level: level })
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                      : "",
                  ].join(" ")}
                >
                  {t(
                    "project.task.description.editor.toolbar.headingH" + level,
                    { defaultValue: "Heading H" + level },
                  )}
                </button>
              );
            })}
          </ToolbarMenuPopover>
        ) : null}
      </div>

      <span className="my-1 h-px w-6 bg-gray-200 dark:bg-gray-700" />

      <div className="relative">
        <ToolbarIconButton
          disabled={isReadOnly}
          onClick={function () {
            toggleMenu("formatting");
          }}
          active={formattingButtonActive || showFormatting}
          title={t("project.task.description.editor.toolbar.formatting", "Formatting")}
        >
          <HeadingMenuIcon />
        </ToolbarIconButton>

        {showFormatting ? (
          <ToolbarMenuPopover>
            {[
              {
                active: editor.isActive("bold"),
                label: t("project.task.description.editor.toolbar.bold", "Bold"),
                onClick: function () {
                  runEditorCommand(function (chain) {
                    return chain.toggleBold();
                  });
                },
              },
              {
                active: editor.isActive("italic"),
                label: t("project.task.description.editor.toolbar.italic", "Italic"),
                onClick: function () {
                  runEditorCommand(function (chain) {
                    return chain.toggleItalic();
                  });
                },
              },
              {
                active: editor.isActive("underline"),
                label: t("project.task.description.editor.toolbar.underline", "Underline"),
                onClick: function () {
                  runEditorCommand(function (chain) {
                    return chain.toggleUnderline();
                  });
                },
              },
              {
                active: editor.isActive("strike"),
                label: t("project.task.description.editor.toolbar.strike", "Strikethrough"),
                onClick: function () {
                  runEditorCommand(function (chain) {
                    return chain.toggleStrike();
                  });
                },
              },
            ].map(function (item) {
              return (
                <button
                  key={item.label}
                  type="button"
                  onMouseDown={function (event) {
                    event.preventDefault();
                  }}
                  onClick={item.onClick}
                  className={[
                    panelActionBase,
                    item.active
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                      : "",
                  ].join(" ")}
                >
                  {item.label}
                </button>
              );
            })}
          </ToolbarMenuPopover>
        ) : null}
      </div>

      <div className="relative">
        <ToolbarIconButton
          disabled={isReadOnly}
          onClick={function () {
            toggleMenu("colors");
          }}
          active={Boolean(activeColor) || showColors}
          title={t("project.task.description.editor.toolbar.textColor", "Text color")}
        >
          <PaletteMenuIcon />
        </ToolbarIconButton>

        {showColors ? (
          <ToolbarMenuPopover widthClass="max-w-[220px] flex-row flex-wrap gap-2 p-1">
            {colorOptions.map(function (option) {
              var isActive =
                option.value === null
                  ? activeColor === null
                  : activeColor === option.value;

              return (
                <button
                  key={option.id}
                  type="button"
                  onMouseDown={function (event) {
                    event.preventDefault();
                  }}
                  onClick={function () {
                    applyColor(option);
                  }}
                  className={[
                    "flex h-7 w-7 items-center justify-center rounded-full border cursor-pointer",
                    isActive
                      ? "border-indigo-500 ring-2 ring-indigo-500"
                      : "border-gray-300 dark:border-gray-600",
                  ].join(" ")}
                  style={{
                    backgroundColor:
                      option.value === null ? "transparent" : option.value,
                    color: option.value === null ? "#374151" : "#ffffff",
                  }}
                  title={t(
                    "project.task.description.editor.colors." + option.name,
                    { defaultValue: COLOR_LABELS[option.name] || "Color" },
                  )}
                >
                  {option.value === null ? (
                    <span className="text-[10px] font-semibold leading-none">
                      A
                    </span>
                  ) : null}
                </button>
              );
            })}
          </ToolbarMenuPopover>
        ) : null}
      </div>

      <span className="my-1 h-px w-6 bg-gray-200 dark:bg-gray-700" />

      <div className="relative">
        <ToolbarIconButton
          disabled={isReadOnly}
          onClick={function () {
            toggleMenu("lists");
          }}
          active={listsButtonActive || showLists}
          title={t("project.task.description.editor.toolbar.lists", "Lists")}
        >
          <MdFormatListBulleted />
        </ToolbarIconButton>

        {showLists ? (
          <ToolbarMenuPopover>
            {[
              {
                active: editor.isActive("bulletList"),
                icon: <MdFormatListBulleted className="mr-2 h-4 w-4" />,
                label: t("project.task.description.editor.toolbar.bulletList", "Bulleted list"),
                onClick: function () {
                  runEditorCommand(function (chain) {
                    return chain.toggleBulletList();
                  });
                },
              },
              {
                active: editor.isActive("orderedList"),
                icon: <MdFormatListNumbered className="mr-2 h-4 w-4" />,
                label: t("project.task.description.editor.toolbar.orderedList", "Numbered list"),
                onClick: function () {
                  runEditorCommand(function (chain) {
                    return chain.toggleOrderedList();
                  });
                },
              },
              {
                active: editor.isActive("taskList"),
                icon: <MdCheckBox className="mr-2 h-4 w-4" />,
                label: t("project.task.description.editor.toolbar.taskList", "Checklist"),
                onClick: function () {
                  runEditorCommand(function (chain) {
                    return chain.toggleTaskList();
                  });
                },
              },
            ].map(function (item) {
              return (
                <button
                  key={item.label}
                  type="button"
                  onMouseDown={function (event) {
                    event.preventDefault();
                  }}
                  onClick={item.onClick}
                  className={[
                    panelActionBase,
                    item.active
                      ? "bg-indigo-50 text-indigo-700 dark:bg-indigo-500/20 dark:text-indigo-200"
                      : "",
                  ].join(" ")}
                >
                  {item.icon}
                  {item.label}
                </button>
              );
            })}
          </ToolbarMenuPopover>
        ) : null}
      </div>

      <span className="my-1 h-px w-6 bg-gray-200 dark:bg-gray-700" />

      <div className="relative">
        <ToolbarIconButton
          disabled={isReadOnly}
          onClick={function () {
            toggleMenu("table");
          }}
          active={tableButtonActive || showTable}
          title={t("project.task.description.editor.toolbar.table", "Table")}
        >
          <TableCellsIcon className="h-4 w-4" />
        </ToolbarIconButton>

        {showTable ? (
          <ToolbarMenuPopover>
            <button
              type="button"
              onMouseDown={function (event) {
                event.preventDefault();
              }}
              onClick={function () {
                runTableCommand(function (chain) {
                  return chain.insertTable({
                    rows: 3,
                    cols: 3,
                    withHeaderRow: true,
                  });
                });
              }}
              disabled={isReadOnly || !canInsertTable}
              className={[
                panelActionBase,
                !canInsertTable ? panelActionDisabled : "",
              ].join(" ")}
            >
              {t("project.task.description.editor.toolbar.insertTable", "Insert table")}
            </button>

            {tableButtonActive ? (
              <>
                <span className="my-1 h-px w-full bg-gray-200 dark:bg-gray-700" />
                {[
                  {
                    disabled: !canAddColumnBefore,
                    label: t(
                      "project.task.description.editor.toolbar.addColumnBefore", "Add column before",
                    ),
                    run: function () {
                      runTableCommand(function (chain) {
                        return chain.addColumnBefore();
                      });
                    },
                  },
                  {
                    disabled: !canAddColumnAfter,
                    label: t(
                      "project.task.description.editor.toolbar.addColumnAfter", "Add column after",
                    ),
                    run: function () {
                      runTableCommand(function (chain) {
                        return chain.addColumnAfter();
                      });
                    },
                  },
                  {
                    disabled: !canDeleteColumn,
                    label: t(
                      "project.task.description.editor.toolbar.deleteColumn", "Delete column",
                    ),
                    run: function () {
                      runTableCommand(function (chain) {
                        return chain.deleteColumn();
                      });
                    },
                  },
                  {
                    disabled: !canAddRowBefore,
                    label: t(
                      "project.task.description.editor.toolbar.addRowBefore", "Add row before",
                    ),
                    run: function () {
                      runTableCommand(function (chain) {
                        return chain.addRowBefore();
                      });
                    },
                  },
                  {
                    disabled: !canAddRowAfter,
                    label: t(
                      "project.task.description.editor.toolbar.addRowAfter", "Add row after",
                    ),
                    run: function () {
                      runTableCommand(function (chain) {
                        return chain.addRowAfter();
                      });
                    },
                  },
                  {
                    disabled: !canMergeCells,
                    label: t(
                      "project.task.description.editor.toolbar.mergeCells", "Merge cells",
                    ),
                    run: function () {
                      runTableCommand(function (chain) {
                        return chain.mergeCells();
                      });
                    },
                  },
                  {
                    disabled: !canSplitCell,
                    label: t(
                      "project.task.description.editor.toolbar.splitCell", "Split cell",
                    ),
                    run: function () {
                      runTableCommand(function (chain) {
                        return chain.splitCell();
                      });
                    },
                  },
                ].map(function (item) {
                  return (
                    <button
                      key={item.label}
                      type="button"
                      onMouseDown={function (event) {
                        event.preventDefault();
                      }}
                      onClick={item.run}
                      disabled={isReadOnly || item.disabled}
                      className={[
                        panelActionBase,
                        item.disabled ? panelActionDisabled : "",
                      ].join(" ")}
                    >
                      {item.label}
                    </button>
                  );
                })}
              </>
            ) : null}
          </ToolbarMenuPopover>
        ) : null}
      </div>



      <ToolbarIconButton
        disabled={isReadOnly}
        onClick={function () {
          runEditorCommand(function (chain) {
            return chain.toggleCodeBlock();
          });
        }}
        active={editor.isActive("codeBlock")}
        title={t("project.task.description.editor.toolbar.codeBlock", "Code block")}
      >
        <CodeBracketIcon className="h-4 w-4" />
      </ToolbarIconButton>

      {allowAttachments !== false ? (
        <>
       

          <ToolbarIconButton
            disabled={isReadOnly}
            onClick={function () {
              if (typeof onRequestAttach === "function") onRequestAttach();
            }}
            title={t(
              "project.task.description.editor.sidebar.attachFile",
              "Attach file",
            )}
          >
            <MdAttachFile className="h-4 w-4" />
          </ToolbarIconButton>
        </>
      ) : null}

        <ToolbarIconButton
          disabled={isReadOnly}
          onClick={function () {
            editor.chain().focus().undo().run();
          }}
        title={t("project.task.description.editor.toolbar.undo", "Undo")}
        >
            <MdUndo />
        </ToolbarIconButton>

      </div>
    </div>
  );
}

const TipTapEditor = forwardRef(function TipTapEditor(props, ref) {
  const {
    content,
    taskId,
    autosaveDebounceMs,
    autofocus,
    saveEditDescriptionEvent,
    onContentChange,
    deleteFileFromTask,
    uploadFileToTask,
    allowAttachments,
    editable = true,
  } = props;

  const { t } = useTranslation();

  const debounceTimerRef = useRef(null);
  const lastSavedRef = useRef("");
  const lastEmittedHtmlRef = useRef("");
  const didInitialContentLoadRef = useRef(false);
  const lastAppliedIncomingRef = useRef(null);
  const initialContentRef = useRef(
    typeof content === "string" && content.trim().length > 0
      ? content
      : "<p></p>",
  );
  const fileInputRef = useRef(null);
  const rootRef = useRef(null);
  const savePulseHideTimerRef = useRef(null);
  const onContentChangeRef = useRef(onContentChange);
  const saveEditDescriptionEventRef = useRef(saveEditDescriptionEvent);
  const sendEditorDataRef = useRef(function () {});
  const [isSaveHighlighted, setIsSaveHighlighted] = useState(false);
  const [isToolbarVisible, setIsToolbarVisible] = useState(false);

  const ids = useMemo(() => {
    return {
      taskId: taskId ? Number(taskId) : 0,
    };
  }, [taskId]);

  const editorRef = useRef(null);

  const editor = useEditor({
    extensions: buildDocumentEditorExtensions(StarterKit),
    content: initialContentRef.current,
    editable: editable !== false,
    autofocus:
      autofocus === true ||
      (autofocus !== false &&
        !hasMeaningfulHtmlContent(initialContentRef.current)),
    editorProps: {
      handleDrop: function (_view, event, _slice, moved) {
        if (editable === false) return false;
        if (moved) return false;

        const dt = event.dataTransfer;
        if (!dt || !dt.files || dt.files.length === 0) return false;

        event.preventDefault();
        uploadAndInsertFiles(dt.files);
        return true;
      },
    },
  });

  function showSavePulse() {
    setIsSaveHighlighted(true);
    if (savePulseHideTimerRef.current) {
      clearTimeout(savePulseHideTimerRef.current);
    }
    savePulseHideTimerRef.current = setTimeout(function () {
      setIsSaveHighlighted(false);
    }, 1000);
  }

  useEffect(() => {
    editorRef.current = editor;
  }, [editor]);

  useEffect(
    function () {
      if (!editor) return;
      editor.setEditable(editable !== false);
    },
    [editor, editable],
  );

  useEffect(
    function () {
      if (!editor) return;

      function handleFocus() {
        setIsToolbarVisible(true);
      }

      function handleBlur() {
        setIsToolbarVisible(false);
      }

      editor.on("focus", handleFocus);
      editor.on("blur", handleBlur);

      if (editor.isFocused) {
        setIsToolbarVisible(true);
      }

      return function () {
        editor.off("focus", handleFocus);
        editor.off("blur", handleBlur);
      };
    },
    [editor],
  );

  useEffect(() => {
    onContentChangeRef.current = onContentChange;
  }, [onContentChange]);

  useEffect(() => {
    saveEditDescriptionEventRef.current = saveEditDescriptionEvent;
  }, [saveEditDescriptionEvent]);

  useEffect(() => {
    if (!editor) return;

    editor.storage.branzy = editor.storage.branzy || {};
    editor.storage.branzy.deleteFileFromTask =
      typeof deleteFileFromTask === "function" ? deleteFileFromTask : null;

    editor.storage.branzy.saveDocument = function () {
      try {
        showSavePulse();
        var html = editor.getHTML();
        lastEmittedHtmlRef.current = html;
        if (typeof onContentChangeRef.current === "function") {
          onContentChangeRef.current(html);
        }
        if (typeof saveEditDescriptionEventRef.current === "function") {
          saveEditDescriptionEventRef.current(html);
        }
      } catch (e) {
        // ignore
      }
    };
  }, [editor, deleteFileFromTask]);

  async function uploadSingleFile(file) {
    // Prefer external uploader (e.g. TaskView keeps task.files in sync)
    if (typeof uploadFileToTask === "function") {
      const data = await Promise.resolve(uploadFileToTask(file));
      const id = data && data.fileId != null ? Number(data.fileId) : 0;
      if (!id) throw new Error("bad_upload_response");

      return {
        id: id,
        url: "/api/download_file/" + String(id),
        name: (data && data.fileName) || (file && file.name) || "file",
        size: (file && file.size) || null,
        mime: (file && file.type) || "",
      };
    }

    const tid = ids.taskId;
    if (!tid) throw new Error("missing_task_id");

    const formData = new FormData();
    formData.append("uploadFile", file);
    formData.append("source", "task");
    formData.append("sourceId", String(tid));

    const resp = await rest.post("/add_file", formData, {
      headers: { "Content-Type": "multipart/form-data" },
    });

    const data = resp && resp.data ? resp.data : {};
    const id = data.fileId != null ? Number(data.fileId) : 0;
    if (!id) throw new Error("bad_upload_response");

    return {
      id: id,
      url: "/api/download_file/" + String(id),
      name: data.fileName || (file && file.name) || "file",
      size: (file && file.size) || null,
      mime: (file && file.type) || "",
    };
  }

  async function uploadAndInsertFiles(fileList) {
    const e = editorRef.current;
    if (!e) return;

    const list = fileList ? Array.from(fileList) : [];
    for (let i = 0; i < list.length; i++) {
      const f = list[i];
      try {
        const meta = await uploadSingleFile(f);

        e.chain()
          .focus()
          .insertAttachment({
            id: meta.id,
            url: meta.url,
            name: meta.name,
            size: meta.size,
            mime: meta.mime,
          })
          .run();

        if (typeof saveEditDescriptionEventRef.current === "function") {
          const html = e.getHTML();
          lastEmittedHtmlRef.current = html;
          saveEditDescriptionEventRef.current(html);
        }
      } catch (err) {
        console.log("upload error", err);
      }
    }
  }

  // ✅ загрузка HTML в редактор
  useEffect(
    function () {
      if (!editor) return;

      var incoming = typeof content === "string" ? content : "";
      var applyIncoming = function (nextHtml) {
        var targetHtml =
          typeof nextHtml === "string" && nextHtml.trim().length > 0
            ? nextHtml
            : "<p></p>";
        var wasFocused = editor.isFocused;
        var selection = editor.state.selection;

        editor.commands.setContent(targetHtml, false);

        if (wasFocused && selection) {
          var max = editor.state.doc.content.size;
          var from = Math.min(selection.from, max);
          var to = Math.min(selection.to, max);
          if (from < 0) from = 0;
          if (to < 0) to = 0;
          try {
            editor.commands.setTextSelection({ from: from, to: to });
          } catch (e) {}
        }

        // Safari can occasionally render an empty doc on first paint right after mount.
        // Re-apply content on the next frame if meaningful content was lost.
        if (
          hasMeaningfulHtmlContent(targetHtml) &&
          typeof requestAnimationFrame === "function"
        ) {
          requestAnimationFrame(function () {
            if (!editor || editor.isDestroyed) return;
            if (hasMeaningfulHtmlContent(editor.getHTML())) return;
            editor.commands.setContent(targetHtml, false);
          });
        }
      };

      // Avoid resetting selection/cursor on each autosave/state sync.
      // Only apply incoming HTML when it's truly an external change.
      if (!didInitialContentLoadRef.current) {
        applyIncoming(incoming);
        didInitialContentLoadRef.current = true;
        lastAppliedIncomingRef.current = incoming;
        return;
      }

      if (incoming === lastEmittedHtmlRef.current) {
        lastAppliedIncomingRef.current = incoming;
        return;
      }

      if (incoming === lastAppliedIncomingRef.current) {
        return;
      }

      var currentHtml = editor.getHTML();
      if (incoming === currentHtml) {
        lastAppliedIncomingRef.current = incoming;
        return;
      }

      applyIncoming(incoming);
      lastAppliedIncomingRef.current = incoming;
    },
    [editor, content],
  );

  // Debounced save after the latest editor change.
  useEffect(
    function () {
      if (!editor) return;
      if (!autosaveDebounceMs || autosaveDebounceMs <= 0) return;

      function handleUpdate() {
        if (debounceTimerRef.current) clearTimeout(debounceTimerRef.current);
        debounceTimerRef.current = setTimeout(function () {
          var html = editor.getHTML();
          if (html === lastSavedRef.current) return;
          lastSavedRef.current = html;
          lastEmittedHtmlRef.current = html;
          showSavePulse();
          if (onContentChangeRef.current) onContentChangeRef.current(html);
          if (saveEditDescriptionEventRef.current) saveEditDescriptionEventRef.current(html);
        }, autosaveDebounceMs);
      }

      editor.on("update", handleUpdate);

      return function () {
        editor.off("update", handleUpdate);
        if (debounceTimerRef.current) {
          clearTimeout(debounceTimerRef.current);
          debounceTimerRef.current = null;
        }
      };
    },
    [editor, autosaveDebounceMs],
  );

  useEffect(
    function () {
      return function () {
        if (savePulseHideTimerRef.current) {
          clearTimeout(savePulseHideTimerRef.current);
          savePulseHideTimerRef.current = null;
        }
      };
    },
    [],
  );

  function sendEditorData() {
    if (!editor) return;
    showSavePulse();
    var html = editor.getHTML();
    lastEmittedHtmlRef.current = html;
    if (onContentChangeRef.current) {
      onContentChangeRef.current(html);
    }
    if (saveEditDescriptionEventRef.current) {
      saveEditDescriptionEventRef.current(html);
    }
  }

  useEffect(
    function () {
      sendEditorDataRef.current = sendEditorData;
    },
    [editor, onContentChange, saveEditDescriptionEvent],
  );

  useEffect(
    function () {
      if (!editor) return;
      var browserDocument =
        typeof window !== "undefined" && window.document
          ? window.document
          : null;
      if (!browserDocument) return;

      function handleKeyDown(event) {
        if ((!event.ctrlKey && !event.metaKey) || event.altKey) return;
        if (String(event.key || "").toLowerCase() !== "s") return;

        event.preventDefault();
        if (event.repeat) return;
        sendEditorDataRef.current();
      }

      browserDocument.addEventListener("keydown", handleKeyDown);
      return function () {
        browserDocument.removeEventListener("keydown", handleKeyDown);
      };
    },
    [editor],
  );

  function handleEditorSurfaceMouseDown(event) {
    if (editable === false) return;
    if (!editor) return;

    const target = event.target;
    if (isInteractiveEditorSurfaceTarget(target)) return;
    if (target instanceof Element && target.closest(".ProseMirror")) return;

    event.preventDefault();
    editor.chain().focus("end").run();
  }

  useImperativeHandle(
    ref,
    function () {
      return {
        save: function () {
          sendEditorData();
        },
        getHTML: function () {
          if (!editor) return "";
          return editor.getHTML();
        },
        focus: function () {
          if (!editor) return;
          editor.chain().focus().run();
        },
      };
    },
    [editor],
  );

  return (
    <React.Fragment>
      <style>{`
        .tiptap-editor {
          display: flex;
          height: 100%;
          min-height: 160px;
          cursor: text;
        }

        .tiptap-editor .ProseMirror {
          min-height: 100%;
          width: 100%;
        }

        .ProseMirror:focus {
          outline: none !important;
          box-shadow: none !important;
        }

        .tiptap-root--infinite {
          height: 100%;
          min-height: 100%;
          display: flex;
          flex-direction: column;
        }

        .tiptap-root--infinite .tiptap-editor {
          min-height: 0;
          overflow-y: auto;
          overflow-x: hidden;
        }
      `}</style>

      <div
        ref={rootRef}
        className="tiptap-root--infinite relative z-[1] h-full w-full bg-transparent"
      >
        {allowAttachments !== false ? (
          <input
            ref={fileInputRef}
            type="file"
            className="hidden"
            multiple
            onChange={async function (e) {
              const files = e.target.files;
              if (!files || files.length === 0) return;
              await uploadAndInsertFiles(files);
              e.target.value = "";
            }}
          />
        ) : null}

        <div className="flex min-h-0 flex-1 items-stretch gap-3">
          <div className="flex-1 min-w-0 w-full space-y-4">
            <div
              className="flex w-full min-h-[320px] cursor-text"
              onMouseDown={handleEditorSurfaceMouseDown}
            >
              <EditorContent
                editor={editor}
                className="tiptap-editor w-full flex-1 px-4 text-base leading-6 text-gray-900 dark:text-gray-300"
              />
            </div>

          </div>

          <MenuBar
            editor={editor}
            allowAttachments={allowAttachments}
            isReadOnly={editable === false}
            isSaveHighlighted={isSaveHighlighted}
            isVisible={isToolbarVisible}
            onSave={sendEditorData}
            onRequestAttach={function () {
              if (fileInputRef.current) fileInputRef.current.click();
            }}
          />
        </div>
      </div>
    </React.Fragment>
  );
});

export default TipTapEditor;
