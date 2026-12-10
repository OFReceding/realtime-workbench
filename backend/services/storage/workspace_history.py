"""Persistent conversation history for the realtime workbench.

The current session remains in memory for low-latency streaming.  This module
stores a debounced snapshot so completed transcripts, per-segment results and
answers survive application restarts without coupling the audio path to SQLite.
"""

from __future__ import annotations

import json
import sqlite3
import threading
import time
from contextlib import contextmanager
from typing import Any, Iterator, Optional

from services.storage.paths import sqlite_path

DB_PATH = sqlite_path("workspace_history.db")
MAX_SNAPSHOT_JSON_CHARS = 8_000_000
MAX_LIST_LIMIT = 100
_db_lock = threading.Lock()


def _conn() -> sqlite3.Connection:
    conn = sqlite3.connect(DB_PATH, check_same_thread=False)
    conn.row_factory = sqlite3.Row
    conn.execute("PRAGMA journal_mode=WAL")
    conn.execute("PRAGMA synchronous=NORMAL")
    return conn


@contextmanager
def _db_conn() -> Iterator[sqlite3.Connection]:
    conn = _conn()
    try:
        yield conn
    finally:
        conn.close()


def init_db() -> None:
    with _db_lock, _db_conn() as conn:
        conn.execute(
            """
            CREATE TABLE IF NOT EXISTS workspace_sessions (
                id TEXT PRIMARY KEY,
                title TEXT NOT NULL,
                answer_profile TEXT NOT NULL DEFAULT '',
                started_at REAL NOT NULL,
                ended_at REAL,
                transcript_count INTEGER NOT NULL DEFAULT 0,
                candidate_count INTEGER NOT NULL DEFAULT 0,
                qa_count INTEGER NOT NULL DEFAULT 0,
                task_count INTEGER NOT NULL DEFAULT 0,
                preview TEXT NOT NULL DEFAULT '',
                snapshot_json TEXT NOT NULL,
                created_at REAL NOT NULL,
                updated_at REAL NOT NULL
            )
            """
        )
        conn.execute(
            "CREATE INDEX IF NOT EXISTS idx_workspace_sessions_updated "
            "ON workspace_sessions(updated_at DESC)"
        )
        conn.commit()


init_db()


def _list(value: Any) -> list[Any]:
    return value if isinstance(value, list) else []


def _clean_text(value: Any) -> str:
    return str(value or "").strip()


def _snapshot_metrics(snapshot: dict[str, Any]) -> tuple[int, int, int, int, str]:
    transcriptions = _list(snapshot.get("transcriptions"))
    candidates = _list(snapshot.get("candidateTranscriptions"))
    qa_pairs = _list(snapshot.get("qaPairs"))
    tasks = _list(snapshot.get("tasks"))
    preview_parts: list[str] = []
    for item in transcriptions:
        text = _clean_text(item)
        if text:
            preview_parts.append(text)
            break
    if not preview_parts:
        for qa in qa_pairs:
            if isinstance(qa, dict):
                text = _clean_text(qa.get("question"))
                if text:
                    preview_parts.append(text)
                    break
    if not preview_parts:
        for task in tasks:
            if isinstance(task, dict):
                text = _clean_text(task.get("instruction") or task.get("sourceText"))
                if text:
                    preview_parts.append(text)
                    break
    preview = " ".join(preview_parts).replace("\n", " ").strip()[:180]
    return len(transcriptions), len(candidates), len(qa_pairs), len(tasks), preview


def _default_title(snapshot: dict[str, Any], started_at: float) -> str:
    _, _, _, _, preview = _snapshot_metrics(snapshot)
    if preview:
        return preview[:42]
    try:
        stamp = time.strftime("%Y-%m-%d %H:%M", time.localtime(started_at))
    except (OverflowError, OSError, ValueError):
        stamp = time.strftime("%Y-%m-%d %H:%M")
    return f"实时会话 {stamp}"


def save_snapshot(
    session_id: str,
    snapshot: dict[str, Any],
    *,
    title: str = "",
    answer_profile: str = "",
    started_at: Optional[float] = None,
    ended_at: Optional[float] = None,
) -> dict[str, Any]:
    """Insert or update one debounced conversation snapshot."""
    clean_id = _clean_text(session_id)[:128]
    if not clean_id:
        raise ValueError("session_id 不能为空")
    if not isinstance(snapshot, dict):
        raise ValueError("snapshot 必须是对象")
    snapshot_json = json.dumps(snapshot, ensure_ascii=False, separators=(",", ":"))
    if len(snapshot_json) > MAX_SNAPSHOT_JSON_CHARS:
        raise ValueError("对话记录过大，无法保存")

    now = time.time()
    started = float(started_at) if started_at is not None else now
    transcript_count, candidate_count, qa_count, task_count, preview = _snapshot_metrics(snapshot)
    clean_title = _clean_text(title)[:200] or _default_title(snapshot, started)
    clean_profile = _clean_text(answer_profile)[:32]

    with _db_lock, _db_conn() as conn:
        existing = conn.execute(
            "SELECT created_at FROM workspace_sessions WHERE id = ?",
            (clean_id,),
        ).fetchone()
        created_at = float(existing["created_at"]) if existing else now
        conn.execute(
            """
            INSERT INTO workspace_sessions (
                id, title, answer_profile, started_at, ended_at,
                transcript_count, candidate_count, qa_count, task_count,
                preview, snapshot_json, created_at, updated_at
            ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
            ON CONFLICT(id) DO UPDATE SET
                title = excluded.title,
                answer_profile = excluded.answer_profile,
                started_at = excluded.started_at,
                ended_at = excluded.ended_at,
                transcript_count = excluded.transcript_count,
                candidate_count = excluded.candidate_count,
                qa_count = excluded.qa_count,
                task_count = excluded.task_count,
                preview = excluded.preview,
                snapshot_json = excluded.snapshot_json,
                updated_at = excluded.updated_at
            """,
            (
                clean_id,
                clean_title,
                clean_profile,
                started,
                float(ended_at) if ended_at is not None else None,
                transcript_count,
                candidate_count,
                qa_count,
                task_count,
                preview,
                snapshot_json,
                created_at,
                now,
            ),
        )
        conn.commit()

    return {
        "id": clean_id,
        "title": clean_title,
        "answer_profile": clean_profile,
        "started_at": started,
        "ended_at": ended_at,
        "transcript_count": transcript_count,
        "candidate_count": candidate_count,
        "qa_count": qa_count,
        "task_count": task_count,
        "preview": preview,
        "updated_at": now,
    }


def list_sessions(limit: int = 50) -> list[dict[str, Any]]:
    bounded = max(1, min(MAX_LIST_LIMIT, int(limit)))
    with _db_lock, _db_conn() as conn:
        rows = conn.execute(
            """
            SELECT id, title, answer_profile, started_at, ended_at,
                   transcript_count, candidate_count, qa_count, task_count,
                   preview, updated_at
            FROM workspace_sessions
            ORDER BY updated_at DESC
            LIMIT ?
            """,
            (bounded,),
        ).fetchall()
    return [dict(row) for row in rows]


def get_session(session_id: str) -> Optional[dict[str, Any]]:
    clean_id = _clean_text(session_id)[:128]
    if not clean_id:
        return None
    with _db_lock, _db_conn() as conn:
        row = conn.execute(
            "SELECT * FROM workspace_sessions WHERE id = ?",
            (clean_id,),
        ).fetchone()
    if row is None:
        return None
    result = dict(row)
    raw_snapshot = result.pop("snapshot_json", "{}")
    try:
        result["snapshot"] = json.loads(raw_snapshot)
    except (TypeError, ValueError):
        result["snapshot"] = {}
    return result


def delete_session(session_id: str) -> bool:
    clean_id = _clean_text(session_id)[:128]
    if not clean_id:
        return False
    with _db_lock, _db_conn() as conn:
        cursor = conn.execute(
            "DELETE FROM workspace_sessions WHERE id = ?",
            (clean_id,),
        )
        conn.commit()
    return cursor.rowcount > 0


def clear_transcriptions(session_id: str) -> Optional[dict[str, Any]]:
    """Clear speech only, keeping QA pairs, answers and custom-task results."""
    detail = get_session(session_id)
    if detail is None:
        return None
    snapshot = detail.get("snapshot")
    if not isinstance(snapshot, dict):
        snapshot = {}
    snapshot["transcriptions"] = []
    snapshot["candidateTranscriptions"] = []
    snapshot["interviewerPartial"] = ""
    tasks = snapshot.get("tasks")
    if isinstance(tasks, list):
        snapshot["tasks"] = [
            (
                {**task, "anchorIndex": None}
                if isinstance(task, dict) and task.get("lane") == "base"
                else task
            )
            for task in tasks
        ]
    return save_snapshot(
        session_id,
        snapshot,
        title=str(detail.get("title") or ""),
        answer_profile=str(detail.get("answer_profile") or ""),
        started_at=detail.get("started_at"),
        ended_at=detail.get("ended_at"),
    )
