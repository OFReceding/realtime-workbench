"""Optional fully local Chinese/English translation models."""

from __future__ import annotations

import re
import threading
from typing import Callable, Optional

from core.logger import get_logger

_log = get_logger("local_translation")

MODEL_IDS = {
    "en-zh": "Helsinki-NLP/opus-mt-en-zh",
    "zh-en": "Helsinki-NLP/opus-mt-zh-en",
}

_lock = threading.Lock()
_download_lock = threading.Lock()
_models: dict[str, tuple[object, object]] = {}
_downloading = False
_loading = False
_last_error = ""
_last_download_paths: dict[str, str] = {}


def _cached_model_path(direction: str) -> str:
    from huggingface_hub import snapshot_download

    return snapshot_download(
        repo_id=MODEL_IDS[direction],
        local_files_only=True,
    )


def _installed_directions() -> list[str]:
    installed = []
    for direction in MODEL_IDS:
        try:
            path = _cached_model_path(direction)
            _last_download_paths[direction] = path
            installed.append(direction)
        except Exception:
            pass
    return installed


def get_status() -> dict:
    installed = _installed_directions()
    return {
        "installed": all(direction in installed for direction in MODEL_IDS),
        "installed_directions": installed,
        "models": dict(MODEL_IDS),
        "downloading": _downloading,
        "loading": _loading,
        "loaded_directions": sorted(_models),
        "error": _last_error,
    }


def start_download() -> bool:
    global _downloading, _last_error
    with _download_lock:
        if _downloading:
            return False
        _downloading = True
        _last_error = ""

    def _run() -> None:
        global _downloading, _last_error
        try:
            from huggingface_hub import snapshot_download

            for direction, repo_id in MODEL_IDS.items():
                _last_download_paths[direction] = snapshot_download(repo_id=repo_id)
            _log.info("Local translation models downloaded")
        except Exception as exc:  # noqa: BLE001
            _last_error = str(exc)
            _log.warning("Local translation model download failed: %s", exc, exc_info=True)
        finally:
            _downloading = False

    threading.Thread(
        target=_run,
        daemon=True,
        name="local-translation-download",
    ).start()
    return True


def _load_pair(direction: str):
    global _loading, _last_error
    with _lock:
        cached = _models.get(direction)
        if cached is not None:
            return cached
        _loading = True
        try:
            from transformers import AutoModelForSeq2SeqLM, AutoTokenizer

            repo_id = MODEL_IDS[direction]
            tokenizer = AutoTokenizer.from_pretrained(repo_id)
            model = AutoModelForSeq2SeqLM.from_pretrained(repo_id)
            model.eval()
            pair = (tokenizer, model)
            _models[direction] = pair
            return pair
        except Exception as exc:
            _last_error = str(exc)
            raise
        finally:
            _loading = False


def _contains_cjk(text: str) -> bool:
    return bool(re.search(r"[\u3400-\u9fff]", text or ""))


def _resolve_direction(text: str, target: str) -> str:
    normalized = (target or "auto").strip().lower()
    if normalized in ("zh", "zh-cn", "中文"):
        return "en-zh"
    if normalized in ("en", "en-us", "english", "英文"):
        return "zh-en"
    return "zh-en" if _contains_cjk(text) else "en-zh"


def _split_text(text: str, max_chars: int = 700) -> list[str]:
    clean = (text or "").strip()
    if not clean:
        return []
    parts: list[str] = []
    current = ""
    for sentence in re.split(r"(?<=[。！？!?\.])\s*|\n+", clean):
        sentence = sentence.strip()
        if not sentence:
            continue
        if current and len(current) + len(sentence) + 1 > max_chars:
            parts.append(current)
            current = sentence
        else:
            current = f"{current} {sentence}".strip()
    if current:
        parts.append(current)
    return parts


def translate(
    text: str,
    target: str = "auto",
    abort_check: Optional[Callable[[], bool]] = None,
) -> str:
    clean = (text or "").strip()
    if not clean:
        return ""
    direction = _resolve_direction(clean, target)
    tokenizer, model = _load_pair(direction)
    import torch

    translated: list[str] = []
    for part in _split_text(clean):
        if abort_check and abort_check():
            return "".join(translated)
        inputs = tokenizer(
            part,
            return_tensors="pt",
            truncation=True,
            max_length=512,
        )
        with torch.inference_mode():
            output = model.generate(
                **inputs,
                # Translation segments are normally short. Greedy decoding and a
                # length-aware cap avoid paying the beam-search and 512-token cost
                # on every live caption.
                max_new_tokens=min(256, max(24, len(part) * 2)),
                num_beams=1,
            )
        translated.append(
            tokenizer.batch_decode(output, skip_special_tokens=True)[0].strip()
        )
    return " ".join(piece for piece in translated if piece).strip()
