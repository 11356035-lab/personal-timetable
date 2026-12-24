"""把 Data/courses.csv 轉成網站用的 docs/data/courses.json。

用法（在專案資料夾執行）：
    uv run python scripts/export_courses.py

CSV 格式跟 Django 的 import_courses 一樣：一個上課時段一行，
同一門課分好幾天上時寫成多行，課程代碼相同。
"""

import csv
import json
import sys
from pathlib import Path

BASE_DIR = Path(__file__).resolve().parent.parent
CSV_PATH = BASE_DIR / "Data" / "courses.csv"
JSON_PATH = BASE_DIR / "docs" / "data" / "courses.json"

MAX_PERIOD = 9
# CSV 欄位 → JSON 欄位（同一門課每一行都要一樣）
COURSE_COLUMNS = {
    "科目名稱": "name",
    "班級": "className",
    "授課教師": "teacher",
    "教室": "classroom",
    "學分": "credits",
    "選修別": "category",
}
TIME_COLUMNS = ("星期", "開始節次", "結束節次")


def fail(message):
    sys.exit(f"錯誤：{message}")


def to_int(value, line, column):
    try:
        return int(value)
    except ValueError:
        fail(f"第 {line} 行的「{column}」不是數字：{value!r}")


def main():
    if not CSV_PATH.exists():
        fail(f"找不到 {CSV_PATH}")

    # utf-8-sig：用 Excel 存的 CSV 開頭會有 BOM
    with CSV_PATH.open(encoding="utf-8-sig", newline="") as f:
        reader = csv.DictReader(f)
        missing = {"課程代碼", *COURSE_COLUMNS, *TIME_COLUMNS} - set(reader.fieldnames or [])
        if missing:
            fail(f"CSV 缺少欄位：{'、'.join(sorted(missing))}")

        courses = {}
        first_line = {}
        for line, row in enumerate(reader, start=2):
            row = {column: (value or "").strip() for column, value in row.items()}
            code = row["課程代碼"]
            if not code:
                fail(f"第 {line} 行沒有課程代碼")

            info = {field: row[column] for column, field in COURSE_COLUMNS.items()}
            try:
                info["credits"] = float(info["credits"] or 0)
            except ValueError:
                fail(f"第 {line} 行的學分不是數字：{info['credits']!r}")
            if not info["name"]:
                fail(f"第 {line} 行（{code}）沒有科目名稱")

            weekday, start, end = (to_int(row[column], line, column) for column in TIME_COLUMNS)
            if not 1 <= weekday <= 5:
                fail(f"第 {line} 行（{code}）的星期要是 1～5")
            if not (1 <= start <= end <= MAX_PERIOD):
                fail(f"第 {line} 行（{code}）的節次要在 1～{MAX_PERIOD}，而且結束不能早於開始")

            if code not in courses:
                courses[code] = {"code": code, **info, "times": []}
                first_line[code] = line
            elif any(courses[code][field] != value for field, value in info.items()):
                fail(f"第 {line} 行（{code}）的課程資料與第 {first_line[code]} 行不一致")
            courses[code]["times"].append({"weekday": weekday, "start": start, "end": end})

    result = sorted(courses.values(), key=lambda course: course["code"])
    for course in result:
        course["times"].sort(key=lambda time: (time["weekday"], time["start"]))

    JSON_PATH.parent.mkdir(parents=True, exist_ok=True)
    JSON_PATH.write_text(json.dumps(result, ensure_ascii=False, indent=1) + "\n", encoding="utf-8")
    print(f"已輸出 {len(result)} 門課程到 {JSON_PATH.relative_to(BASE_DIR)}")


if __name__ == "__main__":
    main()
