from __future__ import annotations

import json
import logging
import re


_logger = logging.getLogger(__name__)


class DiffPatchApplyError(ValueError):
    pass


class DiffPatcher:
    _LIST_ITEM_RE = re.compile(r"^(?:[-*+]\s+|\d+\.\s+)")

    @classmethod
    def split_text_to_paragraphs(cls, src: str) -> list[str]:
        normalized = (src or "").replace("\r\n", "\n").replace("\r", "\n")
        parts: list[str] = []
        for raw_line in normalized.split("\n"):
            if not raw_line.strip():
                continue
            parts.append(raw_line)
        return parts

    @classmethod
    def _is_list_item_line(cls, line: str) -> bool:
        s = (line or "").strip()
        if not s:
            return False
        return bool(cls._LIST_ITEM_RE.match(s))

    @classmethod
    def join_paragraphs_for_markdown(cls, paragraphs: list[str]) -> str:
        if not paragraphs:
            return ""

        out = [paragraphs[0]]
        for idx in range(1, len(paragraphs)):
            prev = paragraphs[idx - 1]
            curr = paragraphs[idx]

            prev_is_list = cls._is_list_item_line(prev)
            curr_is_list = cls._is_list_item_line(curr)

            if prev_is_list and curr_is_list:
                sep = "\n"
            elif (not prev_is_list) and curr_is_list and prev.rstrip().endswith(":"):
                # "Тезисы:" -> "- ..." should remain tightly coupled.
                sep = "\n"
            else:
                # Paragraph-level separation to avoid Markdown block merging.
                sep = "\n\n"

            out.append(sep + curr)

        return "".join(out)

    @staticmethod
    def _try_parse_json_object(raw: str):
        if not isinstance(raw, str):
            return None

        s = raw.strip()
        if not s:
            return None

        fence_match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", s, flags=re.IGNORECASE)
        if fence_match:
            s = fence_match.group(1).strip()

        try:
            return json.loads(s)
        except Exception:
            pass

        first = s.find("{")
        last = s.rfind("}")
        if first >= 0 and last > first:
            try:
                return json.loads(s[first: last + 1])
            except Exception:
                return None

        return None

    @classmethod
    def _log_error(cls, message: str, **payload) -> None:
        try:
            if payload:
                raw = json.dumps(payload, ensure_ascii=False, default=str)
                _logger.warning("diff_patcher.%s | %s", message, raw)
            else:
                _logger.warning("diff_patcher.%s", message)
        except Exception:
            pass

    @classmethod
    def parse_diff_operations_payload(
        cls,
        raw: str,
    ) -> list[dict]:
        data = cls._try_parse_json_object(raw)
        if not isinstance(data, dict):
            cls._log_error(
                "parse_diff_operations_payload.invalid_json",
                raw_preview=(raw or "")[:2000],
            )
            raise DiffPatchApplyError("Model returned invalid JSON for diff operations")

        operations = data.get("operations")
        if not isinstance(operations, list):
            cls._log_error(
                "parse_diff_operations_payload.missing_operations",
                data_type=type(data).__name__,
            )
            raise DiffPatchApplyError("Field 'operations' is missing or not a list")

        if len(operations) > 200:
            cls._log_error(
                "parse_diff_operations_payload.too_many_ops",
                count=len(operations),
            )
            raise DiffPatchApplyError("Too many diff operations in model response")

        parsed = []
        for op_idx, raw_op in enumerate(operations):
            if not isinstance(raw_op, dict):
                cls._log_error(
                    "parse_diff_operations_payload.op_not_object",
                    op_idx=op_idx,
                    raw_op_type=type(raw_op).__name__,
                )
                raise DiffPatchApplyError(f"Operation #{op_idx + 1} must be an object")

            op_name = str(raw_op.get("op") or "").strip()
            if op_name not in {"replace", "insert_after", "delete"}:
                cls._log_error(
                    "parse_diff_operations_payload.unsupported_op",
                    op_idx=op_idx,
                    op_name=op_name,
                )
                raise DiffPatchApplyError(
                    f"Unsupported operation '{op_name}' at position {op_idx + 1}"
                )

            raw_index = raw_op.get("index")
            if isinstance(raw_index, bool):
                cls._log_error(
                    "parse_diff_operations_payload.invalid_index_type",
                    op_idx=op_idx,
                    raw_index=raw_index,
                )
                raise DiffPatchApplyError(
                    f"Invalid index type for operation #{op_idx + 1}"
                )
            try:
                index = int(raw_index)
            except Exception as exc:
                cls._log_error(
                    "parse_diff_operations_payload.invalid_index_value",
                    op_idx=op_idx,
                    raw_index=raw_index,
                )
                raise DiffPatchApplyError(
                    f"Missing or invalid index for operation #{op_idx + 1}"
                ) from exc

            op = {"op": op_name, "index": index}

            if op_name in {"replace", "delete"}:
                raw_expected = raw_op.get("expected")
                if not isinstance(raw_expected, str) or not raw_expected.strip():
                    cls._log_error(
                        "parse_diff_operations_payload.missing_expected",
                        op_idx=op_idx,
                        op_name=op_name,
                    )
                    raise DiffPatchApplyError(
                        f"Field 'expected' is required for operation '{op_name}'"
                    )
                op["expected"] = raw_expected

            if op_name in {"replace", "insert_after"}:
                raw_value = raw_op.get("value")
                if not isinstance(raw_value, str) or not raw_value.strip():
                    cls._log_error(
                        "parse_diff_operations_payload.missing_value",
                        op_idx=op_idx,
                        op_name=op_name,
                    )
                    raise DiffPatchApplyError(
                        f"Field 'value' is required for operation '{op_name}'"
                    )
                op["value"] = raw_value

            parsed.append(op)

        return parsed

    @classmethod
    def apply_paragraph_diff_patch(
        cls,
        base_text: str,
        operations: list[dict],
    ) -> str:
        if not isinstance(operations, list):
            cls._log_error(
                "apply_patch.operations_not_list",
                operations_type=type(operations).__name__,
            )
            raise DiffPatchApplyError("Diff operations payload is not a list")

        if not operations:
            return base_text or ""

        paragraphs = cls.split_text_to_paragraphs(base_text)
        working = list(paragraphs)

        for op_idx, op in enumerate(operations):
            op_name = op["op"]
            index = op["index"]

            if op_name == "insert_after":
                if index < -1 or index >= len(working):
                    cls._log_error(
                        "apply_patch.insert_after.index_out_of_range",
                        op_idx=op_idx,
                        index=index,
                        current_count=len(working),
                    )
                    raise DiffPatchApplyError(
                        f"Operation #{op_idx + 1}: index {index} out of range for insert_after"
                    )
                insert_pos = index + 1
                working.insert(insert_pos, op["value"])
                continue

            if index < 0 or index >= len(working):
                cls._log_error(
                    "apply_patch.index_out_of_range",
                    op_idx=op_idx,
                    index=index,
                    current_count=len(working),
                )
                raise DiffPatchApplyError(
                    f"Operation #{op_idx + 1}: index {index} out of range"
                )

            current = working[index] or ""
            expected = op.get("expected") or ""
            if current != expected:
                cls._log_error(
                    "apply_patch.expected_mismatch",
                    op_idx=op_idx,
                    index=index,
                    expected=expected,
                    current=current,
                    full_current_preview=working[max(0, index - 2): index + 3],
                )
                raise DiffPatchApplyError(
                    f"Operation #{op_idx + 1}: expected paragraph mismatch at index {index}"
                )

            if op_name == "replace":
                working[index] = op["value"]
            elif op_name == "delete":
                del working[index]
            else:
                cls._log_error(
                    "apply_patch.unsupported_op_runtime",
                    op_idx=op_idx,
                    op_name=op_name,
                )
                raise DiffPatchApplyError(
                    f"Operation #{op_idx + 1}: unsupported operation '{op_name}'"
                )

        return cls.join_paragraphs_for_markdown(working)
