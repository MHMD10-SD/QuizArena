"""Code inside questions and answers: cleaning, duplicates, imports."""

import json

from app.domain.import_parser import dedupe_key, parse_csv, parse_json
from app.domain.rich_text import clean_rich_text, comparison_key

CODE = "Qu'affiche ce code ?\n```python\ndef f(n):\n    if n > 0:\n        return n\n```"


def test_code_blocks_keep_their_layout_and_prose_is_still_cleaned():
    dirty = "  Qu'affiche   ce code ? \r\n```python\r\ndef f(n):\r\n    if n > 0:\r\n\treturn n  \r\n```  "
    assert clean_rich_text(dirty) == (
        "Qu'affiche ce code ?\n```python\ndef f(n):\n    if n > 0:\n    return n\n```"
    )
    assert clean_rich_text("  a \n b\x00 `x  =  1` ") == "a b `x = 1`"
    assert clean_rich_text(None) == ""


def test_one_line_and_empty_blocks():
    assert clean_rich_text("Que vaut ```len('ab')``` ?") == "Que vaut\n```\nlen('ab')\n```\n?"
    assert clean_rich_text("Rien : ``` ```") == "Rien :"
    assert clean_rich_text("Non fermé ```a  b") == "Non fermé ```a b"


def test_answers_with_code_are_compared_exactly():
    assert comparison_key(" Paris ") == comparison_key("paris")
    assert comparison_key("`True`") != comparison_key("`true`")
    assert comparison_key("```\nx\n  y\n```") != comparison_key("```\nx\ny\n```")


def test_questions_differing_only_by_indentation_are_not_duplicates():
    other = CODE.replace("        return", "    return")
    assert dedupe_key(CODE) != dedupe_key(other)
    assert dedupe_key("Été ?") == dedupe_key("  ete ? ")


def test_csv_and_json_imports_keep_code():
    csv_file = ("question;choice_a;choice_b;correct\n" f'"{CODE}";`True`;`true`;`true`\n').encode()
    parsed = parse_csv(csv_file)
    assert parsed.rejected == []
    question = parsed.accepted[0][1]
    assert question.text == CODE
    assert question.choices == ("`True`", "`true`") and question.correct_index == 1

    rows = [{"question": CODE, "choices": ["`1`", "`2`"], "answer": "A", "explanation": CODE}]
    from_json = parse_json(json.dumps(rows).encode()).accepted[0][1]
    assert from_json.text == from_json.explanation == CODE
