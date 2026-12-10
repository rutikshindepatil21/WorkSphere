import csv
import tempfile
from datetime import date
from pathlib import Path

from worksphere_processing import process_events


def test_processes_tasks_and_deduplicates_events():
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        source = root / "events.csv"
        source.write_text(
            "task_id,project_id,assignee_id,status,due_date,updated_at\n"
            "task-1,project-a,user-1,in_progress,2024-10-20,2024-10-20T10:00:00Z\n"
            "task-1,project-a,user-1,in_progress,2024-10-20,2024-10-20T10:00:00Z\n"
            "task-2,project-a,user-2,done,2024-10-22,2024-10-21T10:00:00Z\n",
            encoding="utf-8",
        )
        csv_output = root / "report.csv"
        json_output = root / "report.json"
        report = process_events(source, csv_output, json_output, date(2024, 10, 21))

        assert report["processed_events"] == 2
        assert report["overdue_by_project"]["project-a"] == 1
        assert report["status_counts"]["done"] == 1
        assert len(list(csv.DictReader(csv_output.open()))) == 2


def test_rejects_missing_required_columns():
    with tempfile.TemporaryDirectory() as directory:
        root = Path(directory)
        source = root / "events.csv"
        source.write_text("task_id,status\n1,done\n", encoding="utf-8")
        try:
            process_events(source, root / "report.csv", root / "report.json")
        except ValueError as error:
            assert "Missing required columns" in str(error)
        else:
            raise AssertionError("Expected validation error")
