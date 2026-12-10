"""User-defined live transcript tasks.

This lane deliberately bypasses interview question classification and the
interview system prompt. The user's instruction is the task definition and the
live transcript is context.
"""

from __future__ import annotations

import threading
import uuid

from api.realtime.ws import broadcast
from core.background import BoundedTaskWorker
from core.config import get_config
from core.logger import get_logger
from core.session import conversation_lock, get_session
from services.kb.retriever import retrieve
from services.llm import (
    PROMPT_MODE_ASR_REALTIME,
    PROMPT_MODE_WRITTEN_EXAM,
    build_system_prompt,
    chat_stream,
    chat_stream_single_model,
)
from services.storage.resume_history import ensure_active_resume_loaded

_log = get_logger("assist.custom_task")
_VALID_LANES = {"base", "smart", "manual"}

_SYSTEM_PROMPT = """你是实时语音工作流助手。用户任务是你唯一需要执行的指令。

上下文来自实时 ASR，可能有断句、同音词和标点错误。请结合上下文自行纠正明显误识别。
用户没有要求时，不要假设这是面试，不要自动生成面试答案，也不要注入岗位、简历或复盘规则。
严格按用户要求的输出语言、格式和粒度执行。翻译任务只输出译文，除非用户还要求解释或建议。
不要复述这段系统说明。"""

_state_lock = threading.Lock()
_generation_by_lane: dict[str, int] = {lane: 0 for lane in _VALID_LANES}
_active_by_lane: dict[str, str] = {lane: "" for lane in _VALID_LANES}


def _knowledge_context(hits: list) -> str:
    if not hits:
        return ""
    lines = [
        "\n\n[本地知识库参考]",
        "以下内容只在与当前任务直接相关时使用。不要虚构未出现的引用。",
    ]
    for index, hit in enumerate(hits, start=1):
        location = str(getattr(hit, "path", "") or "知识库")
        section = str(getattr(hit, "section_path", "") or "").strip()
        text = str(getattr(hit, "text", "") or "").strip()
        if not text:
            continue
        label = f"{location} · {section}" if section else location
        lines.append(f"[{index}] {label}\n{text}")
    return "\n\n".join(lines) if len(lines) > 2 else ""


def _context_enabled(options: dict, key: str, default: bool = False) -> bool:
    value = options.get(key, default)
    return value if isinstance(value, bool) else default


def _structured_context(
    *,
    source_text: str,
    options: dict,
) -> tuple[str, str]:
    with conversation_lock:
        session = get_session()
        previous = list(session.qa_pairs[-4:]) if _context_enabled(options, "previous_answers") else []
        candidate = (
            list(session.candidate_transcription_history[-6:])
            if _context_enabled(options, "candidate_answers", True)
            else []
        )
        job_description = (
            str(getattr(session, "job_description", "") or "")
            if _context_enabled(options, "job_description")
            else ""
        )
    blocks: list[str] = []
    if previous:
        lines = ["[上一轮问答]"]
        for index, qa in enumerate(previous, start=1):
            lines.append(f"{index}. 问题：{qa.question}\n   建议回答：{qa.answer[:1200]}")
        blocks.append("\n".join(lines))
    if candidate:
        blocks.append(
            "[本人/候选人实际发言]\n"
            + "\n".join(f"{index}. {text}" for index, text in enumerate(candidate, start=1))
        )
    return "\n\n".join(blocks), job_description


def _broadcast_event(event_type: str, job_id: str, **extra) -> None:
    broadcast({"type": event_type, "scope": "custom-assistant", "id": job_id, **extra})


def _run_custom_task(
    lane: str,
    job_id: str,
    generation: int,
    instruction: str,
    context: str,
    model_index: int | None = None,
    engine: str = "chat",
    translation_target: str = "auto",
    anchor_index: int | None = None,
    source_text: str = "",
    answer_profile: str = "custom",
    context_options: dict | None = None,
    images: list[str] | None = None,
    system_prompt_override: str = "",
) -> None:
    options = context_options if isinstance(context_options, dict) else {}
    task_images = [image for image in (images or []) if isinstance(image, str) and image]
    with _state_lock:
        if generation != _generation_by_lane.get(lane, 0):
            return

    _broadcast_event(
        "custom_task_start",
        job_id,
        lane=lane,
        instruction=instruction,
        context_preview=context[-500:],
        anchor_index=anchor_index,
        source_text=source_text,
        answer_profile=answer_profile,
    )
    pieces: list[str] = []
    think_pieces: list[str] = []
    message_text = (
        "[用户任务]\n"
        f"{instruction}\n\n"
        "[实时转写上下文]\n"
        f"{context}"
    )
    user_content = (
        [
            {"type": "text", "text": message_text},
            *[
                {"type": "image_url", "image_url": {"url": image}}
                for image in task_images
            ],
        ]
        if task_images
        else message_text
    )
    messages = [{"role": "user", "content": user_content}]
    try:
        abort_check = lambda: generation != _generation_by_lane.get(lane, 0)
        if lane == "base" and engine == "local_translation":
            from services.local_translation import translate

            translated = translate(
                context,
                target=translation_target,
                abort_check=abort_check,
            )
            if generation != _generation_by_lane.get(lane, 0):
                return
            for offset in range(0, len(translated), 80):
                _broadcast_event(
                    "custom_task_chunk",
                    job_id,
                    lane=lane,
                    chunk=translated[offset:offset + 80],
                )
            _broadcast_event("custom_task_done", job_id, lane=lane, text=translated, think="")
            with _state_lock:
                if _active_by_lane.get(lane) == job_id:
                    _active_by_lane[lane] = ""
            return
        cfg = get_config()
        kb_hits: list = []
        if (
            _context_enabled(options, "knowledge_base", True)
            and bool(getattr(cfg, "kb_enabled", False))
        ):
            try:
                kb_hits = retrieve(
                    f"{instruction}\n{context[-6000:]}",
                    k=max(1, int(getattr(cfg, "kb_top_k", 4) or 4)),
                    deadline_ms=max(20, int(getattr(cfg, "kb_deadline_ms", 150) or 150)),
                    mode="manual_text",
                )
            except Exception as exc:  # noqa: BLE001
                _log.warning("custom task KB retrieval failed: %s", exc)
        structured_context, job_description = _structured_context(
            source_text=source_text,
            options=options,
        )
        if answer_profile == "interview" and lane != "base":
            if _context_enabled(options, "resume"):
                try:
                    ensure_active_resume_loaded()
                except Exception as exc:  # noqa: BLE001
                    _log.warning("custom interview resume load failed: %s", exc)
            override_prompt = system_prompt_override.strip()
            effective_system_prompt = (
                f"{override_prompt}{_knowledge_context(kb_hits)}"
                if override_prompt
                else build_system_prompt(
                    manual_input=False,
                    mode=PROMPT_MODE_ASR_REALTIME,
                    screen_region=getattr(cfg, "screen_capture_region", "left_half"),
                    kb_hits=kb_hits or None,
                    include_resume=_context_enabled(options, "resume"),
                    job_description=job_description,
                )
            )
        elif answer_profile == "exam" and lane != "base":
            override_prompt = system_prompt_override.strip()
            effective_system_prompt = (
                f"{override_prompt}{_knowledge_context(kb_hits)}"
                if override_prompt
                else build_system_prompt(
                    manual_input=True,
                    mode=PROMPT_MODE_WRITTEN_EXAM,
                    screen_region=getattr(cfg, "screen_capture_region", "left_half"),
                    kb_hits=kb_hits or None,
                    include_resume=False,
                    job_description="",
                )
            )
        else:
            effective_system_prompt = (
                system_prompt_override.strip() or _SYSTEM_PROMPT
            ) + _knowledge_context(kb_hits)
        if structured_context:
            if isinstance(user_content, list):
                user_content[0]["text"] = (
                    f"{user_content[0]['text']}\n\n[结构化会话上下文]\n{structured_context}"
                )
            else:
                user_content = f"{user_content}\n\n[结构化会话上下文]\n{structured_context}"
                messages[0]["content"] = user_content
        selected_model = (
            cfg.models[model_index]
            if model_index is not None
            and 0 <= model_index < len(cfg.models)
            and getattr(cfg.models[model_index], "enabled", True)
            and (not task_images or getattr(cfg.models[model_index], "supports_vision", False))
            else None
        )
        stream = (
            chat_stream_single_model(
                selected_model,
                messages,
                system_prompt=effective_system_prompt,
                abort_check=abort_check,
            )
            if selected_model is not None
            else chat_stream(
                messages,
                system_prompt=effective_system_prompt,
                abort_check=abort_check,
            )
        )
        for chunk_type, text in stream:
            if generation != _generation_by_lane.get(lane, 0):
                return
            if chunk_type == "think":
                think_pieces.append(text)
                _broadcast_event("custom_task_think", job_id, lane=lane, chunk=text)
            elif chunk_type == "text":
                pieces.append(text)
                _broadcast_event("custom_task_chunk", job_id, lane=lane, chunk=text)
    except Exception as exc:  # noqa: BLE001
        _log.warning("custom task failed id=%s: %s", job_id, exc, exc_info=True)
        _broadcast_event("custom_task_error", job_id, lane=lane, message=str(exc))
        with _state_lock:
            if _active_by_lane.get(lane) == job_id:
                _active_by_lane[lane] = ""
        return

    final_text = "".join(pieces)
    if answer_profile == "interview" and lane != "base" and final_text.strip():
        try:
            with conversation_lock:
                get_session().add_qa(
                    source_text or instruction,
                    final_text,
                    qa_id=job_id,
                    source=f"unified_{lane}",
                    model_name=getattr(selected_model, "name", "") if selected_model else "",
                )
        except Exception as exc:  # noqa: BLE001
            _log.warning("custom interview answer persistence failed: %s", exc)

    _broadcast_event(
        "custom_task_done",
        job_id,
        lane=lane,
        text=final_text,
        think="".join(think_pieces),
    )
    with _state_lock:
        if _active_by_lane.get(lane) == job_id:
            _active_by_lane[lane] = ""


_workers = {
    lane: BoundedTaskWorker(
        f"assist-custom-{lane}",
        _run_custom_task,
        maxsize=8,
    )
    for lane in _VALID_LANES
}


def submit_custom_task(
    instruction: str,
    context: str,
    lane: str = "manual",
    model_index: int | None = None,
    engine: str = "chat",
    translation_target: str = "auto",
    anchor_index: int | None = None,
    source_text: str = "",
    answer_profile: str = "custom",
    context_options: dict | None = None,
    images: list[str] | None = None,
    system_prompt_override: str = "",
) -> tuple[str, bool]:
    """Queue a task in an independent base/smart/manual lane."""
    lane = lane if lane in _VALID_LANES else "manual"
    job_id = uuid.uuid4().hex
    with _state_lock:
        _generation_by_lane[lane] += 1
        generation = _generation_by_lane[lane]
        previous = _active_by_lane[lane]
        _active_by_lane[lane] = job_id
    accepted = _workers[lane].submit(
        lane,
        job_id,
        generation,
        instruction,
        context,
        model_index,
        engine,
        translation_target,
        anchor_index,
        source_text,
        answer_profile,
        context_options,
        images,
        system_prompt_override,
    )
    if not accepted:
        with _state_lock:
            if _active_by_lane.get(lane) == job_id:
                _active_by_lane[lane] = ""
        return job_id, False
    if previous:
        _broadcast_event("custom_task_cancelled", previous, lane=lane)
    return job_id, True
