#!/usr/bin/env python3
"""Summarize BRANZY_PERF JSON records from stdin."""
import json
import math
import sys
from collections import defaultdict


def percentile(values, p):
    return sorted(values)[max(0, math.ceil(len(values) * p) - 1)]


def main():
    groups, slow = defaultdict(list), defaultdict(list)
    for line in sys.stdin:
        if "BRANZY_PERF " not in line:
            continue
        try:
            item = json.loads(line.split("BRANZY_PERF ", 1)[1])
            if item.get("type") == "api":
                key = ("API", item["method"] + " " + item["route"])
                for sql in item.get("slow_sql", []):
                    slow[(key[1], sql["fingerprint"])].append(sql["duration_ms"])
            elif item.get("type") == "page":
                key = ("PAGE", item["page"])
            else:
                continue
            groups[key].append(item)
        except (ValueError, KeyError, TypeError):
            continue
    print("TYPE NAME | COUNT | P50 ms | P95 ms | ERRORS | AVG SQL ms | AVG SQL count")
    for (kind, name), items in sorted(groups.items(), key=lambda pair: percentile([x["duration_ms"] for x in pair[1]], .95), reverse=True):
        times = [x["duration_ms"] for x in items]
        errors = sum(x.get("status", 200) >= 400 for x in items)
        sql_ms = sum(x.get("sql_ms", 0) for x in items) / len(items)
        sql_count = sum(x.get("sql_count", 0) for x in items) / len(items)
        print(f"{kind} {name} | {len(items)} | {percentile(times, .5):.1f} | {percentile(times, .95):.1f} | {errors} | {sql_ms:.1f} | {sql_count:.1f}")
    if slow:
        print("\nSLOW SQL (>=100 ms; up to 10 per request): route | fingerprint | count | p95 ms")
        for (route, fingerprint), times in sorted(slow.items(), key=lambda pair: sum(pair[1]), reverse=True):
            print(f"{route} | {fingerprint} | {len(times)} | {percentile(times, .95):.1f}")


if __name__ == "__main__":
    main()
