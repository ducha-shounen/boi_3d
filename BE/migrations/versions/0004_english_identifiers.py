"""Đổi khoá JSONB và slug enum sang tiếng Anh

Refactor đặt tên: identifier tiếng Anh, nội dung tiếng Việt. Câu hỏi người dùng,
bài luận giải, tên lá — không đụng tới. Chỉ đổi những chuỗi mà code coi là KHOÁ
hoặc ENUM.

Cột `readings.entropy` chỉ đổi khoá phụ `source`. Bảy khoá còn lại là đầu vào
băm của seed (xem `app/tarot/entropy.py`); sửa chúng là mọi lượt cũ mất khả năng
kiểm chứng qua /verify.

Revision ID: 0004_english_ids
Revises: 0003_han_muc
"""

import json
from collections.abc import Sequence
from typing import Any

import sqlalchemy as sa
from alembic import op

revision: str = "0004_english_ids"
down_revision: str | Sequence[str] | None = "0003_han_muc"
branch_labels: str | Sequence[str] | None = None
depends_on: str | Sequence[str] | None = None


SHUFFLE_LOG_KEYS = {
    "so_nhip_riffle": "riffle_count",
    "so_lan_lat_nua_bo": "half_flip_count",
    "diem_cat": "cut_points",
    "diem_cat_cuoi": "final_cut_point",
    "tong_so_la": "total_cards",
}

SNAPSHOT_KEYS = {
    "ho_so": "profile_lines",
    "xung_ho": "pronoun_form",
    "tom_tat": "summary",
    "chu_de_lap": "recurring_theme_label",
    "la_hay_ra": "frequent_cards_label",
    "chuyen_dang_do": "open_threads",
    "tranh_chu_de": "avoid_topics_label",
}
PRONOUN_KEYS = {"nguoi_hoi": "asker", "nguoi_doc": "reader"}

SENSITIVE_LABELS = {
    "tu_hai": "self_harm",
    "suc_khoe": "health",
    "thai_san": "pregnancy",
    "tai_chinh": "finance",
    "phap_ly": "legal",
    "nguoi_khac": "third_party",
}
POST_CHECK_LABELS = {
    "khang_dinh_tuyet_doi": "absolute_claim",
    "doan_thoi_diem": "time_prediction",
    "chan_doan": "diagnosis_claim",
}

INTENTS = {
    "suc-khoe": "health",
    "tinh-cam": "relationship",
    "tai-chinh": "finance",
    "su-nghiep": "career",
    "gia-dinh": "family",
    "quyet-dinh": "decision",
    "nguoi-khac": "third-party",
    "ban-than": "self",
    "mo-ho": "unclear",
}

FOCUS_AREAS = {
    "tinh-cam": "relationship",
    "su-nghiep": "career",
    "tai-chinh": "finance",
    "suc-khoe": "health",
    "gia-dinh": "family",
    "hoc-hanh": "study",
    "ban-than": "self",
}

ENTROPY_SOURCES = {"cu-chi": "gesture", "he-thong": "system"}
PHASES = {"khai_mo": "opening", "luan_giai": "interpretation"}
ACTIONS = {
    "tao_user": "create_user",
    "sua_user": "update_user",
    "reset_mat_khau": "reset_password",
    "xem_bai_doc": "view_reading",
}
TONES = {"am-ap": "warm", "thang-than": "direct", "huyen-bi": "mystical"}
DEPTHS = {"ngan": "short", "vua": "medium", "sau": "deep"}
BELIEFS = {"tham-khao": "reflective", "tin": "believer", "hoai-nghi": "skeptic"}


def _rename_keys(value: Any, mapping: dict[str, str]) -> Any:
    if not isinstance(value, dict):
        return value
    return {mapping.get(k, k): v for k, v in value.items()}


def _map_list(value: Any, mapping: dict[str, str]) -> Any:
    if not isinstance(value, list):
        return value
    return [mapping.get(x, x) if isinstance(x, str) else x for x in value]


def _migrate_jsonb(conn, table: str, pk: str, column: str, transform) -> None:
    """Đọc → biến đổi trong Python → ghi lại. An toàn hơn nhào lộn jsonb bằng SQL."""
    rows = conn.execute(
        sa.text(f"SELECT {pk} AS pk, {column} AS val FROM {table} WHERE {column} IS NOT NULL")
    ).mappings().all()
    for row in rows:
        new = transform(row["val"])
        if new != row["val"]:
            conn.execute(
                sa.text(f"UPDATE {table} SET {column} = CAST(:v AS jsonb) WHERE {pk} = :pk"),
                {"v": json.dumps(new, ensure_ascii=False), "pk": row["pk"]},
            )


def _map_scalar(conn, table: str, column: str, mapping: dict[str, str]) -> None:
    for old, new in mapping.items():
        conn.execute(
            sa.text(f"UPDATE {table} SET {column} = :new WHERE {column} = :old"),
            {"new": new, "old": old},
        )


def _snapshot(mapping_keys: dict[str, str], pronoun: dict[str, str]):
    """Đổi khoá cấp 1, rồi đổi tiếp khoá lồng bên trong cặp xưng hô."""

    def fn(value: Any) -> Any:
        if not isinstance(value, dict):
            return value
        out = _rename_keys(value, mapping_keys)
        for key in ("pronoun_form", "xung_ho"):
            if isinstance(out.get(key), dict):
                out[key] = _rename_keys(out[key], pronoun)
        return out

    return fn


def _flags(sensitive: dict[str, str], post_check: dict[str, str]):
    def fn(value: Any) -> Any:
        if not isinstance(value, dict):
            return value
        out = dict(value)
        if "sensitive" in out:
            out["sensitive"] = _map_list(out["sensitive"], sensitive)
        if "post_check" in out:
            out["post_check"] = _map_list(out["post_check"], post_check)
        return out

    return fn


def _card_stats(old_key: str, new_key: str):
    def fn(value: Any) -> Any:
        if not isinstance(value, dict):
            return value
        return {
            cid: ({new_key: v[old_key], **{k: x for k, x in v.items() if k != old_key}}
                  if isinstance(v, dict) and old_key in v else v)
            for cid, v in value.items()
        }

    return fn


def _entropy_source(mapping: dict[str, str]):
    def fn(value: Any) -> Any:
        if not isinstance(value, dict) or "source" not in value:
            return value
        out = dict(value)
        out["source"] = mapping.get(out["source"], out["source"])
        return out

    return fn


def _apply(conn, invert: bool) -> None:
    def m(d: dict[str, str]) -> dict[str, str]:
        return {v: k for k, v in d.items()} if invert else d

    _migrate_jsonb(conn, "readings", "id", "shuffle_log",
                   lambda v: _rename_keys(v, m(SHUFFLE_LOG_KEYS)))
    _migrate_jsonb(conn, "readings", "id", "context_snapshot",
                   _snapshot(m(SNAPSHOT_KEYS), m(PRONOUN_KEYS)))
    _migrate_jsonb(conn, "readings", "id", "flags",
                   _flags(m(SENSITIVE_LABELS), m(POST_CHECK_LABELS)))
    _migrate_jsonb(conn, "readings", "id", "entropy", _entropy_source(m(ENTROPY_SOURCES)))
    _migrate_jsonb(conn, "user_memory", "user_id", "card_stats",
                   _card_stats("n", "count") if not invert else _card_stats("count", "n"))
    _migrate_jsonb(conn, "user_memory", "user_id", "recurring_themes",
                   lambda v: _rename_keys(v, m(INTENTS)))
    _migrate_jsonb(conn, "profiles", "user_id", "focus_areas",
                   lambda v: _map_list(v, m(FOCUS_AREAS)))

    _map_scalar(conn, "readings", "intent", m(INTENTS))
    _map_scalar(conn, "messages", "phase", m(PHASES))
    _map_scalar(conn, "audit_log", "action", m(ACTIONS))
    _map_scalar(conn, "profiles", "tone_pref", m(TONES))
    _map_scalar(conn, "profiles", "depth_pref", m(DEPTHS))
    _map_scalar(conn, "profiles", "belief_stance", m(BELIEFS))


def upgrade() -> None:
    _apply(op.get_bind(), invert=False)


def downgrade() -> None:
    _apply(op.get_bind(), invert=True)
