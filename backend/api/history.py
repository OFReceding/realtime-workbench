"""HTTP API for persistent realtime-workbench conversation history."""

from typing import Any, Optional

from fastapi import APIRouter, HTTPException
from fastapi.concurrency import run_in_threadpool
from pydantic import BaseModel, Field

from services.storage import workspace_history

router = APIRouter()


class WorkspaceSnapshotBody(BaseModel):
    snapshot: dict[str, Any]
    title: str = Field(default="", max_length=200)
    answer_profile: str = Field(default="", max_length=32)
    started_at: Optional[float] = None
    ended_at: Optional[float] = None


@router.get("/workspace-history")
async def api_workspace_history(limit: int = 50):
    items = await run_in_threadpool(workspace_history.list_sessions, limit)
    return {"items": items}


@router.get("/workspace-history/{session_id}")
async def api_workspace_history_detail(session_id: str):
    item = await run_in_threadpool(workspace_history.get_session, session_id)
    if item is None:
        raise HTTPException(404, "对话记录不存在")
    return item


@router.put("/workspace-history/{session_id}")
async def api_workspace_history_save(session_id: str, body: WorkspaceSnapshotBody):
    try:
        return await run_in_threadpool(
            workspace_history.save_snapshot,
            session_id,
            body.snapshot,
            title=body.title,
            answer_profile=body.answer_profile,
            started_at=body.started_at,
            ended_at=body.ended_at,
        )
    except ValueError as exc:
        raise HTTPException(400, str(exc))


@router.delete("/workspace-history/{session_id}")
async def api_workspace_history_delete(session_id: str):
    ok = await run_in_threadpool(workspace_history.delete_session, session_id)
    if not ok:
        raise HTTPException(404, "对话记录不存在")
    return {"ok": True}


@router.post("/workspace-history/{session_id}/clear-transcriptions")
async def api_workspace_history_clear_transcriptions(session_id: str):
    item = await run_in_threadpool(workspace_history.clear_transcriptions, session_id)
    if item is None:
        raise HTTPException(404, "对话记录不存在")
    return {"ok": True, **item}
