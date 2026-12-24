### 組員名單
11356010 朱俊豪

11356011 張承凱

11356013 邱杰暘

11356035 潘九成

11356048 林甡寬

## personal-timetable
個人課表維護系統（Django）。採「固定課程資料 + 加退選」的方式：課程資料由系統預先匯入，使用者只能加選、退選既有課程，不能修改課程內容。

### 功能
- **我的課表**：一開始是空白的。選擇年級後，自動加入該年級的必修課（專必、通必、一般），之後可以自由加退選。
- **課表總覽**：依年級顯示該班所有課程（必修、選修），已加選的課以深色標示。
- **課程清單**：可依班級篩選，每門課右側有「加選」或「退選」按鈕。
  - 不能重複加選；和已選課程時間衝突時會擋下，並說明和哪門課衝突。
  - 退選前有確認頁，只刪除選課紀錄，不會刪除課程資料。
- 加選、退選、選年級都使用 POST 並有 CSRF 保護。
- 選課紀錄存在 SQLite，重新整理網頁或重新啟動 Django 都會保留。

## 啟動專案（約 3 分鐘）

### 1. 安裝 uv（電腦已有 uv 可略過）
Windows PowerShell：
```
powershell -ExecutionPolicy ByPass -c "irm https://astral.sh/uv/install.ps1 | iex"
```
安裝完請關掉終端機再重新開啟，讓 `uv` 指令生效。

### 2. 下載專案並啟動
以下指令都要在 `personal-timetable` 資料夾裡執行（`cd` 之後）。
```
git clone https://github.com/11356035-lab/personal-timetable.git
cd personal-timetable
uv sync
uv run python manage.py migrate
uv run python manage.py showmigrations pages
uv run python manage.py import_courses
uv run python manage.py runserver
```

開啟 http://127.0.0.1:8000/

- `uv sync` 會自動安裝 Django；電腦沒有 Python 3.12 以上時，uv 也會自動下載。
- `migrate` 會建立資料表。資料庫 `db.sqlite3` 不在 Git 裡，**每個人 clone 後都要自己執行一次**。
- `showmigrations pages` 用來確認 migrate 成功：`0001`～`0003` 前面都要是 `[X]`。
- `import_courses` 會從 `Data/courses.csv` 匯入 69 門課程，看到「課程匯入完成：新增 69 門」就成功了；重複執行不會產生重複資料。
- 不需要建立任何帳號。

### 從舊版更新
之前已經 clone 過的人，在專案資料夾執行：
```
git pull
uv sync
uv run python manage.py migrate
uv run python manage.py import_courses
uv run python manage.py runserver
```
舊版自己新增的課程沒有課程代碼，`migrate` 時會自動清掉，改用匯入的固定課程資料。

## 常見問題
- **開網站出現 `OperationalError: no such table: pages_coursetime`**
  資料表沒有建好。在專案資料夾執行 `uv run python manage.py migrate`，再用 `showmigrations pages` 確認都是 `[X]`。
- **`migrate` 出現 `UNIQUE constraint failed: new__pages_course.code`**
  舊版資料庫的問題，請先 `git pull` 取得最新版再執行 `migrate`。還是失敗的話，把舊資料庫改名備份（`Rename-Item db.sqlite3 db.old.sqlite3`），再重新執行 `migrate` 和 `import_courses`。
- **首頁看不到年級按鈕，出現「還沒有課程資料」**
  還沒匯入課程，執行 `uv run python manage.py import_courses` 後重新整理網頁。

## Demo 流程
1. **我的課表**：一開始是空白的，按「五專資管一年甲班」→ 自動加入 15 門必修課。
2. **課表總覽**：切換到一年級，可以看到選修課「運算思維」（星期三第 8–9 節）沒有被加入。
3. **課程清單** → 篩選一年級 → 加選「運算思維」→ 回到我的課表，課程出現在星期三。
4. **時間衝突**：課程清單篩選五年級，「資訊系統專案設計(二)」A–H 組（星期一第 5–7 節）都顯示灰色的「時間衝突」按鈕，滑鼠移上去會看到是與一年級的「會計學(上)實習」（星期一第 5–6 節）衝突。
5. **退選**：在課程清單按「退選」→ 確認頁 →「確定退選」→ 課表上的課程消失。
6. **資料保留**：重新整理網頁，或在終端機按 Ctrl+C 停止後再 `runserver`，選課紀錄仍在。
7. **重新開始**：我的課表 →「重新選擇年級」→ 選一個年級 → 確認後會清空並加入新年級的必修課。

## 課程資料
- `Data/courses.csv`：系統匯入用的課程資料（UTF-8，可用 Excel 開啟編輯）。
  - 一個上課時段一行；同一門課分好幾天上時，寫成多行並使用相同的課程代碼（例如數學一 `IM108`）。
  - 修改後重新執行 `uv run python manage.py import_courses` 即可更新。
- `Data/資管課程.xlsx`：原始課程資料。
- 課程資料也可以在 Django admin（http://127.0.0.1:8000/admin/）管理，需先用 `uv run python manage.py createsuperuser` 建立管理員帳號。

## 執行測試
```
uv run python manage.py test pages
```

## 網頁版（GitHub Pages + Firebase）
`docs/` 資料夾是不需要 Python 的網頁版，可以直接放在 GitHub Pages，功能和 Django 版一樣（我的課表、課表總覽、課程清單、加退選、時間衝突、列印），而且**每個人登入後有自己的課表**。

| 資料 | 存放位置 |
|---|---|
| 帳號 | Firebase Authentication（電子郵件／密碼、Google） |
| 選課紀錄 | Firestore 的 `users/{uid}` 文件，`enrolled` 欄位是已加選的課程代碼 |
| 課程資料 | `docs/data/courses.json`（固定資料，所有人共用） |

### 第一次設定
1. 到 https://console.firebase.google.com 新增專案 → 新增網頁應用程式（`</>`），把 `firebaseConfig` 貼到 `docs/js/firebase-config.js`。
2. **Authentication → Sign-in method**：啟用「電子郵件/密碼」和「Google」。
3. **Firestore Database**：建立資料庫 → **規則** 分頁貼上 `firestore.rules` 的內容 → 發布。
4. push 到 GitHub 後，repo 的 **Settings → Pages** → Source 選 `main` 分支、`/docs` 資料夾。
5. **Authentication → Settings → Authorized domains** 加入 `11356035-lab.github.io`。

網址：`https://11356035-lab.github.io/personal-timetable/`

### 修改課程資料
編輯 `Data/courses.csv` 後執行：
```
uv run python scripts/export_courses.py
```
會重新產生 `docs/data/courses.json`，再 push 就會更新網站。

### 本機預覽
VS Code Live Server 開啟 `docs/index.html`（網址要包含 `/docs/`），或：
```
cd docs
uv run --no-project python -m http.server 8000
```
開啟 http://127.0.0.1:8000/

## 上架網站（PythonAnywhere）
> 注意：目前系統只有「一份」課表，不分使用者；上架後所有訪客看到、修改的都是同一份。

本機不需要任何設定。上架時，`config/settings.py` 會讀取這些環境變數：

| 環境變數 | 說明 |
|---|---|
| `DJANGO_SECRET_KEY` | 正式環境的金鑰（必填）。有設定就會自動關閉 DEBUG |
| `DJANGO_ALLOWED_HOSTS` | 網站網域，多個用逗號分隔，例如 `yourname.pythonanywhere.com` |
| `DJANGO_DEBUG` | 選填，`True`／`False` 強制開關 DEBUG |

產生金鑰：
```
uv run python -c "from django.core.management.utils import get_random_secret_key; print(get_random_secret_key())"
```

### 步驟
1. 註冊 https://www.pythonanywhere.com 免費帳號，開一個 **Bash console**：
   ```bash
   git clone https://github.com/11356035-lab/personal-timetable.git
   cd personal-timetable
   python3.13 -m venv .venv && source .venv/bin/activate
   pip install "django>=6.1.1,<6.2"
   python manage.py migrate
   python manage.py import_courses
   python manage.py collectstatic --noinput
   python manage.py createsuperuser   # 可選，要用 /admin/ 才需要
   ```
2. **Web** 頁籤 → Add a new web app → **Manual configuration** → 選同一個 Python 版本。
3. **Virtualenv** 填：`/home/你的帳號/personal-timetable/.venv`
4. 點開 **WSGI configuration file**，全部換成：
   ```python
   import os, sys
   path = "/home/你的帳號/personal-timetable"
   if path not in sys.path:
       sys.path.insert(0, path)
   os.environ["DJANGO_SETTINGS_MODULE"] = "config.settings"
   os.environ["DJANGO_SECRET_KEY"] = "貼上剛剛產生的金鑰"
   os.environ["DJANGO_ALLOWED_HOSTS"] = "你的帳號.pythonanywhere.com"
   from django.core.wsgi import get_wsgi_application
   application = get_wsgi_application()
   ```
5. **Static files**：URL 填 `/static/`，Directory 填 `/home/你的帳號/personal-timetable/staticfiles`
6. 勾選 **Force HTTPS**，按 **Reload**，開啟 `https://你的帳號.pythonanywhere.com`

### 之後更新網站
本機 `git push` 後，在 PythonAnywhere 的 Bash：
```bash
cd ~/personal-timetable && source .venv/bin/activate
git pull
python manage.py migrate
python manage.py import_courses      # 課程資料有改才需要
python manage.py collectstatic --noinput
```
再到 Web 頁籤按 **Reload**。

## 個人 Git 操作筆記

### 帳戶確認
Win+R
control /name Microsoft.CredentialManager
如果有找到 git:https://github.com 或類似的 GitHub 認證 展開後點選 移除

Vscode Ctrl+Shift+"~"
git push origin main

### 上傳檔案
git status
確認哪些檔案被修改。

git add Test/app.py
git add README.md
告訴 Git 要提交這支 Python 程式。

git add -A
把所有變更加入暫存區（包含刪除和新增的檔案）

git commit -m "Update Python code"
記錄這一次的修改。

git push origin main
將本機已提交的修改上傳到 GitHub。
