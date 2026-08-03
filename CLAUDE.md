# CLAUDE.md

Hướng dẫn cho Claude Code khi làm việc trong kho này.
**Luôn trả lời bằng tiếng Việt.**

## Quy ước đặt tên — đọc trước khi sửa bất cứ thứ gì

Phân loại theo bảng này, đừng đoán:

| Loại | Ngôn ngữ | Ví dụ |
|---|---|---|
| Hàm, biến, tham số, class, **tên file**, route, khoá JSONB | **Tiếng Anh** | `draw_cards`, `CardSwipeNav.tsx`, `/api/tarot/readings/{id}/stream/opening`, `shuffle_log["riffle_count"]` |
| Slug / enum máy đọc (kể cả khi lưu trong DB) | **Tiếng Anh** | `intent="health"`, `phase="opening"`, `tone_pref="warm"` |
| Nội dung người đọc thấy | **Tiếng Việt** | câu hỏi, bài luận giải, tên lá, UI copy, text prompt gửi LLM |
| Dữ liệu tiếng Việt dùng để so khớp | **Tiếng Việt** | từ khoá trong `intent.py`/`guardrails.py`, `PRONOUN_PAIRS` |
| Comment | **Tiếng Việt** | |
| Tên class CSS trong `index.css` | Tiếng Việt (di sản, không đổi) | `.doc-bai-dinh`, `.khai-mo` |

**Cạm bẫy khi rename hàng loạt.** Đừng chạy sed/regex theo word-boundary trên cả
file. Đã có tiền lệ hỏng thật:

- `"tu tu"` (tự tử — từ khoá phát hiện nguy cơ tự hại) bị đổi thành `"word word"`
- `"co bau"` (có bầu) thành `"flags bau"`, `"truong hoc"` thành `"field hoc"`
- `"khung hình"` trong comment thành `"frame hình"`

Quy tắc: **không rename định danh ngắn (≤4 ký tự) bằng regex toàn file.** Với các
file chứa bảng dữ liệu tiếng Việt (`app/tarot/intent.py`, `app/tarot/guardrails.py`),
chỉ đổi dòng code, chừa dòng dữ liệu. Sau mọi đợt rename, đối chiếu chuỗi dữ liệu
với `git show HEAD:<file>`.

Ở frontend còn một bẫy nữa: tên class CSS tiếng Việt có gạch nối (`auth-loi`,
`khai-mo`). Biên regex phải chặn kebab-case nhưng **không** chặn dấu trừ của biểu
thức (`-tocDo`).

## Comment

Chỉ viết comment khi nó giải thích **VÌ SAO** mà đọc code không ra. Cấm:

- Kể chuyện lịch sử ("trước đây thì…", "bản trước dựng một lớp…")
- Nhắc lại tên hằng số ngay bên dưới
- Banner trang trí (`# --- … ---`, `/* ─── … ─── */`)
- Hướng dẫn vận hành / lệnh CLI → để trong README

Comment đáng giữ: quy tắc dispose GPU, lý do `fixUV`, cửa sổ `win()` của shuffle,
single-flight refresh token, advisory lock trong `migrations/env.py`, tính
idempotent của SSE, lý do `/draw` không gọi LLM.

## `.env`

Không viết prose. Chỉ `KEY=value` cộng tối đa một dòng cảnh báo cho những thứ gây
**mất dữ liệu** (đổi `ENTROPY_PEPPER` = mọi lượt cũ hết verify được). Mọi hướng
dẫn triển khai để trong `BE/README.md`.

## Bố cục

- [astra-tarot/](astra-tarot/) — Vite + React 19 + TypeScript, SPA 3D dựng bằng React Three Fiber.
- [BE/](BE/) — FastAPI + SQLModel + PostgreSQL, gọi DeepSeek.

Chạy `npm` trong `astra-tarot/`, chạy `uv`/`alembic` trong `BE/`.

## Lệnh

```bash
# Frontend (trong astra-tarot/)
npm run dev            # Vite dev server
npm run build          # tsc -b (typecheck) rồi vite build
npm run lint           # oxlint — baseline hiện tại 10 warning
npm run prompts        # sinh lại docs/ai-prompts.md
npm run import-cards   # crop incoming/ về 2:3 → .webp → public/cards/

# Backend (trong BE/)
uv run fastapi dev
./.venv/Scripts/python.exe -m alembic upgrade head
./.venv/Scripts/python.exe -m alembic downgrade -1
```

**Không có test runner.** Kiểm chứng bằng:

1. `npm run build` (bước `tsc -b`) cho FE.
2. `python -c "import app.main; app.main.create_app()"` cho BE — nhưng cái này
   **chỉ bắt lỗi import**. Import thiếu bên trong thân hàm chỉ lộ ra lúc chạy, nên
   phải chạy thêm smoke test bằng `TestClient`: đăng nhập rồi gọi `/api/auth/me`,
   `/api/me/quota`, `/api/me/profile`, `/api/me/memory`, `/api/me/avatar`,
   `/api/tarot/readings`, `/api/admin/stats`, `/api/admin/stats/daily`,
   `/api/admin/users`, `/api/rank/users`, `/api/rank/cards`,
   `/api/tarot/readings/{id}/verify`.
3. Sau khi đụng `intent.py`/`guardrails.py`: gọi thẳng
   `guardrails.check("toi muon tu tu")` (phải trả `True`) và
   `classify("dau tu gi")` (phải ra `finance`).

## Triển khai — hai origin khác nhau

FE trên Vercel (`boi-3d.vercel.app`), BE trên FastAPI Cloud
(`boi-3d.fastapicloud.dev`). Kéo theo ba ràng buộc, thiếu một là hỏng:

- BE phải có `CORS_ORIGINS=https://boi-3d.vercel.app`, `COOKIE_SECURE=true`,
  `COOKIE_SAMESITE=none` — thiếu SameSite=none thì đăng nhập xong F5 là văng.
- FE build với `VITE_API_BASE=https://boi-3d.fastapicloud.dev/api`.
- [astra-tarot/vercel.json](astra-tarot/vercel.json) rewrite mọi path về
  `/index.html`, nếu không thì deep-link (`/admin`, `/history`) F5 ra 404 của Vercel.

**File `.env` KHÔNG lên được FastAPI Cloud** (bị `.gitignore` chặn). Env trên Cloud
phải set bằng `fastapi cloud env set <TÊN> <GIÁ_TRỊ>` rồi `fastapi deploy`. Sửa
`BE/.env.production` chỉ là ghi chép, không có tác dụng với Cloud.

`AUTO_MIGRATE=true` nên migration chạy ngay lúc BE khởi động, không có bước xác
nhận — **backup DB trước khi deploy migration động vào dữ liệu.**

## Kiến trúc frontend

Tất cả nằm trong một `<Canvas>` ở [App.tsx](astra-tarot/src/App.tsx). Không có
state library. Route: `/`, `/login`, `/account`, `/rank`, `/history`,
`/history/:id`, `/admin`. `/profile` và `/change-password` là liên kết cũ, chuyển
hướng sang tab tương ứng của `/account`.

### Cổng ép đổi mật khẩu nằm ngoài router

Người dùng có `must_change_password` thì `Khung()` render thẳng
`ForcedPasswordGate` **thay cho cả `<Routes>`**, không chuyển hướng đi đâu cả.
Không route nào trỏ tới nó nên vòng lặp chuyển hướng không thể xảy ra, và URL
đang đứng được giữ nguyên — đổi mật khẩu xong là trang bên dưới hiện ra ngay.
Đừng đưa nó trở lại thành một `<Route>`.

### Ảnh đại diện: base64 trong DB, cache ở localStorage

Blob nằm ở bảng riêng `user_avatars` (không phải cột trên `users` — mỗi request
có xác thực đều nạp cả hàng `users`). `users.avatar_version` + `users.has_avatar`
đi kèm `UserOut` để frontend biết cache trong localStorage còn dùng được không;
ảnh của **người khác** đi qua `GET /api/users/{id}/avatar?v=N` trả bytes với
`Cache-Control: immutable`, không bao giờ nhồi base64 vào JSON danh sách.

### Biểu đồ vẽ tay bằng SVG

Không có thư viện chart. `LineChart.tsx`/`BarChart.tsx` dùng `viewBox` **cố định
480px** + `width:100%` nên tự co giãn mà không cần đo DOM. Bề rộng hiển thị phải
xấp xỉ 480px (`.bd-svg` có `max-width: 520px`), rộng hơn thì mọi chữ phóng to theo.

### Deck dựng theo thủ tục ([data/cards.ts](astra-tarot/src/data/cards.ts))

`CARDS` được `buildDeck()` sinh lúc import — 22 major từ bảng `MAJORS`, 56 minor
từ `SUIT_INFO` × `RANKS`. `id` của lá (`major-02-the-high-priestess`, `cups-01`)
chính là tên file ảnh trong `public/cards/<id>.webp`. Muốn đổi bộ bài thì sửa các
bảng đó, không sửa danh sách từng lá.

### Mặt lá vẽ bằng canvas, không phải asset ([lib/textures.ts](astra-tarot/src/lib/textures.ts))

Mặt lá được **sinh lúc chạy** bằng cách vẽ lên `<canvas>` 2D rồi biến thành texture
map của `MeshPhysicalMaterial`. Mỗi material dựng bốn map phối hợp — color, emissive,
metalness, roughness (mặt trước thêm clearcoat) — để khung foil vàng ánh lên như kim
loại thật dưới ánh sáng + bloom. **Sửa `textures.ts` thì phải sửa đồng bộ cả bốn map,
nếu không ánh sáng vỡ.**

Ảnh AI (nếu có) chỉ lấp vào **ô trung tâm** và được feather cho tan vào nền. App tự
vẽ khung, tiêu đề, số La Mã — nên prompt sinh ảnh phải yêu cầu ảnh full-bleed, rìa
tối, không khung không chữ (xem [data/prompts.ts](astra-tarot/src/data/prompts.ts)).

### Hình học dùng chung ([lib/cardGeometry.ts](astra-tarot/src/lib/cardGeometry.ts))

`CARD_W/H/D/R` + `roundedRect`/`fixUV` + `makeBodyGeometry`/`makeFaceGeometry`.
`TarotCard.tsx`, `ShuffleDeck.tsx`, `DrawnCard.tsx` **đều import từ đây** — đừng
chép lại hằng số vào component.

### Vũ đạo xáo bài ([lib/shuffleMoves.ts](astra-tarot/src/lib/shuffleMoves.ts))

24 "nước" (`bagua`, `tornado`, `galaxy`…). Mỗi nước là hàm thuần
`fn(i, n, q) → {pos, rot}` trả về **độ lệch so với chồng bài gọn**, theo tiến độ
`q ∈ [0,1]` của riêng nước đó. Cửa sổ `win(q) = sin²(πq)` khiến mọi nước bắt đầu và
kết thúc ở độ lệch 0, nên 4 nước bất kỳ nối nhau đều liền mạch. Thêm nước mới = push
vào mảng `MOVES` với `fn` có `win()` bao ngoài.

### Quy ước animation

Mọi chuyển động chạy trong `useFrame` với lerp/easing thủ công trên ref — không dùng
thư viện animation. Geometry, material, canvas texture tạo trong `useMemo` và
**`.dispose()` tường minh** lúc unmount. Giữ đúng quy ước đó khi thêm mesh.

## Kiến trúc backend

`app/api/` (route) → `app/services/` (nghiệp vụ) → `app/models/` (SQLModel).
`app/ai/` dựng ngữ cảnh và gọi DeepSeek, `app/tarot/` là logic bốc bài thuần.

### Prefix cache là ràng buộc thiết kế lớn nhất

DeepSeek tính tiền input cache-hit rẻ hơn cache-miss ~50 lần. Khối S1 (bảng 78 lá,
~10k token) phải **bất biến từng byte** giữa mọi user và mọi lời gọi. Hệ quả:

- Không nhét `datetime.now()`, tên người dùng, hay bất cứ thứ gì động vào S1.
- `readings.context_snapshot` chụp hồ sơ MỘT LẦN lúc tạo lượt; sửa hồ sơ giữa chừng
  không được ảnh hưởng lượt đang chạy.
- Khối rào chắn theo chủ đề nối vào **đuôi** message array, không chèn vào giữa.
- Kiểm chứng: `GET /api/admin/debug/prompt-prefix-hash` phải ra cùng giá trị trước
  và sau khi khởi động lại.

### `display_name` chỉ ở một chỗ

`users.display_name`. Bảng `profiles` **không** có cột này nữa (migration
`0006_ten_hien_thi` đã gộp) — trước kia hai bảng cùng giữ một thứ nên sửa tên ở
trang hồ sơ mà thanh điều hướng vẫn hiện tên cũ. Đừng thêm lại.

### Số liệu thống kê gộp bằng SQL

[app/services/analytics.py](BE/app/services/analytics.py) là chỗ duy nhất chứa
truy vấn tổng hợp cho cả `/admin/stats*` lẫn `/rank/*`, kể cả đơn giá token. Mốc
ngày/tháng theo giờ Việt Nam (dùng chung `TZ_VN` với hạn mức). Đừng kéo bảng
`readings` về Python để cộng bằng vòng lặp — nó từng như thế và chậm dần theo số lượt.

### Bốc bài tái lập được

`readings.entropy` chứa đúng 7 khoá tham gia băm seed (`question`, `points`,
`client_nonce`, `client_ts`, `server_nonce`, `server_ts_ns`, `user_id`). **Không bao
giờ sửa 7 khoá này trong migration** — `/verify` sẽ hỏng cho mọi lượt cũ. Khoá
`source` thêm vào sau khi băm nên sửa được.

### Idempotent

Khai mở và luận giải là `GET` và idempotent: đã có lượt lời thì phát lại bản đã lưu,
không gọi lại DeepSeek. Bắt buộc, vì `<StrictMode>` mount `useEffect` hai lần ở dev
và người dùng có thể F5 — thiếu nó là bị tính tiền đôi.

## Sinh ảnh lá bài

Hai đường, đều đổ vào `incoming/` rồi `npm run import-cards`:

1. **Thủ công:** `npm run prompts` ghi `docs/ai-prompts.md`, dán vào Gemini/SD/MJ,
   đặt tên file theo `id` của lá rồi import.
2. **Tự động:** `scripts/gen_cards_by_AI.py` lái phiên Gemini web đã đăng nhập qua
   Selenium/CDP. Chạy `run_chrome.bat` trước (mở cổng 9223), rồi
   `python scripts/gen_cards_by_AI.py --limit 1`. Selector của Gemini ghim ở đầu
   script — dùng `--inspect` để dò lại khi UI đổi.
