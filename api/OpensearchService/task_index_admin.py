"""Create, validate, and explicitly delete a versioned task ANN index.

Examples:
  python3 task_index_admin.py create --index branzy_task_chunks_v2
  python3 task_index_admin.py verify --index branzy_task_chunks_v2
  python3 task_index_admin.py delete --index branzy_task_chunks_v1 \\
      --confirm-index branzy_task_chunks_v1
"""

from __future__ import annotations

import argparse
import json
import re
import sys

from create_task_indices import TASK_PROPERTIES
from opensearch_client import chunk_mapping, client


INDEX_NAME_RE = re.compile(r"^branzy_task_chunks_v[1-9][0-9]*$")


def valid_index_name(index: str) -> str:
    if not INDEX_NAME_RE.fullmatch(index):
        raise argparse.ArgumentTypeError(
            "index must look like branzy_task_chunks_v2 (a positive numeric version)"
        )
    return index


def index_knn_enabled(settings: dict, index: str) -> bool:
    value = settings[index]["settings"]["index"].get("knn", False)
    return str(value).lower() == "true"


def verify(index: str) -> bool:
    if not client.indices.exists(index=index):
        print(f"Index does not exist: {index}", file=sys.stderr)
        return False

    settings = client.indices.get_settings(index=index)
    mappings = client.indices.get_mapping(index=index)
    properties = mappings[index]["mappings"].get("properties", {})
    embedding = properties.get("embedding", {})
    problems = []
    if not index_knn_enabled(settings, index):
        problems.append("index.knn is not true")
    if embedding.get("type") != "knn_vector":
        problems.append("embedding is not a knn_vector")
    if int(embedding.get("dimension", 0)) != 1024:
        problems.append(f"embedding dimension is {embedding.get('dimension')!r}, expected 1024")

    if problems:
        print(f"INVALID {index}: " + "; ".join(problems), file=sys.stderr)
        return False

    print(json.dumps({
        "index": index,
        "index.knn": True,
        "embedding": {"type": embedding["type"], "dimension": embedding["dimension"]},
    }, ensure_ascii=False, indent=2))
    return True


def create(index: str) -> None:
    if client.indices.exists(index=index):
        raise SystemExit(f"Refusing to overwrite existing index: {index}")
    client.indices.create(index=index, body=chunk_mapping(TASK_PROPERTIES))
    print(f"Created {index}")
    if not verify(index):
        raise SystemExit("The new index did not pass validation")


def delete(index: str, confirmation: str | None) -> None:
    if confirmation != index:
        raise SystemExit(
            "Refusing to delete. Repeat the exact name with --confirm-index " + index
        )
    if not client.indices.exists(index=index):
        raise SystemExit(f"Index does not exist: {index}")
    client.indices.delete(index=index)
    print(f"Deleted {index}")


def main() -> None:
    parser = argparse.ArgumentParser(description=__doc__)
    subcommands = parser.add_subparsers(dest="command", required=True)
    for command in ("create", "verify", "delete"):
        subparser = subcommands.add_parser(command)
        subparser.add_argument("--index", required=True, type=valid_index_name)
        if command == "delete":
            subparser.add_argument("--confirm-index", required=True)
    args = parser.parse_args()

    if args.command == "create":
        create(args.index)
    elif args.command == "verify":
        raise SystemExit(0 if verify(args.index) else 1)
    else:
        delete(args.index, args.confirm_index)


if __name__ == "__main__":
    main()
