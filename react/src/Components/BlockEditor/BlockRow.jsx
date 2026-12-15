import React from "react";
import { useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import { MdDragIndicator } from "react-icons/md";
import DragHandle from "../DragHandle";
import EditableInline from "./EditableInline";
import { inlineToHtml } from "./blockModel/inlineHtml";
import AttachmentBlock from "./AttachmentBlock";
import DiagramAttachmentBlock from "./DiagramAttachmentBlock";
import GanttBlock from "./GanttBlock";
import LinkedTasksBlock from "./LinkedTasksBlock";
import TableBlock from "./TableBlock";

// Рендер одного блока. Текстовые блоки редактируются через EditableInline,
// attachment/table — свои компоненты.
// Каждый блок обёрнут общим контейнером с grip-ручкой слева (drag-reorder).
// Вся структурная логика живёт в BlockEditor; сюда приходят готовые handlers.

const TEXT_CLASS_BY_TYPE = {
  paragraph: "text-base leading-6",
  heading1: "text-2xl font-bold leading-8",
  heading2: "text-xl font-semibold leading-7",
  heading3: "text-lg font-semibold leading-6",
  list: "text-base leading-6",
};

function headingClass(level) {
  if (level === 2) return TEXT_CLASS_BY_TYPE.heading2;
  if (level === 3) return TEXT_CLASS_BY_TYPE.heading3;
  return TEXT_CLASS_BY_TYPE.heading1;
}

function EditableSurface(props) {
  const { block, handlers, editable, generation, extraClass } = props;
  return (
    <EditableInline
      blockId={block.id}
      content={block.content || []}
      generation={generation}
      editable={editable}
      className={[
        "be-editable min-w-0 flex-1 outline-none",
        extraClass || "",
      ].join(" ")}
      registerRef={handlers.registerRef}
      onInput={handlers.onInput}
      onPaste={handlers.onPaste}
      onEnter={handlers.onEnter}
      onBackspaceAtStart={handlers.onBackspaceAtStart}
      onDeleteAtEnd={handlers.onDeleteAtEnd}
      onTab={handlers.onTab}
      onArrowUp={handlers.onArrowUp}
      onArrowDown={handlers.onArrowDown}
      onFocus={handlers.onFocus}
      onBlur={handlers.onBlur}
    />
  );
}

function renderInner(props) {
  const { block, handlers, editable, generation, marker, t } = props;

  const indent = block.indent || 0;
  const indentStyle = indent > 0 ? { paddingLeft: indent * 1.5 + "rem" } : undefined;

  if (block.type === "paragraph") {
    return (
      <EditableSurface block={block} handlers={handlers} editable={editable} generation={generation} />
    );
  }

  if (block.type === "heading") {
    return (
      <EditableSurface
        block={block}
        handlers={handlers}
        editable={editable}
        generation={generation}
        extraClass={headingClass(block.level)}
      />
    );
  }

  if (block.type === "bullet_list_item" || block.type === "ordered_list_item") {
    return (
      <div className="flex items-start gap-2" style={indentStyle}>
        <span className="be-marker select-none pt-[0.15rem] text-gray-500 dark:text-slate-400">
          {marker}
        </span>
        <EditableSurface block={block} handlers={handlers} editable={editable} generation={generation} extraClass={TEXT_CLASS_BY_TYPE.list} />
      </div>
    );
  }

  if (block.type === "to_do") {
    return (
      <div className="flex items-start gap-2" style={indentStyle}>
        <input
          type="checkbox"
          className="be-check mt-[0.28rem] h-4 w-4 shrink-0 cursor-pointer accent-indigo-600"
          checked={Boolean(block.checked)}
          disabled={!editable}
          onChange={function () {
            handlers.onToggleChecked(block.id);
          }}
        />
        <EditableSurface
          block={block}
          handlers={handlers}
          editable={editable}
          generation={generation}
          extraClass={[
            TEXT_CLASS_BY_TYPE.list,
            block.checked ? "line-through text-gray-400 dark:text-slate-500" : "",
          ].join(" ")}
        />
      </div>
    );
  }

  if (block.type === "attachment") {
    if (block.editor === "drawio") {
      return <DiagramAttachmentBlock block={block} editable={editable} onFocus={function () { handlers.onFocus(block.id); }} onRemove={function (attachment) { handlers.onRemoveBlock(block.id, attachment); }} onRename={function (name) { return handlers.onRenameBlock(block.id, name); }} />;
    }
    return <AttachmentBlock block={block} editable={editable} onFocus={function () { handlers.onFocus(block.id); }} onRemove={function (attachment) { handlers.onRemoveBlock(block.id, attachment); }} onRename={function (name) { return handlers.onRenameBlock(block.id, name); }} />;
  }

  if (block.type === "table") {
    return <TableBlock block={block} handlers={handlers} editable={editable} t={t} />;
  }

  if (block.type === "linked_tasks") {
    return (
      <LinkedTasksBlock
        block={block}
        taskId={handlers.taskId}
        editable={editable}
        onFocus={function () { handlers.onFocus(block.id); }}
        onColumnWidthsChange={function (widths) { handlers.onLinkedTaskWidthsChange(block.id, widths); }}
      />
    );
  }

  if (block.type === "stage_gantt") {
    return (
      <GanttBlock
        block={block}
        editable={editable}
        onFocus={function () { handlers.onFocus(block.id); }}
        onChange={function (stages) { handlers.onGanttChange(block.id, stages); }}
      />
    );
  }

  return null;
}

// Верхний отступ заголовков вешаем на обёртку строки, а не на текст:
// так он двигает и ручку перетаскивания вместе с блоком.
const ROW_MARGIN_BY_HEADING_LEVEL = { 1: "mt-4", 2: "mt-3", 3: "mt-2" };

function rowMarginClass(block) {
  if (block.type !== "heading") return "";
  return ROW_MARGIN_BY_HEADING_LEVEL[block.level] || ROW_MARGIN_BY_HEADING_LEVEL[1];
}

export default function BlockRow(props) {
  const { block, handlers, editable, dragOver, isDragging, isSelected, t } = props;
  const {
    attributes,
    listeners,
    setNodeRef,
    setActivatorNodeRef,
    transform,
    transition,
  } = useSortable({
    id: String(block.id),
    disabled: !editable,
  });

  const safeTransform = transform
    ? {
        ...transform,
        scaleX: 1,
        scaleY: 1,
      }
    : null;

  const style = {
    transform: CSS.Transform.toString(safeTransform),
    transition: transition,
    opacity: isDragging ? 0.8 : 1,
    zIndex: isDragging ? 20 : "auto",
  };

  return (
    <div
      ref={setNodeRef}
      style={style}
      className={[
        "be-row-wrap group flex items-start gap-1",
        rowMarginClass(block),
        dragOver ? "be-dragover" : "",
        isDragging ? "be-dragging" : "",
        isSelected ? "be-selected" : "",
      ].join(" ")}
      data-block-id={block.id}
    >
      {editable ? (
        <DragHandle
          ref={setActivatorNodeRef}
          className="be-grip mt-1 h-5 w-4 shrink-0 opacity-0 transition-opacity duration-150 group-hover:opacity-100"
          title={t("components.blockEditor.blockRow.accessibility.dragToReorder", "Drag to reorder")}
          aria-label={t("components.blockEditor.blockRow.accessibility.dragToReorder", "Drag to reorder")}
          disabled={!editable}
          {...attributes}
          {...listeners}
        >
          <MdDragIndicator className="h-4 w-4" />
        </DragHandle>
      ) : null}

      <div className="be-row-body min-w-0 flex-1">{renderInner(props)}</div>
    </div>
  );
}
