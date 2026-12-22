"""Question and answer texts may contain code (pure functions).

Two marks, the usual Markdown ones, displayed by the frontend (`utils/richText.js`):
    `inline code`      and      ```python
                                a block that keeps its line breaks and indentation
                                ```
Everything else stays plain text: no HTML, no other Markdown.
"""

import re
import unicodedata
from typing import Any

CODE_BLOCK = re.compile(r"```(?:[ \t]*([\w+#-]*)[ \t]*\n)?(.*?)```", re.DOTALL)


def has_code(text: str) -> bool:
    return "`" in text


def collapse(value: Any) -> str:
    """Trim, normalise unicode, remove control characters and collapse inner whitespace."""
    if value is None:
        return ""
    text = unicodedata.normalize("NFC", str(value))
    text = "".join(" " if unicodedata.category(ch).startswith("C") else ch for ch in text)
    return re.sub(r"\s+", " ", text).strip()


def _clean_code(code: str) -> str:
    code = unicodedata.normalize("NFC", code).expandtabs(4)
    code = "".join(ch for ch in code if ch == "\n" or not unicodedata.category(ch).startswith("C"))
    lines = [line.rstrip() for line in code.split("\n")]
    return "\n".join(lines).strip("\n")


def clean_rich_text(value: Any) -> str:
    """`collapse` for the prose, but code blocks keep their line breaks and indentation."""
    if value is None:
        return ""
    text = str(value).replace("\r\n", "\n").replace("\r", "\n")
    parts: list[str] = []
    position = 0
    for match in CODE_BLOCK.finditer(text):
        parts.append(collapse(text[position : match.start()]))
        code = _clean_code(match.group(2))
        if code.strip():
            parts.append(f"```{match.group(1) or ''}\n{code}\n```")
        position = match.end()
    parts.append(collapse(text[position:]))
    return "\n".join(part for part in parts if part)


def comparison_key(text: str) -> str:
    """Key to spot duplicate answers. Prose ignores case and spacing; code does not, because
    `True` / `true` or two different indentations are different answers."""
    return text.strip() if has_code(text) else collapse(text).casefold()
