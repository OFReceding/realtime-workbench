from __future__ import annotations

from services.storage import workspace_history


def test_workspace_history_round_trip_preserves_full_snapshot(tmp_path, monkeypatch):
    monkeypatch.setattr(workspace_history, "DB_PATH", str(tmp_path / "workspace_history.db"))
    workspace_history.init_db()

    snapshot = {
        "transcriptions": ["First statement", "Second statement"],
        "interviewerPartial": "",
        "candidateTranscriptions": ["Local microphone"],
        "qaPairs": [{"id": "qa-1", "question": "Q?", "answer": "A"}],
        "tasks": [
            {"id": "base-1", "lane": "base", "anchorIndex": 0, "output": "译文"},
            {"id": "manual-1", "lane": "manual", "instruction": "总结", "output": "结论"},
        ],
        "answerProfile": "meeting",
        "voiceEnabled": True,
        "jobDescription": "",
        "savedAt": 10,
    }

    saved = workspace_history.save_snapshot(
        "session-1",
        snapshot,
        answer_profile="meeting",
        started_at=10,
        ended_at=20,
    )

    assert saved["transcript_count"] == 2
    assert saved["qa_count"] == 1
    assert saved["task_count"] == 2
    assert workspace_history.list_sessions()[0]["id"] == "session-1"
    detail = workspace_history.get_session("session-1")
    assert detail is not None
    assert detail["snapshot"] == snapshot
    assert workspace_history.delete_session("session-1") is True
    assert workspace_history.get_session("session-1") is None


def test_workspace_history_upserts_same_session(tmp_path, monkeypatch):
    monkeypatch.setattr(workspace_history, "DB_PATH", str(tmp_path / "workspace_history.db"))
    workspace_history.init_db()

    workspace_history.save_snapshot(
        "session-2",
        {"transcriptions": ["draft"], "tasks": [], "qaPairs": []},
        started_at=1,
    )
    workspace_history.save_snapshot(
        "session-2",
        {"transcriptions": ["final"], "tasks": [], "qaPairs": []},
        started_at=1,
        ended_at=2,
    )

    items = workspace_history.list_sessions()
    assert len(items) == 1
    assert items[0]["preview"] == "final"


def test_clear_transcriptions_keeps_answers_and_tasks(tmp_path, monkeypatch):
    monkeypatch.setattr(workspace_history, "DB_PATH", str(tmp_path / "workspace_history.db"))
    workspace_history.init_db()
    snapshot = {
        "transcriptions": ["spoken"],
        "interviewerPartial": "partial",
        "candidateTranscriptions": ["my voice"],
        "qaPairs": [{"id": "qa-1", "question": "Q", "answer": "A"}],
        "tasks": [{"id": "task-1", "lane": "base", "output": "译文"}],
        "answerProfile": "meeting",
        "voiceEnabled": True,
        "jobDescription": "",
        "savedAt": 1,
    }
    workspace_history.save_snapshot("session-clear", snapshot, started_at=1)

    workspace_history.clear_transcriptions("session-clear")

    detail = workspace_history.get_session("session-clear")
    assert detail is not None
    assert detail["snapshot"]["transcriptions"] == []
    assert detail["snapshot"]["candidateTranscriptions"] == []
    assert detail["snapshot"]["interviewerPartial"] == ""
    assert detail["snapshot"]["qaPairs"] == snapshot["qaPairs"]
    assert detail["snapshot"]["tasks"][0]["output"] == "译文"
    assert detail["snapshot"]["tasks"][0]["anchorIndex"] is None
