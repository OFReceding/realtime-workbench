from pathlib import Path
import sys
from types import SimpleNamespace

BACKEND_DIR = Path(__file__).resolve().parents[1]
if str(BACKEND_DIR) not in sys.path:
    sys.path.insert(0, str(BACKEND_DIR))

from api.assist import custom_assistant  # noqa: E402


def test_custom_task_uses_user_instruction_and_transcript_as_context(monkeypatch):
    events = []
    captured = {}

    def fake_chat_stream(messages, system_prompt=None, abort_check=None):
        captured["messages"] = messages
        captured["system_prompt"] = system_prompt
        yield ("text", "你好")

    monkeypatch.setattr(custom_assistant, "broadcast", events.append)
    monkeypatch.setattr(custom_assistant, "chat_stream", fake_chat_stream)
    custom_assistant._generation_by_lane["base"] = 7
    custom_assistant._active_by_lane["base"] = "job-1"

    custom_assistant._run_custom_task(
        "base",
        "job-1",
        7,
        "把这段翻译成中文",
        "hello",
    )

    assert "把这段翻译成中文" in captured["messages"][0]["content"]
    assert "hello" in captured["messages"][0]["content"]
    assert "实时语音工作流助手" in captured["system_prompt"]
    assert [event["type"] for event in events] == [
        "custom_task_start",
        "custom_task_chunk",
        "custom_task_done",
    ]
    assert events[-1]["text"] == "你好"


def test_custom_task_can_use_a_dedicated_translation_model(monkeypatch):
    selected = SimpleNamespace(name="Local Translator", enabled=True)
    captured = {}

    def fake_single_model(model_cfg, messages, system_prompt=None, abort_check=None):
        captured["model"] = model_cfg
        yield ("text", "译文")

    monkeypatch.setattr(
        custom_assistant,
        "get_config",
        lambda: SimpleNamespace(models=[selected]),
    )
    monkeypatch.setattr(custom_assistant, "chat_stream_single_model", fake_single_model)
    monkeypatch.setattr(custom_assistant, "broadcast", lambda _event: None)
    custom_assistant._generation_by_lane["base"] = 8
    custom_assistant._active_by_lane["base"] = "job-model"

    custom_assistant._run_custom_task(
        "base",
        "job-model",
        8,
        "翻译",
        "hello",
        0,
    )

    assert captured["model"] is selected


def test_custom_task_injects_enabled_knowledge_base(monkeypatch):
    captured = {}
    hit = SimpleNamespace(
        path="meeting-notes.md",
        section_path="交付计划",
        text="第一阶段在周五交付核心链路。",
    )

    def fake_chat_stream(messages, system_prompt=None, abort_check=None):
        captured["system_prompt"] = system_prompt
        yield ("text", "周五交付核心链路")

    monkeypatch.setattr(
        custom_assistant,
        "get_config",
        lambda: SimpleNamespace(
            models=[],
            kb_enabled=True,
            kb_top_k=3,
            kb_deadline_ms=120,
        ),
    )
    monkeypatch.setattr(custom_assistant, "retrieve", lambda *args, **kwargs: [hit])
    monkeypatch.setattr(custom_assistant, "chat_stream", fake_chat_stream)
    monkeypatch.setattr(custom_assistant, "broadcast", lambda _event: None)
    custom_assistant._generation_by_lane["manual"] = 9
    custom_assistant._active_by_lane["manual"] = "job-kb"

    custom_assistant._run_custom_task(
        "manual",
        "job-kb",
        9,
        "总结交付计划",
        "我们准备什么时候交付？",
    )

    assert "[本地知识库参考]" in captured["system_prompt"]
    assert "第一阶段在周五交付核心链路。" in captured["system_prompt"]


def test_interview_profile_uses_original_interview_prompt_builder(monkeypatch):
    captured = {}

    def fake_chat_stream(messages, system_prompt=None, abort_check=None):
        captured["messages"] = messages
        captured["system_prompt"] = system_prompt
        yield ("text", "面试回答")

    monkeypatch.setattr(
        custom_assistant,
        "get_config",
        lambda: SimpleNamespace(
            models=[],
            kb_enabled=False,
            screen_capture_region="left_half",
        ),
    )
    monkeypatch.setattr(
        custom_assistant,
        "get_session",
        lambda: SimpleNamespace(
            qa_pairs=[
                SimpleNamespace(question="上一题", answer="上一轮回答"),
            ],
            candidate_transcription_history=["我上一轮实际说出的回答"],
            job_description="岗位 JD 内容",
            add_qa=lambda *args, **kwargs: None,
        ),
    )
    monkeypatch.setattr(custom_assistant, "ensure_active_resume_loaded", lambda: None)
    monkeypatch.setattr(
        custom_assistant,
        "build_system_prompt",
        lambda **kwargs: f"ORIGINAL_INTERVIEW_PROMPT:{kwargs['job_description']}",
    )
    monkeypatch.setattr(custom_assistant, "chat_stream", fake_chat_stream)
    monkeypatch.setattr(custom_assistant, "broadcast", lambda _event: None)
    custom_assistant._generation_by_lane["smart"] = 10
    custom_assistant._active_by_lane["smart"] = "job-interview"

    custom_assistant._run_custom_task(
        "smart",
        "job-interview",
        10,
        "回答当前问题",
        "当前问题上下文",
        answer_profile="interview",
        context_options={
            "resume": True,
            "job_description": True,
            "knowledge_base": True,
            "previous_answers": True,
            "candidate_answers": True,
        },
    )

    assert captured["system_prompt"].startswith("ORIGINAL_INTERVIEW_PROMPT:")
    content = captured["messages"][0]["content"]
    assert "上一题" in content
    assert "我上一轮实际说出的回答" in content


def test_custom_task_accepts_a_screenshot_for_any_answer_profile(monkeypatch):
    captured = {}

    def fake_chat_stream(messages, system_prompt=None, abort_check=None):
        captured["messages"] = messages
        yield ("text", "截图回答")

    monkeypatch.setattr(
        custom_assistant,
        "get_config",
        lambda: SimpleNamespace(models=[], kb_enabled=False),
    )
    monkeypatch.setattr(
        custom_assistant,
        "get_session",
        lambda: SimpleNamespace(
            qa_pairs=[],
            candidate_transcription_history=[],
            job_description="",
        ),
    )
    monkeypatch.setattr(custom_assistant, "chat_stream", fake_chat_stream)
    monkeypatch.setattr(custom_assistant, "broadcast", lambda _event: None)
    custom_assistant._generation_by_lane["manual"] = 11
    custom_assistant._active_by_lane["manual"] = "job-image"

    custom_assistant._run_custom_task(
        "manual",
        "job-image",
        11,
        "解释截图中的问题",
        "当前会议上下文",
        answer_profile="meeting",
        context_options={
            "resume": False,
            "job_description": False,
            "knowledge_base": False,
            "previous_answers": False,
            "candidate_answers": False,
        },
        images=["data:image/png;base64,AAAA"],
    )

    content = captured["messages"][0]["content"]
    assert isinstance(content, list)
    assert content[0]["type"] == "text"
    assert content[1] == {
        "type": "image_url",
        "image_url": {"url": "data:image/png;base64,AAAA"},
    }


def test_exam_profile_accepts_an_editable_system_prompt_override(monkeypatch):
    captured = {}

    def fake_chat_stream(messages, system_prompt=None, abort_check=None):
        captured["system_prompt"] = system_prompt
        yield ("text", "A")

    monkeypatch.setattr(
        custom_assistant,
        "get_config",
        lambda: SimpleNamespace(
            models=[],
            kb_enabled=False,
            screen_capture_region="left_half",
        ),
    )
    monkeypatch.setattr(
        custom_assistant,
        "get_session",
        lambda: SimpleNamespace(
            qa_pairs=[],
            candidate_transcription_history=[],
            job_description="",
        ),
    )
    monkeypatch.setattr(custom_assistant, "chat_stream", fake_chat_stream)
    monkeypatch.setattr(custom_assistant, "broadcast", lambda _event: None)
    custom_assistant._generation_by_lane["manual"] = 12
    custom_assistant._active_by_lane["manual"] = "job-exam-prompt"

    custom_assistant._run_custom_task(
        "manual",
        "job-exam-prompt",
        12,
        "直接给答案",
        "",
        answer_profile="exam",
        context_options={
            "resume": False,
            "job_description": False,
            "knowledge_base": False,
            "previous_answers": False,
            "candidate_answers": False,
        },
        system_prompt_override="自定义笔试题提示词",
    )

    assert captured["system_prompt"] == "自定义笔试题提示词"
