"""Rejection codes are a contract with the frontend, which translates them (FR / EN)."""

import json

import pytest

from app.domain.import_parser import ImportFormatError, parse_csv, parse_json

HEADER = "question;choice_a;choice_b;choice_c;choice_d;correct;difficulty"


def test_csv_rejections_carry_codes_and_params():
    data = "\n".join(
        [
            HEADER,
            "Valide ?;a;b;c;d;A;easy",
            ";a;b;c;d;A;easy",
            "Q ?;a;;;;A;easy",
            "Q2 ?;a;b;c;d;F;easy",
            "Q3 ?;a;b;c;d;A;extreme",
            "valide ?;x;y;z;w;A;easy",
            "Q4 ?;a;b;A;d;A;easy",
            "Q5 ?;a;b;;d;C;easy",
            "Q6 ?;a;b;c;d;A;easy;extra",
            "Q7 ?;2;1;3;4;2;easy",
            "Q8 ?;a;b;c;d;zzz;easy",
            "Q9 ?;a;b;c;d;9;easy",
        ]
    ).encode()
    rows = {row.line: (row.code, row.params) for row in parse_csv(data).rejected}
    assert rows == {
        3: ("missing_question", {}),
        4: ("too_few_choices", {"min": 2}),
        5: ("answer_no_column", {"value": "F"}),
        6: ("unknown_difficulty", {"value": "extreme"}),
        7: ("duplicate_in_file", {"line": 2}),
        8: ("duplicate_choice", {"choice": "A"}),
        9: ("answer_empty_choice", {"value": "C"}),
        10: ("wrong_column_count", {"found": 8, "expected": 7}),
        11: ("answer_ambiguous", {"value": "2"}),
        12: ("answer_no_match", {"value": "zzz"}),
        13: ("answer_out_of_range", {"value": "9", "max": 4}),
    }


def test_json_rejections_carry_codes():
    payload = [
        "texte",
        {"question": "Q ?", "choices": "x", "answer": "A"},
        {"question": "Q2 ?", "choices": ["a", {"b": 1}], "answer": "A"},
        {"question": "Q3 ?", "choices": ["a", "b"], "answer_index": -1},
    ]
    codes = [row.code for row in parse_json(json.dumps(payload).encode()).rejected]
    assert codes == ["not_an_object", "choices_not_list", "choice_not_text", "invalid_answer_index"]


@pytest.mark.parametrize(
    ("data", "parser", "code", "params"),
    [
        (b"", parse_csv, "empty_file", {}),
        (
            b"foo;bar\nx;y",
            parse_csv,
            "missing_columns",
            {"columns": "question, choice_a, choice_b, correct"},
        ),
        (HEADER.encode(), parse_csv, "no_questions", {}),
        (b"{oops", parse_json, "invalid_json", {"line": 1}),
        (b'{"a": 1}', parse_json, "json_not_list", {}),
    ],
)
def test_format_errors_carry_codes(data, parser, code, params):
    with pytest.raises(ImportFormatError) as error:
        parser(data)
    assert (error.value.code, error.value.params) == (code, params)
