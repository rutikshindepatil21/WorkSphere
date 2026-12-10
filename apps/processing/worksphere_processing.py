"""Streaming task-activity export processor.

Uses a file iterator and bounded buffers; it does not load the complete export into memory.
"""

import csv
import json
import sqlite3
import tempfile
from collections import Counter
from datetime import date
from pathlib import Path
from typing import Iterator


REQUIRED_FIELDS = {"task_id", "project_id", "assignee_id", "status", "due_date", "updated_at"}


def iter_valid_events(path: str | Path, seen: sqlite3.Connection) -> Iterator[dict]:
    with open(path, "r", encoding="utf-8", newline="") as source:
        reader = csv.DictReader(source)
        missing = REQUIRED_FIELDS - set(reader.fieldnames or [])
        if missing:
            raise ValueError(f"Missing required columns: {sorted(missing)}")
        for line_number, row in enumerate(reader, start=2):
            if not row["task_id"].strip():
                raise ValueError(f"Line {line_number}: task_id is required")
            duplicate_key = (row["task_id"], row["updated_at"])
            cursor = seen.execute(
                "INSERT OR IGNORE INTO seen_events (task_id, updated_at) VALUES (?, ?)",
                duplicate_key,
            )
            if cursor.rowcount == 0:
                continue
            yield row


def process_events(
    input_path: str | Path,
    csv_output: str | Path,
    json_output: str | Path,
    today: date | None = None,
) -> dict:
    today = today or date.today()
    status_counts: Counter[str] = Counter()
    overdue_by_project: Counter[str] = Counter()
    assignee_tasks: Counter[str] = Counter()
    processed = 0

    csv_output = Path(csv_output)
    json_output = Path(json_output)
    csv_output.parent.mkdir(parents=True, exist_ok=True)
    json_output.parent.mkdir(parents=True, exist_ok=True)

    with tempfile.TemporaryDirectory(prefix="worksphere-seen-") as directory:
        seen = sqlite3.connect(Path(directory) / "seen.sqlite")
        try:
            seen.execute(
                "CREATE TABLE seen_events (task_id TEXT NOT NULL, updated_at TEXT NOT NULL, PRIMARY KEY (task_id, updated_at))"
            )
            with csv_output.open("w", encoding="utf-8", newline="") as destination:
                writer = csv.DictWriter(destination, fieldnames=[
                    "task_id", "project_id", "assignee_id", "status", "due_date", "overdue",
                ])
                writer.writeheader()
                for event in iter_valid_events(input_path, seen):
                    processed += 1
                    status_counts[event["status"]] += 1
                    assignee_tasks[event["assignee_id"]] += 1
                    overdue = False
                    if event["status"] != "done" and event["due_date"]:
                        try:
                            overdue = date.fromisoformat(event["due_date"]) < today
                        except ValueError as error:
                            raise ValueError(f"Invalid due_date for task {event['task_id']}: {event['due_date']}") from error
                    if overdue:
                        overdue_by_project[event["project_id"]] += 1
                    writer.writerow({
                        "task_id": event["task_id"],
                        "project_id": event["project_id"],
                        "assignee_id": event["assignee_id"],
                        "status": event["status"],
                        "due_date": event["due_date"],
                        "overdue": str(overdue).lower(),
                    })
        finally:
            seen.close()

    report = {
        "processed_events": processed,
        "status_counts": dict(status_counts),
        "overdue_by_project": dict(overdue_by_project),
        "task_count_by_assignee": dict(assignee_tasks),
    }
    json_output.write_text(json.dumps(report, indent=2), encoding="utf-8")
    return report
