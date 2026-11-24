"""把仓库根目录 `data/bundle/aramhex.json` 转成 aramhex 数据集格式，作为优先数据源。

仓库根的 `data/bundle` 由 `scripts/fetch-aramhex-data.mts` 维护（自动取 latest.json），
比客户端内置的 bundled 更容易保持最新。这里在启动时把它转成
`%APPDATA%\\MayhemKit\\root-dataset`，再交给 PublicStore 作为 `bundled` 候选；
`load_best` 会按 (snapshot_at, patch, seq) 挑最新的一份。
"""

from __future__ import annotations

import hashlib
import json
import logging
import shutil
from pathlib import Path

from ..config import app_home

log = logging.getLogger(__name__)


def _find_repo_bundle() -> Path | None:
    here = Path(__file__).resolve()
    for parent in here.parents:
        cand = parent / "data" / "bundle" / "aramhex.json"
        if cand.is_file():
            return cand
    return None


def _sha256(path: Path) -> str:
    h = hashlib.sha256()
    with path.open("rb") as f:
        for chunk in iter(lambda: f.read(1 << 20), b""):
            h.update(chunk)
    return h.hexdigest()


def prepare_root_bundle() -> Path | None:
    """返回可用的根目录数据集目录；没有或转换失败返回 None。"""
    src = _find_repo_bundle()
    if src is None:
        return None
    try:
        payload = json.loads(src.read_text(encoding="utf-8"))
    except (OSError, ValueError):
        log.warning("读不了根目录 aramhex.json：%s", src)
        return None

    patch = str(payload.get("patch") or "").strip()
    snapshot = str(payload.get("snapshotAt") or "").strip()
    hero_augments = payload.get("heroAugments") or {}
    if not patch or not snapshot or not hero_augments:
        return None

    dest = app_home() / "root-dataset"
    stamp = dest / ".stamp"
    key = f"{src.stat().st_mtime_ns}:{src.stat().st_size}"
    if stamp.is_file() and stamp.read_text(encoding="utf-8").strip() == key:
        return dest

    try:
        from .public import BUNDLED_DIR

        if not dest.exists():
            shutil.copytree(BUNDLED_DIR, dest)

        # camelCase -> snake_case（数据集要求 win_rate / low_sample）
        converted: dict[str, dict[str, dict]] = {}
        for hid, rows in hero_augments.items():
            out: dict[str, dict] = {}
            for aid, row in rows.items():
                out[str(aid)] = {
                    "games": int(row.get("games") or 0),
                    "wins": int(row.get("wins") or 0),
                    "win_rate": float(row.get("winRate") or 0.0),
                    "low_sample": bool(row.get("lowSample")),
                }
            converted[str(hid)] = out

        target = dest / "hero_augments.json"
        target.write_text(json.dumps(converted, ensure_ascii=False, separators=(",", ":")), encoding="utf-8")

        # 更新 meta.json 的版本信息
        meta_path = dest / "meta.json"
        meta = json.loads(meta_path.read_text(encoding="utf-8"))
        meta["patch"] = patch
        meta["snapshot_at"] = snapshot
        meta_path.write_text(json.dumps(meta, ensure_ascii=False, indent=1), encoding="utf-8")

        # 更新 latest.json：文件校验 + 版本 + seq 抬高，保证优先于内置
        manifest_path = dest / "latest.json"
        manifest = json.loads(manifest_path.read_text(encoding="utf-8"))
        files = manifest.setdefault("files", {})
        for name, path in (("hero_augments.json", target), ("meta.json", meta_path)):
            files[name] = {"sha256": _sha256(path), "size": path.stat().st_size}
        manifest["patch"] = patch
        manifest["snapshot_at"] = snapshot
        manifest["path"] = f"patches/{patch}/normal"
        manifest["seq"] = int(manifest.get("seq") or 0) + 1000
        manifest_path.write_text(json.dumps(manifest, ensure_ascii=False, indent=1), encoding="utf-8")

        stamp.write_text(key, encoding="utf-8")
        log.info("根目录数据已转换为优先数据集：%s（%s %s）", dest, patch, snapshot)
        return dest
    except Exception:
        log.exception("转换根目录数据失败，继续用内置数据")
        return None
