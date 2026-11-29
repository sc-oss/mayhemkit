"""四标签主窗口：出装与加点 / 海克斯选择 / 工具栏 / 设置栏。

只复用 engine / store / panel 的数据接口，不依赖旧 mainwindow 的布局。
"""

from __future__ import annotations

import logging
import os
import subprocess
import sys
from pathlib import Path

from PySide6.QtCore import Qt, QTimer
from PySide6.QtGui import QColor, QFont
from PySide6.QtWidgets import (
    QApplication,
    QCheckBox,
    QComboBox,
    QDoubleSpinBox,
    QFormLayout,
    QHBoxLayout,
    QLabel,
    QMainWindow,
    QPushButton,
    QTabWidget,
    QTreeWidget,
    QTreeWidgetItem,
    QVBoxLayout,
    QWidget,
)

from ..config import app_home

log = logging.getLogger(__name__)

# 稀有度：顺序 + 中文名 + 颜色
RARITIES = (
    ("prismatic", "棱彩", "#b26cff"),
    ("gold", "黄金", "#e0b13e"),
    ("silver", "白银", "#a8b4c0"),
)
TOP_N = 5


class MainWindow(QMainWindow):
    def __init__(self, engine, overlay):
        super().__init__()
        self.engine = engine
        self.ov = overlay
        self.tray = None
        self._hero_id = None
        self._panel = None

        self.setWindowTitle("MayhemKit")
        self.resize(560, 780)

        central = QWidget()
        root = QVBoxLayout(central)
        root.setContentsMargins(12, 12, 12, 12)
        root.setSpacing(8)

        self.status = QLabel("等待进入游戏…")
        self.status.setWordWrap(True)
        root.addWidget(self.status)

        self.tabs = QTabWidget()
        self.tabs.addTab(self._build_tab(), "出装与加点")
        self.tabs.addTab(self._augment_tab(), "海克斯选择")
        self.tabs.addTab(self._tools_tab(), "工具栏")
        self.tabs.addTab(self._settings_tab(), "设置栏")
        root.addWidget(self.tabs, 1)

        self.setCentralWidget(central)

        self.timer = QTimer(self)
        self.timer.setInterval(500)
        self.timer.timeout.connect(self.refresh)
        self.timer.start()

        self.refresh()

    # ---------- Tab 1：出装与加点 ----------

    def _build_tab(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)

        self.build_head = QLabel("选人阶段会自动显示当前英雄的出装与加点。")
        self.build_head.setWordWrap(True)
        lay.addWidget(self.build_head)

        self.build_tree = QTreeWidget()
        self.build_tree.setHeaderLabels(["项目", "内容"])
        self.build_tree.setColumnWidth(0, 96)
        self.build_tree.setAlternatingRowColors(True)
        lay.addWidget(self.build_tree, 1)
        return w

    # ---------- Tab 2：海克斯选择 ----------

    def _augment_tab(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)

        self.aug_head = QLabel("按稀有度各取该英雄胜率前 5。")
        self.aug_head.setWordWrap(True)
        lay.addWidget(self.aug_head)

        self.aug_tree = QTreeWidget()
        self.aug_tree.setHeaderLabels(["#", "海克斯", "胜率", "场次"])
        self.aug_tree.setColumnWidth(0, 36)
        self.aug_tree.setColumnWidth(1, 230)
        self.aug_tree.setAlternatingRowColors(True)
        lay.addWidget(self.aug_tree, 1)
        return w

    # ---------- Tab 3：工具栏 ----------

    def _tools_tab(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)

        row = QHBoxLayout()
        self.btn_rescan = QPushButton("重新识别")
        self.btn_rescan.clicked.connect(lambda: self.engine.rescan())
        self.btn_calib = QPushButton("重置校准")
        self.btn_calib.clicked.connect(self._reset_calibration)
        row.addWidget(self.btn_rescan)
        row.addWidget(self.btn_calib)
        lay.addLayout(row)

        row2 = QHBoxLayout()
        self.btn_refresh = QPushButton("刷新数据")
        self.btn_refresh.clicked.connect(self._refresh_data)
        self.btn_home = QPushButton("打开数据目录")
        self.btn_home.clicked.connect(self._open_home)
        row2.addWidget(self.btn_refresh)
        row2.addWidget(self.btn_home)
        lay.addLayout(row2)

        self.tools_info = QLabel("")
        self.tools_info.setWordWrap(True)
        self.tools_info.setTextInteractionFlags(Qt.TextSelectableByMouse)
        lay.addWidget(self.tools_info)
        lay.addStretch(1)
        return w

    # ---------- Tab 4：设置栏 ----------

    def _settings_tab(self) -> QWidget:
        w = QWidget()
        lay = QVBoxLayout(w)

        form = QFormLayout()

        self.cb_winrate = QCheckBox("显示胜率数值")
        self.cb_winrate.setChecked(bool(self.engine.settings.show_winrate))
        self.cb_winrate.toggled.connect(self._save_show_winrate)
        form.addRow("显示", self.cb_winrate)

        self.cb_lang = QComboBox()
        for key, label in (("zh_CN", "简体中文"), ("en_US", "English"), ("ja_JP", "日本語")):
            self.cb_lang.addItem(label, key)
        idx = self.cb_lang.findData(self.engine.settings.game_lang)
        if idx >= 0:
            self.cb_lang.setCurrentIndex(idx)
        self.cb_lang.currentIndexChanged.connect(self._save_lang)
        form.addRow("游戏语言", self.cb_lang)

        self.sp_refresh = QDoubleSpinBox()
        self.sp_refresh.setRange(1.0, 72.0)
        self.sp_refresh.setSingleStep(1.0)
        self.sp_refresh.setSuffix(" 小时")
        self.sp_refresh.setValue(float(self.engine.settings.refresh_hours))
        self.sp_refresh.setToolTip(
            "官方资料（英雄/海克斯/装备/榜单）缓存多久算过期；过期后后台联网重拉。\n"
            "也决定后台多久检查一次（最短 10 分钟）。\n"
            "英雄×海克斯胜率数据集由云端单独控制，不受这里影响。"
        )
        self.sp_refresh.valueChanged.connect(self._save_refresh)
        form.addRow("数据刷新", self.sp_refresh)

        self.cb_band = QComboBox()
        for key, label in (("", "全体"), ("casual", "娱乐"), ("mid", "中分"), ("high", "前 5%")):
            self.cb_band.addItem(label, key)
        idx = self.cb_band.findData(self.engine.settings.data_band or "")
        if idx >= 0:
            self.cb_band.setCurrentIndex(idx)
        self.cb_band.currentIndexChanged.connect(self._save_band)
        form.addRow("参考分段", self.cb_band)

        lay.addLayout(form)

        self.settings_info = QLabel("")
        self.settings_info.setWordWrap(True)
        lay.addWidget(self.settings_info)
        lay.addStretch(1)
        return w

    # ---------- 刷新 ----------

    def refresh(self) -> None:
        try:
            snap = self.engine.snapshot()
        except Exception:
            log.exception("读引擎快照失败")
            return

        hid = snap.get("hero_id")
        hero = snap.get("hero") or {}
        data = snap.get("data") or {}
        phase = snap.get("phase") or "?"

        name = hero.get("name") or "未选择英雄"
        label = data.get("dataset_label") or "数据未加载"
        self.status.setText(f"{name} · 阶段 {phase} · {label}")

        if hid and (hid != self._hero_id or self._panel is None):
            try:
                self._panel = self.engine.hero_panel(hid)
            except Exception:
                log.exception("读英雄资料失败")
                self._panel = None
            self._hero_id = hid
        elif not hid:
            self._hero_id = None
            self._panel = None

        self._fill_build()
        self._fill_augments()
        self._fill_tools(snap)
        self._fill_settings()

    def _fill_build(self) -> None:
        self.build_tree.clear()
        p = self._panel
        if not p:
            self.build_head.setText("选人阶段会自动显示当前英雄的出装与加点。")
            return

        hero = p.get("hero") or {}
        rank = p.get("rank") or {}
        win = rank.get("win")
        total = rank.get("total")
        parts = [hero.get("name") or "英雄"]
        if win is not None:
            parts.append(f"胜率 {float(win) * 100:.1f}%")
        if rank.get("rank") and total:
            parts.append(f"#{rank['rank']}/{total}")
        self.build_head.setText(" · ".join(parts))

        def add_section(title: str, rows: list[tuple[str, str]]) -> None:
            if not rows:
                return
            # 分区标题放宽列（第 1 列），否则被 60px 的序号列截断
            top = QTreeWidgetItem(["", title])
            f = top.font(1)
            f.setBold(True)
            top.setFont(1, f)
            self.build_tree.addTopLevelItem(top)
            for label, text in rows:
                top.addChild(QTreeWidgetItem([label, text]))

        builds = p.get("builds") or {}

        def items_text(b: dict) -> str:
            return " · ".join(it.get("name", "?") for it in (b.get("items") or []))

        core = builds.get("core") or []
        add_section(
            "核心三件",
            [(f"#{i}", f"{items_text(b)}    {self._pct(b.get('win'), b.get('pick'))}") for i, b in enumerate(core[:3], 1)],
        )

        full = builds.get("full") or []
        add_section(
            "完整装",
            [(f"#{i}", f"{items_text(b)}    {self._pct(b.get('win'), b.get('pick'))}") for i, b in enumerate(full[:3], 1)],
        )

        start = builds.get("start") or []
        add_section(
            "出门装",
            [(f"#{i}", f"{items_text(b)}    {self._pct(b.get('win'), b.get('pick'))}") for i, b in enumerate(start[:3], 1)],
        )

        shoes = builds.get("shoes") or []
        add_section(
            "鞋子",
            [
                (f"#{i}", f"{(b.get('item') or {}).get('name', '?')}    {self._pct(b.get('win'), b.get('pick'))}")
                for i, b in enumerate(shoes[:3], 1)
            ],
        )

        skills = p.get("skills") or []
        rows = []
        for i, s in enumerate(skills[:4], 1):
            seq = s.get("max") or s.get("seq") or s.get("qwe") or ""
            if isinstance(seq, (list, tuple)):
                seq = " → ".join(str(x) for x in seq)
            if seq:
                rows.append((f"#{i}", f"{seq}    {self._win_games(s.get('win'), s.get('games'))}"))
        add_section("加点", rows)

        self.build_tree.setColumnWidth(0, 60)
        self.build_tree.expandAll()

    def _fill_augments(self) -> None:
        self.aug_tree.clear()
        p = self._panel
        if not p:
            return

        store = getattr(self.engine, "store", None)
        aug_meta = getattr(store, "augments", {}) or {}
        rows = p.get("augments") or []

        groups: dict[str, list[dict]] = {k: [] for k, _, _ in RARITIES}
        for a in rows:
            meta = aug_meta.get(a.get("id"), {})
            rarity = meta.get("rarity")
            if rarity not in groups:
                continue
            groups[rarity].append(a)

        for key, label, color in RARITIES:
            items = [a for a in groups[key] if a.get("win") is not None]
            items.sort(key=lambda a: -(a.get("win") or 0))
            # 分组标题放在宽列（第 1 列）里，否则会被 36px 的 # 列挤没
            top = QTreeWidgetItem(["", label, "", ""])
            f = top.font(1)
            f.setBold(True)
            top.setFont(1, f)
            top.setForeground(1, QColor(color))
            self.aug_tree.addTopLevelItem(top)
            for i, a in enumerate(items[:TOP_N], 1):
                child = QTreeWidgetItem(
                    [
                        str(i),
                        a.get("name") or str(a.get("id")),
                        f"{float(a['win']) * 100:.1f}%",
                        str(a.get("games") or ""),
                    ]
                )
                child.setForeground(2, QColor("#6fbf73"))
                top.addChild(child)
            if not items:
                top.addChild(QTreeWidgetItem(["", "暂无数据", "", ""]))
        self.aug_tree.setColumnWidth(0, 36)
        self.aug_tree.expandAll()

    def _fill_tools(self, snap: dict) -> None:
        data = snap.get("data") or {}
        vision = snap.get("vision") or {}
        lines = [
            f"数据：{data.get('dataset_label') or '未加载'}",
            f"对局数：{data.get('dataset_matches') or '—'}",
            f"数据模式：{data.get('dataset_mode_label') or data.get('dataset_mode') or '—'}",
            f"识别：{vision.get('status') or '—'} · 已校准：{'是' if vision.get('calibrated') else '否'}",
            f"数据目录：{app_home()}",
        ]
        self.tools_info.setText("\n".join(lines))

    def _fill_settings(self) -> None:
        s = self.engine.settings
        self.settings_info.setText(
            f"版本 {getattr(s, 'last_version', '') or '—'} · 设置文件：{app_home() / 'config.json'}"
        )

    @staticmethod
    def _pct(win, pick) -> str:
        if win is None:
            return ""
        text = f"胜率 {float(win) * 100:.1f}%"
        if pick is not None:
            text += f" · 选取 {float(pick) * 100:.1f}%"
        return text

    @staticmethod
    def _win_games(win, games) -> str:
        if win is None:
            return ""
        text = f"胜率 {float(win) * 100:.1f}%"
        if games is not None:
            try:
                text += f" · {int(games)}局"
            except (TypeError, ValueError):
                pass
        return text

    # ---------- 工具动作 ----------

    def _reset_calibration(self) -> None:
        try:
            self.engine.reset_calibration()
            self.tools_info.setText(self.tools_info.text() + "\n已重置校准，等待下一次三选一重新定位。")
        except Exception:
            log.exception("重置校准失败")

    def _refresh_data(self) -> None:
        try:
            self.engine.store.refresh(force=True)
            self.tools_info.setText(self.tools_info.text() + "\n数据已刷新。")
        except Exception:
            log.exception("刷新数据失败")

    def _open_home(self) -> None:
        path = str(app_home())
        try:
            if sys.platform == "win32":
                os.startfile(path)  # type: ignore[attr-defined]
            else:
                subprocess.Popen(["xdg-open", path])
        except Exception:
            log.exception("打开目录失败")

    # ---------- 设置保存 ----------

    def _save_show_winrate(self, value: bool) -> None:
        self.engine.settings.show_winrate = bool(value)
        self.engine.settings.save()

    def _save_lang(self, _index: int) -> None:
        key = self.cb_lang.currentData()
        if key:
            self.engine.set_game_lang(key)
            self.engine.settings.save()

    def _save_refresh(self, value: float) -> None:
        self.engine.settings.refresh_hours = float(value)
        self.engine.settings.save()
        # 立即生效：store 的过期阈值是构造时按 refresh_hours 定的，这里同步改掉并叫醒数据线程。
        store = getattr(self.engine, "store", None)
        if store is not None and hasattr(store, "refresh_s"):
            store.refresh_s = float(value) * 3600
        wake = getattr(self.engine, "_data_wake", None)
        if wake is not None:
            wake.set()

    def _save_band(self, _index: int) -> None:
        key = self.cb_band.currentData() or ""
        self.engine.set_band(key or None)
        self.engine.settings.save()

    # ---------- 窗口 ----------

    def check_update(self) -> None:
        """更新检查（Qt 版暂由托盘/打包流程负责，这里保留接口）。"""
        return

    def refresh_rank_if_stale(self) -> None:
        """排名由数据线程刷新，这里保留接口。"""
        return

    def show_and_raise(self) -> None:
        self.show()
        self.raise_()
        self.activateWindow()

    def closeEvent(self, e) -> None:  # noqa: N802
        app = QApplication.instance()
        if app is not None and app.property("quitting"):
            e.accept()
            return
        if self.tray is not None:
            e.ignore()
            self.hide()
        else:
            e.accept()
