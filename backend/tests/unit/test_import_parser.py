import json

import pytest

from app.domain.import_parser import (
    ImportFormatError,
    clean_text,
    dedupe_key,
    parse_csv,
    parse_json,
)
from app.models.enums import Difficulty


def csv_bytes(*lines: str, encoding: str = "utf-8") -> bytes:
    return "\n".join(lines).encode(encoding)


HEADER = "question;choice_a;choice_b;choice_c;choice_d;correct;difficulty"


def reasons(result) -> dict[int, str]:
    return {row.line: row.reason for row in result.rejected}


class TestCleaning:
    def test_clean_text_trims_and_collapses_spaces(self):
        assert clean_text("  Quel\t est   le port ? \n") == "Quel est le port ?"

    def test_dedupe_key_ignores_case_accents_and_spaces(self):
        assert dedupe_key("  Réseau   LOCAL ") == dedupe_key("reseau local")


class TestCsvImport:
    def test_valid_rows_with_messy_formatting(self):
        result = parse_csv(
            csv_bytes(
                " Question ; Choix A ;CHOICE_B; choix_c ;choice_d; Bonne Réponse ;Difficulté",
                "  Port HTTPS ?  ; 80 ; 443 ;22;21; b ;MOYEN",
                "Port SSH ?;80;443;22;21;22;difficile",
                "Port FTP ?;80;443;22;21;4;",
            )
        )
        assert result.total_rows == 3 and not result.rejected
        first, second, third = (q for _line, q in result.accepted)
        assert first.text == "Port HTTPS ?"
        assert first.choices[first.correct_index] == "443"
        assert first.difficulty is Difficulty.MEDIUM
        assert second.choices[second.correct_index] == "22"  # answer given as text
        assert third.choices[third.correct_index] == "21"  # answer given as 1-based number
        assert third.difficulty is Difficulty.MEDIUM  # empty difficulty -> default

    def test_each_bad_line_is_rejected_with_its_reason(self):
        result = parse_csv(
            csv_bytes(
                HEADER,
                "Q1 valide ?;a;b;c;d;A;easy",  # line 2 ok
                ";a;b;c;d;A;easy",  # 3 no question
                "Q3 ?;a;;;;A;easy",  # 4 one choice
                "Q4 ?;a;b;c;d;F;easy",  # 5 letter out of range
                "Q5 ?;a;b;c;d;A;extreme",  # 6 unknown difficulty
                "q1   VALIDE ?;x;y;z;w;A;easy",  # 7 duplicate of line 2
                "Q7 ?;a;b;A;d;A;easy",  # 8 duplicate choices
                "Q8 ?;a;b;;d;C;easy",  # 9 answer on empty choice
                "Q9 ?;a;b;c;d;A;easy;extra",  # 10 too many columns
                "",  # blank line: ignored
                "Q10 ?;1;2;3;4;2;easy",  # 12 ok ("2" is both index 2 and text "2": same choice)
                "Q11 ?;2;1;3;4;2;easy",  # 13 ambiguous: choice n°2 is "1" but text "2" is n°1
            )
        )
        assert result.total_rows == 11  # the blank line is not counted
        assert [line for line, _q in result.accepted] == [2, 12]
        got = reasons(result)
        assert set(got) == {3, 4, 5, 6, 7, 8, 9, 10, 13}
        assert "manquant" in got[3]
        assert "2 choix" in got[4]
        assert "colonne" in got[5]
        assert "Difficulté inconnue" in got[6]
        assert got[7] == "Doublon de la ligne 2"
        assert "double" in got[8]
        assert "vide" in got[9]
        assert "colonnes" in got[10]
        assert "ambiguë" in got[13]

    def test_existing_questions_are_rejected(self):
        result = parse_csv(
            csv_bytes(HEADER, "Déjà là ?;a;b;c;d;A;easy"), existing_keys={dedupe_key("deja la ?")}
        )
        assert reasons(result) == {2: "Question déjà présente dans le quiz"}

    def test_comma_delimiter_quotes_and_windows_encoding(self):
        data = csv_bytes(
            "question,choice_a,choice_b,correct",
            '"Quelle commande, sous Linux, liste les fichiers ?",ls,cd,A',
            "Réseau étendu ?,WAN,LAN,A",
            encoding="cp1252",
        )
        result = parse_csv(data)
        texts = [q.text for _l, q in result.accepted]
        assert texts == ["Quelle commande, sous Linux, liste les fichiers ?", "Réseau étendu ?"]

    @pytest.mark.parametrize(
        ("data", "message"),
        [
            (b"", "vide"),
            (b"   \n  ", "vide"),
            (b"foo;bar\nx;y", "Colonnes obligatoires manquantes"),
            (HEADER.encode(), "aucune question"),
        ],
    )
    def test_unusable_files_raise_format_error(self, data, message):
        with pytest.raises(ImportFormatError, match=message):
            parse_csv(data)

    def test_row_limit(self):
        lines = [HEADER] + [f"Q{i} ?;a;b;c;d;A;easy" for i in range(5)]
        with pytest.raises(ImportFormatError, match="Trop de lignes"):
            parse_csv(csv_bytes(*lines), max_rows=3)


class TestJsonImport:
    def test_mixed_valid_and_invalid_items(self):
        payload = [
            {"question": "Q1 ?", "choices": ["a", "b", "c"], "answer": "B", "difficulty": "hard"},
            {"text": " Q2 ? ", "options": ["x", "y"], "answer_index": 0},
            {"question": "Q3 ?", "choices": "pas une liste", "answer": "A"},
            "texte libre",
            {"question": "Q5 ?", "choices": ["a", "b"], "answer_index": "1"},
            {"question": "Q6 ?", "choices": ["a", {"x": 1}], "answer": "A"},
            {"question": "Q7 ?", "choices": ["Paris", "Alger"], "answer": "alger"},
        ]
        result = parse_json(json.dumps(payload).encode())
        accepted = {line: q for line, q in result.accepted}
        assert set(accepted) == {1, 2, 7}
        assert accepted[1].choices[accepted[1].correct_index] == "b"
        assert accepted[1].difficulty is Difficulty.HARD
        assert accepted[2].text == "Q2 ?" and accepted[2].correct_index == 0
        assert accepted[7].choices[accepted[7].correct_index] == "Alger"
        assert set(reasons(result)) == {3, 4, 5, 6}

    def test_wrapped_object_is_accepted(self):
        data = json.dumps({"questions": [{"question": "Q ?", "choices": ["a", "b"], "answer": 1}]})
        result = parse_json(data.encode())
        assert len(result.accepted) == 1 and result.accepted[0][1].correct_index == 0

    @pytest.mark.parametrize(
        ("data", "message"),
        [(b"{not json", "JSON invalide"), (b'{"foo": 1}', "liste"), (b"[]", "aucune question")],
    )
    def test_invalid_json_files(self, data, message):
        with pytest.raises(ImportFormatError, match=message):
            parse_json(data)
