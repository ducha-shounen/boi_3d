"""Lái Gemini web (qua Selenium) sinh ảnh cho các lá bài ASTRA còn thiếu.

Giống cách cralw_truyen/tien_cong_khai_vat/convert_by_AI.py lái Gemini để DỊCH,
nhưng ở đây là để SINH ẢNH. Cơ chế nền y hệt: gắn vào một Chrome ĐANG CHẠY SẴN
với --remote-debugging-port=9223 và đã đăng nhập Gemini, rồi thao tác UI web.

Luồng:
  1. Nếu chưa có docs/style-ref.png -> tự sinh 1 ảnh style reference trước.
  2. Mở MỘT chat mới, rồi với mỗi lá CHƯA có ảnh (dùng chung chat đó): đính kèm
     style-ref.png -> dán prompt (đọc thẳng từ docs/ai-prompts.md) -> chờ Gemini
     sinh ảnh -> tải về incoming/<id>.png. (Đổi bằng --new-chat-every N nếu muốn.)
  3. Bạn tự chạy `npm run import-cards` để cắt 2:3 -> .webp -> public/cards/.

Nguồn prompt: docs/ai-prompts.md (chạy `npm run prompts` để tái sinh nếu thiếu lá).

Cài đặt: pip install selenium
Chạy thử 1 lá:  python scripts/gen_cards_by_AI.py --limit 1
Chạy tất cả:    python scripts/gen_cards_by_AI.py --limit 0
Dò selector:    python scripts/gen_cards_by_AI.py --inspect
"""

from __future__ import annotations

import argparse
import base64
import os
import random
import re
import sys
import tempfile
import time
from pathlib import Path

from selenium import webdriver
from selenium.webdriver.chrome.options import Options
from selenium.webdriver.common.action_chains import ActionChains
from selenium.webdriver.common.by import By
from selenium.webdriver.common.keys import Keys
from selenium.webdriver.support import expected_conditions as EC
from selenium.webdriver.support.ui import WebDriverWait

# Console Windows mặc định cp1252 -> crash khi in tiếng Việt. Ép UTF-8.
for _stream in (sys.stdout, sys.stderr):
    try:
        _stream.reconfigure(encoding="utf-8") # type: ignore
    except Exception:
        pass

# --- Cấu hình ---------------------------------------------------------------
DEFAULT_PORT = 9223  # khớp --remote-debugging-port khi mở Chrome (đổi bằng --port)
RESPONSE_TIMEOUT = 300  # giây chờ Gemini sinh xong ảnh
UPLOAD_TIMEOUT = 40  # giây chờ đính kèm nạp xong
NEW_CHAT_SETTLE = 3  # giây chờ sau khi mở chat mới

# Selector (tách riêng để dễ sửa khi Gemini đổi UI — dùng --inspect để dò)
SEL_INPUT_BOX = "div[contenteditable='true']"
SEL_SEND_BTN = "button[aria-label='Gửi tin nhắn']"
SEL_RESPONSE = "model-response"
SEL_PANEL = ".markdown-main-panel"
SEL_FILE_INPUT = "input[type='file']"
# Nút "+" mở menu công cụ/đính kèm (đã dò trên Gemini vi).
SEL_PLUS_BTNS = [
    "button[aria-label='Nội dung tải lên và công cụ']",
    "button[aria-label*='công cụ' i]",
    "button[aria-label*='upload' i][aria-label*='tool' i]",
]
# Mục "Tải tệp lên" trong menu (match theo tiền tố aria-label, có fallback tiếng Anh).
UPLOAD_MENUITEM_PREFIXES = ("Tải tệp lên", "Upload file")
# Nút tải ảnh gốc trong trình sửa ảnh (cho bản kích thước đầy đủ, đúng file gốc).
SEL_DOWNLOAD_BTN = "button[aria-label='Tải hình ảnh có kích thước đầy đủ xuống']"
# Chip xác nhận đã đính kèm (đã dò: <uploader-file-preview class="file-preview-chip">).
SEL_UPLOAD_PREVIEW = [
    "uploader-file-preview",
    ".file-preview-chip",
    ".attachment-preview-wrapper",
    ".with-file-preview",
]

# Ảnh Gemini SINH RA thường là blob: hoặc googleusercontent; lọc bỏ icon UI.
GEN_IMG_MIN_WIDTH = 200

# Thư mục Downloads mặc định — canh thêm phòng khi CDP redirect không ăn.
DOWNLOADS_DIR = Path.home() / "Downloads"


def project_root() -> Path:
    # scripts/gen_cards_by_AI.py -> gốc dự án astra-tarot là thư mục cha của scripts/
    return Path(__file__).resolve().parents[1]


# --- Đọc prompt từ docs/ai-prompts.md --------------------------------------
def parse_prompts(md_path: Path) -> tuple[str, list[tuple[str, str]]]:
    """Trả về (style_ref_prompt, [(card_id, ref_prompt), ...]) theo thứ tự trong doc."""
    text = md_path.read_text(encoding="utf-8")

    m = re.search(r"BƯỚC 1.*?```text\s*\n(.*?)\n```", text, re.DOTALL)
    if not m:
        sys.exit(
            f"Không tìm thấy block style-ref trong {md_path}.\n"
            "Chạy `npm run prompts` để tái sinh sổ tay rồi thử lại."
        )
    style_ref_prompt = m.group(1).strip()

    # Với mỗi lá: dòng **File:** `public/cards/<id>.webp` rồi block ```text ① đầu tiên.
    cards = re.findall(
        r"\*\*File:\*\*\s*`public/cards/([a-z0-9-]+)\.webp`.*?```text\s*\n(.*?)\n```",
        text,
        re.DOTALL,
    )
    cards = [(cid, prompt.strip()) for cid, prompt in cards]
    if not cards:
        sys.exit(f"Không parse được lá nào từ {md_path}. Chạy `npm run prompts` chưa?")
    return style_ref_prompt, cards


def has_card_image(root: Path, card_id: str) -> bool:
    """Đã có ảnh (public/cards/<id>.*) hoặc đã render sẵn (incoming/<id>.png)?"""
    for ext in ("webp", "png", "jpg", "jpeg"):
        if (root / "public" / "cards" / f"{card_id}.{ext}").exists():
            return True
    if (root / "incoming" / f"{card_id}.png").exists():
        return True
    return False


# --- Selenium / Gemini ------------------------------------------------------
def make_driver(port: int = DEFAULT_PORT):
    options = Options()
    options.add_experimental_option("debuggerAddress", f"127.0.0.1:{port}")
    return webdriver.Chrome(options=options)


class Gemini:
    """Bọc mọi thao tác Selenium với Gemini để sinh ảnh."""

    def __init__(self, driver):
        self.driver = driver
        self._dl_dir: Path | None = None  # thư mục Chrome tải ảnh về (set_download_dir)

    # --- thao tác cơ bản (bám sát translate.py) ---------------------------
    def wait_until_input_ready(self, timeout: int = 30) -> None:
        WebDriverWait(self.driver, timeout).until(
            lambda d: (
                d.find_element(By.CSS_SELECTOR, SEL_INPUT_BOX).get_attribute(
                    "aria-disabled"
                )
                != "true"
            )
        )

    def wait_until_idle(self, timeout: int = 180) -> None:
        start = time.time()
        while time.time() - start < timeout:
            panels = self.driver.find_elements(
                By.CSS_SELECTOR, f"{SEL_RESPONSE} {SEL_PANEL}"
            )
            if not panels or panels[-1].get_attribute("aria-busy") == "false":
                return
            time.sleep(2)

    def open_new_chat(self) -> None:
        print("  [Chat mới] Ctrl+Shift+O...")
        ActionChains(self.driver).key_down(Keys.CONTROL).key_down(Keys.SHIFT).send_keys(
            "o"
        ).key_up(Keys.SHIFT).key_up(Keys.CONTROL).perform()
        time.sleep(NEW_CHAT_SETTLE)
        self.wait_until_input_ready()

    def paste_and_send(self, message: str) -> None:
        wait = WebDriverWait(self.driver, 20)
        self.wait_until_idle()
        input_box = wait.until(
            EC.element_to_be_clickable((By.CSS_SELECTOR, SEL_INPUT_BOX))
        )

        # JS focus + click: sau khi đính kèm, chip ảnh làm đổi layout khiến click
        # toạ độ vào ô soạn bị nút khác chặn (ElementClickInterceptedException).
        self.driver.execute_script(
            "arguments[0].focus(); arguments[0].click();", input_box
        )
        time.sleep(random.uniform(0.3, 0.6))

        # Xoá chữ cũ (KHÔNG đụng tới đính kèm), rồi chèn giữ nguyên newline.
        input_box.send_keys(Keys.CONTROL + "a")
        input_box.send_keys(Keys.BACKSPACE)
        time.sleep(0.3)
        self.driver.execute_script(
            "arguments[0].focus(); document.execCommand('insertText', false, arguments[1]);",
            input_box,
            message,
        )

        can = len(message) * 0.95
        for _ in range(40):  # tối đa 20s để chữ vào đủ
            if (
                self.driver.execute_script(
                    "return arguments[0].innerText.length;", input_box
                )
                >= can
            ):
                break
            time.sleep(0.5)
        else:
            print("  [!] Chữ vào ô soạn chưa đủ, vẫn thử gửi.")

        # JS click: nút Gửi hay bị lớp 'persistent-mic' phủ lên -> .click() của
        # Selenium bị ElementClickInterceptedException. execute_script xuyên qua.
        try:
            send_btn = wait.until(
                EC.presence_of_element_located((By.CSS_SELECTOR, SEL_SEND_BTN))
            )
            self.driver.execute_script("arguments[0].click();", send_btn)
        except Exception:
            input_box.send_keys(Keys.RETURN)

        # Kiểm chứng đã gửi: ô soạn phải trống đi.
        for _ in range(20):  # tối đa 10s
            time.sleep(0.5)
            if (
                self.driver.execute_script(
                    "return arguments[0].innerText.length;", input_box
                )
                < can
            ):
                print("  [OK] Đã gửi")
                return

        print("  [!] Chữ còn trong ô soạn, thử Enter...")
        input_box.send_keys(Keys.RETURN)
        time.sleep(2)

    # --- đính kèm ảnh ------------------------------------------------------
    # Chuỗi đã dò trên Gemini vi: bấm "+" -> menu "Tải tệp lên" -> bật CDP
    # Page.setInterceptFileChooserDialog (để KHÔNG bung hộp thoại Windows) ->
    # input[type=file] mới hiện trong DOM -> send_keys đường dẫn tuyệt đối.
    def _click_plus(self) -> None:
        for sel in SEL_PLUS_BTNS:
            for b in self.driver.find_elements(By.CSS_SELECTOR, sel):
                if b.is_displayed():
                    # JS click: tránh ElementClickInterceptedException do lớp phủ.
                    self.driver.execute_script("arguments[0].click();", b)
                    time.sleep(1.2)
                    return
        raise RuntimeError("Không thấy nút '+' (Nội dung tải lên và công cụ)")

    def _click_upload_menuitem(self) -> None:
        for mi in self.driver.find_elements(
            By.CSS_SELECTOR, "[role='menuitem'], button"
        ):
            try:
                if not mi.is_displayed():
                    continue
                al = mi.get_attribute("aria-label") or ""
                if any(al.startswith(p) for p in UPLOAD_MENUITEM_PREFIXES):
                    self.driver.execute_script("arguments[0].click();", mi)
                    return
            except Exception:
                continue
        raise RuntimeError("Không thấy mục 'Tải tệp lên' trong menu")

    def _cdp_set_file(self, abspath: str) -> bool:
        try:
            doc = self.driver.execute_cdp_cmd("DOM.getDocument", {"depth": 0})
            node = self.driver.execute_cdp_cmd(
                "DOM.querySelector",
                {"nodeId": doc["root"]["nodeId"], "selector": SEL_FILE_INPUT},
            )
            if not node.get("nodeId"):
                return False
            self.driver.execute_cdp_cmd(
                "DOM.setFileInputFiles",
                {"files": [abspath], "nodeId": node["nodeId"]},
            )
            return True
        except Exception as e:
            print(f"  [CDP] setFileInputFiles lỗi: {e}")
            return False

    def _wait_upload_done(self) -> None:
        start = time.time()
        while time.time() - start < UPLOAD_TIMEOUT:
            for sel in SEL_UPLOAD_PREVIEW:
                els = self.driver.find_elements(By.CSS_SELECTOR, sel)
                if any(e.is_displayed() for e in els):
                    time.sleep(1.5)  # để nét cuối của upload ổn định
                    return
            time.sleep(1)
        print("  [!] Không chắc đính kèm đã xong (không thấy preview), vẫn tiếp tục.")

    def attach_image(self, path: str) -> None:
        abspath = os.path.abspath(path)
        if not os.path.exists(abspath):
            raise RuntimeError(f"File đính kèm không tồn tại: {abspath}")

        self._click_plus()
        self._click_upload_menuitem_with_intercept(abspath)
        print("  [OK] Đã đính kèm, chờ nạp...")
        self._wait_upload_done()

    def _click_upload_menuitem_with_intercept(self, abspath: str) -> None:
        # Bật intercept TRƯỚC khi click để hộp thoại OS không bung ra.
        intercepted = False
        try:
            self.driver.execute_cdp_cmd(
                "Page.setInterceptFileChooserDialog", {"enabled": True}
            )
            intercepted = True
        except Exception as e:
            print(f"  [!] Không bật được intercept file chooser: {e}")

        try:
            self._click_upload_menuitem()
            # input[type=file] chỉ hiện sau khi click 'Tải tệp lên'
            inp = None
            for _ in range(12):
                els = self.driver.find_elements(By.CSS_SELECTOR, SEL_FILE_INPUT)
                if els:
                    inp = els[-1]
                    break
                time.sleep(0.3)
            if inp is None:
                raise RuntimeError("input[type=file] không xuất hiện sau 'Tải tệp lên'")

            try:
                inp.send_keys(abspath)
            except Exception as e:
                print(f"  [attach] send_keys lỗi ({e}), thử CDP...")
                if not self._cdp_set_file(abspath):
                    raise RuntimeError(
                        "Không set được file (send_keys và CDP đều fail)"
                    )
        finally:
            if intercepted:
                try:
                    self.driver.execute_cdp_cmd(
                        "Page.setInterceptFileChooserDialog", {"enabled": False}
                    )
                except Exception:
                    pass

    # --- chờ + tải ảnh sinh ra --------------------------------------------
    def _find_generated_img(self, response_el):
        """Trả về WebElement <img> ảnh sinh ra (lớn nhất, đã load), hoặc None."""
        imgs = response_el.find_elements(By.CSS_SELECTOR, "img")
        best, best_w = None, 0
        for img in imgs:
            src = img.get_attribute("src") or ""
            if not (
                src.startswith("blob:")
                or src.startswith("data:image")
                or "googleusercontent" in src
                or "lh3.google" in src
            ):
                continue
            try:
                w = self.driver.execute_script("return arguments[0].naturalWidth;", img)
            except Exception:
                w = 0
            if w and w >= GEN_IMG_MIN_WIDTH and w >= best_w:
                best, best_w = img, w
        return best

    def wait_for_generated_image(
        self, prev_count: int, timeout: int = RESPONSE_TIMEOUT
    ):
        """Chờ tới khi response mới hết busy VÀ có <img> đã load -> trả WebElement."""
        print("  Đang đợi Gemini sinh ảnh", end="", flush=True)
        start = time.time()
        while time.time() - start < timeout:
            responses = self.driver.find_elements(By.CSS_SELECTOR, SEL_RESPONSE)
            if len(responses) <= prev_count:
                time.sleep(2)
                continue
            last = responses[-1]
            panels = last.find_elements(By.CSS_SELECTOR, SEL_PANEL)
            busy = panels and panels[-1].get_attribute("aria-busy") != "false"

            img = self._find_generated_img(last)
            if img is not None and not busy:
                print(" Xong!")
                return img
            print(".", end="", flush=True)
            time.sleep(2)
        print(" [Timeout] không thấy ảnh.")
        return None

    def _canvas_png(self, img_el) -> bytes | None:
        """Vẽ <img> đã load lên canvas -> PNG bytes.

        KHÔNG fetch(blob): Gemini revoke blob URL sau khi vẽ nên fetch lại 'Failed
        to fetch'. Ảnh vẫn giữ bitmap trên <img>, và blob same-origin nên canvas
        không bị taint -> toDataURL chạy được (tương đương chuột phải 'Lưu ảnh').
        """
        js = """
            const img = arguments[0];
            try {
                const c = document.createElement('canvas');
                c.width = img.naturalWidth;
                c.height = img.naturalHeight;
                c.getContext('2d').drawImage(img, 0, 0);
                return c.toDataURL('image/png');
            } catch (e) { return 'ERR:' + e; }
        """
        try:
            data_url = self.driver.execute_script(js, img_el)
        except Exception as e:
            print(f"  [download] execute_script lỗi: {e}")
            return None
        if not data_url or str(data_url).startswith("ERR:"):
            print(f"  [download] canvas lỗi: {data_url}")
            return None
        return base64.b64decode(data_url.split(",", 1)[1])

    def _largest_loaded_img(self, min_width: int = 400):
        best, best_w = None, 0
        for im in self.driver.find_elements(By.CSS_SELECTOR, "img"):
            try:
                if not im.is_displayed():
                    continue
                src = im.get_attribute("src") or ""
                if not src.startswith(("blob:", "data:", "http")):
                    continue
                w = self.driver.execute_script("return arguments[0].naturalWidth;", im)
            except Exception:
                continue
            if w and w >= min_width and w > best_w:
                best, best_w = im, w
        return best, best_w

    def _close_editor(self) -> bool:
        """Đóng trình sửa ảnh Gemini (mở ra khi bấm vào ảnh).

        Editor này KHÔNG đóng bằng Escape — phải bấm nút '←' (aria-label 'Đóng')
        góc trên-trái. Nếu không đóng, ô soạn bị che và lá kế thất bại.
        """
        for _ in range(4):
            btns = [
                b
                for b in self.driver.find_elements(
                    By.CSS_SELECTOR, "button[aria-label='Đóng']"
                )
                if b.is_displayed()
            ]
            if not btns:
                # Không thấy editor -> có thể là lightbox thường, thử Escape.
                try:
                    ActionChains(self.driver).send_keys(Keys.ESCAPE).perform()
                except Exception:
                    pass
                return True
            # Chọn nút 'Đóng' ở góc trên-trái nhất (tránh nhầm nút đóng khác).
            def _key(b):
                try:
                    loc = b.location
                    return loc.get("y", 0) + loc.get("x", 0)
                except Exception:
                    return 1e9  # phần tử stale -> đẩy xuống cuối

            btns.sort(key=_key)
            try:
                self.driver.execute_script("arguments[0].click();", btns[0])
            except Exception:
                pass
            time.sleep(0.8)
            still = [
                b
                for b in self.driver.find_elements(
                    By.CSS_SELECTOR, "button[aria-label='Đóng']"
                )
                if b.is_displayed()
            ]
            if not still:
                return True
        print("  [!] Không đóng được trình sửa ảnh sau vài lần thử.")
        return False

    def set_download_dir(self, path: Path) -> None:
        """Ép Chrome tải về thư mục riêng (không bung hộp thoại, khỏi nhầm file)."""
        self._dl_dir = Path(path)
        self._dl_dir.mkdir(parents=True, exist_ok=True)
        try:
            self.driver.execute_cdp_cmd(
                "Browser.setDownloadBehavior",
                {
                    "behavior": "allow",
                    "downloadPath": str(self._dl_dir),
                    "eventsEnabled": True,
                },
            )
        except Exception as e:
            print(f"  [!] setDownloadBehavior lỗi: {e} — sẽ dùng canvas thay thế.")
            self._dl_dir = None

    def _wait_downloaded_file(
        self, before: dict[Path, set], timeout: int = 60
    ) -> tuple[Path | None, bool]:
        """Canh nhiều thư mục -> (file hoàn tất, có_thấy_đang_tải).

        Nút 'tải full-size' fetch bản gốc từ server nên có thể chậm; file `.crdownload`
        cho biết download ĐANG chạy -> cứ chờ tiếp, đừng vội click lại.
        """
        start = time.time()
        started = False
        while time.time() - start < timeout:
            for d, seen in before.items():
                try:
                    added = set(os.listdir(d)) - seen
                except OSError:
                    continue
                done = [f for f in added if not f.endswith(".crdownload")]
                if done:
                    time.sleep(0.4)  # để ghi xong hẳn
                    return d / done[0], True
                if any(f.endswith(".crdownload") for f in added):
                    started = True
            # click chưa "ăn" (không có download nào khởi động) -> báo để thử lại sớm
            if not started and time.time() - start > 8:
                return None, False
            time.sleep(0.5)
        return None, started

    def download_image(self, inline_img) -> bytes | None:
        """Tải bản GỐC full-size bằng nút tải trong trình sửa ảnh.

        Bấm vào ảnh mở TRÌNH SỬA ẢNH -> bấm nút 'Tải kích thước đầy đủ' -> Chrome
        tải file gốc về thư mục đã set -> đọc bytes. Đây là đúng file bạn hay bấm
        tải tay. Nếu không tải được thì fallback sang canvas ảnh đang hiển thị.
        Sau đó PHẢI đóng editor (nút '←'), nếu không lá kế bị kẹt.
        """
        try:  # mở editor
            self.driver.execute_script("arguments[0].click();", inline_img)
        except Exception as e:
            print(f"  [dl] click mở editor lỗi: {e}")

        data = None
        dl = self._dl_dir
        if dl is not None:
            # chờ editor + nút tải xuất hiện
            dlbtn = None
            start = time.time()
            while time.time() - start < 12:
                all_btns = self.driver.find_elements(By.CSS_SELECTOR, SEL_DOWNLOAD_BTN)
                shown = [b for b in all_btns if b.is_displayed()]
                editor = any(
                    b.is_displayed()
                    for b in self.driver.find_elements(
                        By.CSS_SELECTOR, "button[aria-label='Đóng']"
                    )
                )
                if shown:
                    dlbtn = shown[0]
                    print(
                        f"  [dl] editor mở={editor}, nút tải: {len(shown)} hiện/"
                        f"{len(all_btns)} tổng"
                    )
                    break
                time.sleep(0.4)
            if dlbtn is not None:
                # QUAN TRỌNG: chờ bản full-size (vd 848px) nạp xong trong editor rồi
                # mới bấm tải. Bấm ngay lúc editor vừa mở (bản mới sinh chưa nạp) thì
                # tải hụt — không ra file.
                ready = False
                s2 = time.time()
                while time.time() - s2 < 12:
                    _, w = self._largest_loaded_img()
                    if w >= 800:
                        ready = True
                        break
                    time.sleep(0.5)
                print(f"  [dl] full-size nạp xong={ready}")

                # re-apply phòng khi download behavior bị reset; canh cả 2 thư mục.
                self.set_download_dir(dl)
                watch = [d for d in (dl, DOWNLOADS_DIR) if d.exists()]
                before = {d: set(os.listdir(d)) for d in watch}

                f = None
                for attempt in (1, 2):  # click lại CHỈ khi lần đầu không khởi động tải
                    self.driver.execute_script("arguments[0].click();", dlbtn)
                    f, started = self._wait_downloaded_file(before, timeout=60)
                    if f:
                        break
                    if started:  # đang tải mà quá 60s -> thôi, khỏi click lại
                        print("  [dl] tải quá lâu (>60s).")
                        break
                    print(f"  [dl] lần {attempt} click chưa khởi động tải, thử lại...")
                if f and f.exists():
                    print(f"  [dl] tải được: {f.name}  ({f.stat().st_size // 1024} KB)")
                    data = f.read_bytes()
                    try:
                        f.unlink()  # copy xong -> xoá file tải để lần sau khỏi nhầm
                    except Exception:
                        pass
                else:
                    for d, seen in before.items():
                        try:
                            added = sorted(set(os.listdir(d)) - seen)
                        except OSError:
                            added = ["<không đọc được thư mục>"]
                        print(f"  [dl] {d}: file mới = {added or '(không có)'}")
                    print("  [!] Không tải được file, dùng canvas thay thế.")
            else:
                print("  [!] Không thấy nút tải (editor không có nút), dùng canvas.")

        if data is None:  # fallback: canvas ảnh lớn nhất đang hiển thị
            big, _ = self._largest_loaded_img()
            data = self._canvas_png(big if big is not None else inline_img)

        # data đã có trong tay -> đừng để lỗi đóng editor làm mất nó.
        try:
            self._close_editor()
            self.wait_until_input_ready(timeout=15)
        except Exception as e:
            print(f"  [dl] đóng editor gặp lỗi (bỏ qua): {e}")
        return data

    # --- công cụ dò selector ----------------------------------------------
    def inspect(self) -> None:
        print("\n=== input[type=file] trên trang ===")
        for i, inp in enumerate(
            self.driver.find_elements(By.CSS_SELECTOR, SEL_FILE_INPUT)
        ):
            print(
                f"  [{i}] accept={inp.get_attribute('accept')!r} "
                f"displayed={inp.is_displayed()} "
                f"multiple={inp.get_attribute('multiple')!r}"
            )
        print("\n=== nút '+' ứng viên ===")
        seen = set()
        for sel in SEL_PLUS_BTNS:
            for b in self.driver.find_elements(By.CSS_SELECTOR, sel):
                lbl = b.get_attribute("aria-label")
                if lbl and lbl not in seen:
                    seen.add(lbl)
                    print(f"  aria-label={lbl!r} displayed={b.is_displayed()}")
        print()


# --- luồng chính ------------------------------------------------------------
def ensure_style_ref(bot: Gemini, root: Path, prompt: str, force: bool) -> Path:
    ref = root / "docs" / "style-ref.png"
    if ref.exists() and not force:
        return ref
    print("[style-ref] Chưa có (hoặc --force-styleref) -> sinh mới...")
    bot.open_new_chat()
    prev = len(bot.driver.find_elements(By.CSS_SELECTOR, SEL_RESPONSE))
    bot.paste_and_send(prompt)
    img_el = bot.wait_for_generated_image(prev)
    if img_el is None:
        sys.exit("Không sinh được style-ref. Kiểm tra Gemini rồi chạy lại.")
    data = bot.download_image(img_el)
    if not data:
        sys.exit("Sinh được style-ref nhưng tải về lỗi.")
    ref.parent.mkdir(parents=True, exist_ok=True)
    ref.write_bytes(data)
    print(f"[style-ref] Đã lưu {ref}")
    return ref


def main() -> None:
    ap = argparse.ArgumentParser(description="Sinh ảnh lá bài ASTRA qua Gemini web.")
    ap.add_argument(
        "--limit",
        type=int,
        default=0,
        help="Số lá render lần này (mặc định 0 = tất cả).",
    )
    ap.add_argument(
        "--force-styleref", action="store_true", help="Sinh lại docs/style-ref.png."
    )
    ap.add_argument(
        "--inspect",
        action="store_true",
        help="Chỉ in selector input/upload rồi thoát (dò UI Gemini).",
    )
    ap.add_argument(
        "--port",
        type=int,
        default=DEFAULT_PORT,
        help=f"Cổng Chrome debug (mặc định {DEFAULT_PORT}).",
    )
    ap.add_argument(
        "--new-chat-every",
        type=int,
        default=0,
        help="Mở chat mới sau mỗi N lá (0 = chỉ mở 1 lần lúc đầu, dùng chung cả phiên).",
    )
    args = ap.parse_args()

    root = project_root()
    md_path = root / "docs" / "ai-prompts.md"
    if not md_path.exists():
        sys.exit(f"Không thấy {md_path}. Chạy `npm run prompts` trước.")

    style_ref_prompt, cards = parse_prompts(md_path)
    incoming = root / "incoming"
    incoming.mkdir(parents=True, exist_ok=True)

    bot = Gemini(make_driver(args.port))
    if "gemini.google.com" not in bot.driver.current_url:
        bot.driver.get("https://gemini.google.com/app?hl=vi")
        time.sleep(5)

    if args.inspect:
        bot.inspect()
        return

    bot.set_download_dir(Path(tempfile.gettempdir()) / "astra_gen_dl")

    ref = ensure_style_ref(bot, root, style_ref_prompt, args.force_styleref)

    todo = [(cid, p) for cid, p in cards if not has_card_image(root, cid)]
    if args.limit > 0:
        todo = todo[: args.limit]

    total = sum(1 for cid, _ in cards if not has_card_image(root, cid))
    print(f"\nCòn thiếu {total} lá. Lần này render {len(todo)} lá.\n")

    if todo:
        bot.open_new_chat()  # mở 1 chat sạch lúc đầu, dùng chung cả phiên

    done = skipped = 0
    for idx, (cid, prompt) in enumerate(todo, 1):
        print(f"[{idx}/{len(todo)}] {cid}")
        try:
            # Chỉ mở chat mới định kỳ nếu --new-chat-every > 0 (mặc định dùng chung).
            if (
                args.new_chat_every > 0
                and idx > 1
                and (idx - 1) % args.new_chat_every == 0
            ):
                bot.open_new_chat()
            bot.attach_image(str(ref))
            prev = len(bot.driver.find_elements(By.CSS_SELECTOR, SEL_RESPONSE))
            bot.paste_and_send(prompt)
            img_el = bot.wait_for_generated_image(prev)
            if img_el is None:
                print(f"  [BỎ QUA] {cid}: không có ảnh — chạy lại lượt sau.")
                skipped += 1
                continue
            data = bot.download_image(img_el)
            if not data:
                print(f"  [BỎ QUA] {cid}: tải ảnh lỗi — chạy lại lượt sau.")
                skipped += 1
                continue
            out = incoming / f"{cid}.png"
            out.write_bytes(data)
            print(f"  [Thành công] -> {out.relative_to(root)}")
            done += 1
            time.sleep(random.randint(2, 7))
        except Exception as e:
            print(f"  [Lỗi] {cid}: {e}")
            skipped += 1
            time.sleep(5)

    print(f"\n--- XONG. Render {done} lá, bỏ qua {skipped}. ---")
    if done:
        print("    Chạy `npm run import-cards` để cắt 2:3 -> .webp -> public/cards/.")


if __name__ == "__main__":
    main()
