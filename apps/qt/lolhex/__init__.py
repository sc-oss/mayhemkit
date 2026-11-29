"""MayhemKit锛氬睆骞曡瘑鍒?+ 缁熻鏁版嵁 + 鑵捐瀹樻柟璧勬枡銆?""

import os as _os
from pathlib import Path as _Path

__version__ = "1.2.1"
# 娴嬭瘯鍖咃細packaging/build.ps1 -TestTag test.1 鎵撳寘鏃朵复鏃剁敓鎴?_build.py锛岀増鏈彿鍙樻垚銆?.1.3-test.1銆嶃€?
# 鍙戝嚭鍘荤殑娴嬭瘯鍖呮瘮姝ｅ紡鐗?1.1.3 鏃э紝姝ｅ紡鐗堜竴鍙戝氨浼氭彁绀烘洿鏂帮紱姝ｅ紡鍙戝竷锛圙itHub Actions锛変笉鐢熸垚杩欎釜鏂囦欢
try:
    from ._build import TEST_TAG as _TEST_TAG
    __version__ += f"-{_TEST_TAG}"
except ImportError:
    pass

# 鏍硅瘉涔︼細鐢?lolhex/data/cacert.pem锛坈ertifi 鐨勫幓鎺?eMudhra锛岃 scripts/make_cacert.py锛夈€?
# 鏀惧湪杩欓噷锛屾墍鏈夊叆鍙ｏ紙鐣岄潰銆佸閲忔洿鏂般€佸懡浠よ锛夎仈缃戝墠閮藉凡鐢熸晥锛涚敤鎴疯嚜宸辫浜?REQUESTS_CA_BUNDLE锛堝叕鍙镐唬鐞嗙瓑锛夊氨涓嶅姩
_CA = _Path(__file__).resolve().parent / "data" / "cacert.pem"
if _CA.is_file():
    _os.environ.setdefault("REQUESTS_CA_BUNDLE", str(_CA))
# 娴嬭瘯鐗堬細璋冭瘯妯″紡锛堣缁嗘棩蹇椼€佷笁閫変竴鍜岄€夎嫳闆勬椂鑷姩鎴浘锛夛紝鏂逛究浜嬪悗鏌ラ棶棰樸€傛寮忕増涓?False
BETA = False

GITHUB_REPO = "czgreat/aramhex"
DATA_REPO = "czgreat/aramhex-data"
WEBSITE = "https://aramhex.com"
# 鍐呯疆鐨勫鐢ㄥ畼缃戯紙1.1.3锛夛細aramhex.com 杩炰笉涓娿€佷簯鎺у張娌￠€佸埌鏃跺幓璇曘€傚浗鍐呮湇鍔″櫒澶囨鍓嶆病瑙ｆ瀽锛岃繛涓嶄笂浼氶┈涓婅烦杩?
BACKUP_SITES = ("https://aramhex.cn",)
HELP_PAGE = f"{WEBSITE}/#faq"
MIRROR = f"{WEBSITE}/u"
HOMEPAGE = f"https://github.com/{GITHUB_REPO}"
RELEASES_PAGE = f"{HOMEPAGE}/releases"
DATA_HOMEPAGE = f"https://github.com/{DATA_REPO}"
