from fastapi.testclient import TestClient

from app.main import app
import os

os.environ.setdefault("ANALYTICS_SERVICE_TOKEN", "local-dev-service-token")


client = TestClient(app)


def test_project_analytics_success():
    response = client.post("/api/v1/analytics/project", headers={"x-service-token": "local-dev-service-token"}, json={
        "organization_id": "org-1",
        "project_id": "project-1",
        "tasks": [
            {"status": "done", "due_date": "2024-10-20"},
            {"status": "blocked", "due_date": "2024-10-21"},
        ],
        "cycle_times_days": [2.0, 4.0],
    })
    assert response.status_code == 200
    body = response.json()
    assert body["completion_percent"] == 50.0
    assert body["blocked_count"] == 1
    assert body["health"] == "blocked"
    assert body["correlation_id"]


def test_project_analytics_rejects_unknown_status():
    response = client.post("/api/v1/analytics/project", headers={"x-service-token": "local-dev-service-token"}, json={
        "organization_id": "org-1",
        "project_id": "project-1",
        "tasks": [{"status": "unknown"}],
    })
    assert response.status_code == 422


def test_grounded_answer_without_evidence():
    response = client.post("/api/v1/ai/answer", headers={"x-service-token": "local-dev-service-token"}, json={
        "organization_id": "org-1",
        "project_id": "project-1",
        "question": "What risks exist?",
        "evidence": [],
    })
    assert response.status_code == 200
    body = response.json()
    assert "Not enough" in body["answer"]
    assert body["sources"] == []
    assert body["confidence"] == "low"
