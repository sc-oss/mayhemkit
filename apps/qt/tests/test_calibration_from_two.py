"""两张卡也能反算出三列定位（第三张按等距补出），但只是临时定位、不写盘。"""
import pytest

from lolhex.vision.detector import AugmentDetector
from lolhex.vision.ocr import TextLine


def hit(text, cx, cy=900, h=40, w=160, aid="a"):
    return (TextLine(text, 1.0, (int(cx - w / 2), int(cy - h / 2), int(cx + w / 2), int(cy + h / 2))), aid, 99.0)


def centers_of(cal, W):
    return [((b[0] + b[2]) / 2) * W for b in cal.boxes]


def test_two_cards_left_middle_extrapolates_right():
    W, H = 1920, 1080
    cal = AugmentDetector._provisional_from_two([hit("甲", 700), hit("乙", 1100)], [0, 1], W, H)
    assert cal is not None and cal.valid()
    assert cal.count == 3 and cal.guess
    centers = centers_of(cal, W)
    assert centers[1] - centers[0] == pytest.approx(400, abs=2)
    assert centers[2] - centers[1] == pytest.approx(400, abs=2)


def test_two_cards_middle_right_extrapolates_left():
    W, H = 1920, 1080
    cal = AugmentDetector._provisional_from_two([hit("乙", 960), hit("丙", 1360)], [1, 2], W, H)
    assert cal is not None and cal.valid()
    assert centers_of(cal, W)[0] == pytest.approx(560, abs=2)


def test_two_cards_left_right_fills_middle():
    W, H = 1920, 1080
    cal = AugmentDetector._provisional_from_two([hit("甲", 560), hit("丙", 1360)], [0, 2], W, H)
    assert cal is not None and cal.valid()
    assert centers_of(cal, W)[1] == pytest.approx(960, abs=2)


def test_rejects_bad_input():
    W, H = 1920, 1080
    group = [hit("乙", 1360), hit("甲", 700)]
    assert AugmentDetector._provisional_from_two(group, [0, 1], W, H) is None  # 顺序反了
    assert AugmentDetector._provisional_from_two(group, [0, 0], W, H) is None
    assert AugmentDetector._provisional_from_two(group[:1], [0], W, H) is None

import numpy as np

from lolhex.vision.detector import AugmentDetector, Calibration, BAND, DETECT_MAX_W
from lolhex.vision.matcher import NameMatcher
from lolhex.vision.ocr import TextLine


def _detector_with_two(centers, width=1920, height=1080):
    x0, y0 = int(BAND[0] * width), int(BAND[1] * height)
    scale = min(1.0, DETECT_MAX_W / (int(BAND[2] * width) - x0))

    class OCR:
        def detect(self, image):
            return [TextLine(n, 1.0, tuple(int(v * scale) for v in (cx - 80 - x0, 865 - y0, cx + 80 - x0, 905 - y0)))
                    for n, cx in zip(["甲甲", "乙乙"], centers)]

    return AugmentDetector(NameMatcher({"0": "甲甲", "1": "乙乙", "2": "丙丙"}), ocr=OCR())


def test_scan_full_with_two_cards_sets_provisional_not_confirmed():
    default = Calibration.default(1920, 1080)
    centers = [((b[0] + b[2]) / 2) * 1920 for b in default.boxes]
    det = _detector_with_two([centers[0], centers[1]])
    offer = det.scan_full(np.zeros((1080, 1920, 3), np.uint8))
    assert offer is not None
    assert det.calibration is not None and det.calibration.guess
    assert det.calibration.count == 3
    assert det.confirmed_for(1920, 1080) is False  # 不能冒充已确认
    got = [((b[0] + b[2]) / 2) * 1920 for b in det.calibration.boxes]
    assert abs(got[2] - centers[2]) < 3  # 第三张应落在默认布局的第三列附近
