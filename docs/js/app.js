// ===== 個人課表（GitHub Pages + Firebase 版） =====
// 課程資料：data/courses.json（固定，由 scripts/export_courses.py 從 Data/courses.csv 產生）
// 選課紀錄：Firestore 的 users/{uid} 文件，欄位 enrolled = 已加選的課程代碼陣列
//           每個登入的人各自一份，換裝置登入也看得到
import { auth, db } from "./firebase-config.js";
import { onAuthStateChanged, signOut } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { doc, onSnapshot, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

// 每一節課的上下課時間
const PERIODS = {
  1: ["08:10", "09:00"],
  2: ["09:10", "10:00"],
  3: ["10:10", "11:00"],
  4: ["11:10", "12:00"],
  5: ["13:30", "14:20"],
  6: ["14:25", "15:15"],
  7: ["15:25", "16:15"],
  8: ["16:20", "17:10"],
  9: ["17:15", "18:05"],
};
const WEEKDAYS = { 1: "星期一", 2: "星期二", 3: "星期三", 4: "星期四", 5: "星期五" };
// 選年級時自動加入的選修別
const REQUIRED_CATEGORIES = ["專必", "通必", "一般"];

const app = document.getElementById("app");

const state = {
  courses: [],          // 依課程代碼排序
  byCode: new Map(),    // 課程代碼 → 課程
  classNames: [],       // 班級（依課程代碼順序，一年級在前）
  enrolled: new Set(),  // 已加選的課程代碼
  userRef: null,        // Firestore 文件 users/{uid}
  ready: false,         // 課程和選課紀錄都載入了
  messages: [],         // 畫面上方的提示訊息 { type, text }
  keepMessages: false,  // 下一次換頁時不要清掉訊息
};

// ===== 小工具 =====
function esc(value) {
  return String(value ?? "").replace(/[&<>"']/g, (ch) => ({
    "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;",
  })[ch]);
}

function formatCredits(value) {
  return Number.isInteger(value) ? String(value) : value.toFixed(1);
}

function periodLabel(time) {
  return time.start === time.end ? `第 ${time.start} 節` : `第 ${time.start}–${time.end} 節`;
}

function timeLabel(time) {
  return `${WEEKDAYS[time.weekday]} ${periodLabel(time)}`;
}

function courseTimeLabel(course) {
  return course.times.map(timeLabel).join("、");
}

function isRequired(course) {
  return REQUIRED_CATEGORIES.includes(course.category);
}

// 名稱結尾是「(A組)」這種分組課，同時段多組只能選一組
function isGroupChoice(course) {
  return /\([A-Za-z0-9]組\)$/.test(course.name);
}

// 同一天且節次區間有重疊就算衝突
function overlaps(a, b) {
  return a.times.some((x) => b.times.some((y) =>
    x.weekday === y.weekday && x.start <= y.end && y.start <= x.end));
}

function enrolledCourses() {
  return state.courses.filter((course) => state.enrolled.has(course.code));
}

function findConflict(course, codes = state.enrolled) {
  for (const code of codes) {
    const other = state.byCode.get(code);
    if (other && other.code !== course.code && overlaps(other, course)) {
      return other;
    }
  }
  return null;
}

function flash(type, text) {
  state.messages.push({ type, text });
}

// ===== 路由：網址 # 後面決定顯示哪一頁 =====
// #/            我的課表
// #/overview?class=…  課表總覽
// #/courses?class=…   課程清單
// #/print       列印課表
function currentRoute() {
  const [path, query = ""] = location.hash.replace(/^#/, "").split("?");
  const params = new URLSearchParams(query);
  const name = { "/overview": "overview", "/courses": "courses", "/print": "print" }[path] || "timetable";
  return { name, params };
}

function classLink(route, className) {
  return className ? `#/${route}?class=${encodeURIComponent(className)}` : `#/${route}`;
}

// ===== Firestore：儲存選課紀錄 =====
async function saveEnrolled(codes, extra = {}) {
  const sorted = [...codes].sort();
  state.enrolled = new Set(sorted);
  render();
  try {
    await setDoc(state.userRef, { enrolled: sorted, updatedAt: serverTimestamp(), ...extra }, { merge: true });
  } catch (error) {
    console.error(error);
    flash("error", `儲存失敗：${error.message}（請確認 Firestore 已建立、安全規則已發布）`);
    render();
  }
}

// ===== 課表表格 =====
// 每格是那一節的課程清單；跨多節的課每一節都各佔一格
function timetableGrid(courses, markEnrolled = false) {
  const slots = new Map();
  for (const course of courses) {
    for (const time of course.times) {
      for (let period = time.start; period <= time.end; period++) {
        const key = `${time.weekday}-${period}`;
        if (!slots.has(key)) slots.set(key, []);
        slots.get(key).push(course);
      }
    }
  }
  // 已加選的課排在那格最前面
  for (const cell of slots.values()) {
    cell.sort((a, b) => (state.enrolled.has(b.code) - state.enrolled.has(a.code)) || a.code.localeCompare(b.code));
  }

  const head = Object.values(WEEKDAYS).map((label) => `<th>${label}</th>`).join("");
  const rows = Object.entries(PERIODS).map(([period, [start, end]]) => {
    const cells = Object.keys(WEEKDAYS).map((weekday) => {
      const cell = slots.get(`${weekday}-${period}`);
      if (!cell) return "<td></td>";
      const first = cell[0];
      const tip = cell.map((c) => [c.name, c.teacher, c.classroom].filter(Boolean).join("　")).join("\n");
      const detail = cell.length > 1
        ? `<div class="muted">等 ${cell.length} 門</div>`
        : `${first.teacher ? `<div>${esc(first.teacher)}</div>` : ""}${first.classroom ? `<div>${esc(first.classroom)}</div>` : ""}`;
      const enrolledClass = markEnrolled && state.enrolled.has(first.code) ? " enrolled" : "";
      return `<td class="course${enrolledClass}" title="${esc(tip)}">
        <div class="course-content"><div class="course-name">${esc(first.name)}</div>${detail}</div>
      </td>`;
    }).join("");
    return `<tr><th class="period-col">第 ${period} 節<br><small class="muted">${start}–${end}</small></th>${cells}</tr>`;
  }).join("");

  return `<div class="table-wrap"><table class="timetable">
    <thead><tr><th class="period-col">節次</th>${head}</tr></thead>
    <tbody>${rows}</tbody>
  </table></div>`;
}

function classPills(route, selected, includeAll = false) {
  const items = [];
  if (includeAll) {
    items.push(`<a class="pill${selected ? "" : " active"}" href="#/${route}">全部</a>`);
  }
  for (const name of state.classNames) {
    items.push(`<a class="pill${name === selected ? " active" : ""}" href="${classLink(route, name)}">${esc(name)}</a>`);
  }
  return `<nav class="pills">${items.join("")}</nav>`;
}

function messagesHtml() {
  return state.messages.map((m) =>
    `<div class="alert alert-${m.type}" role="alert">${esc(m.text)}</div>`).join("");
}

// ===== 各頁面 =====
function timetablePage() {
  const hasCourses = state.enrolled.size > 0;
  const reselect = hasCourses
    ? `<label class="select-wrap">
        <select id="reselect-class" class="btn btn-outline" aria-label="重新選擇年級">
          <option value="">重新選擇年級…</option>
          ${state.classNames.map((name) => `<option value="${esc(name)}">${esc(name)}</option>`).join("")}
        </select>
      </label>`
    : "";
  const picker = hasCourses ? "" : `
    <div class="alert alert-info">
      <p>目前還沒有加選任何課程。請選擇你的年級，系統會自動加入該年級的必修課：</p>
      <div class="button-row">
        ${state.classNames.map((name) => `<button type="button" class="btn btn-solid" data-select-class="${esc(name)}">${esc(name)}</button>`).join("")}
      </div>
    </div>`;

  return `
    <div class="page-head">
      <h1>我的課表</h1>
      <div class="button-row">
        ${reselect}
        <a class="btn btn-outline" href="#/print">列印課表</a>
        <a class="btn btn-solid" href="#/courses">加選課程</a>
      </div>
    </div>
    ${picker}
    ${timetableGrid(enrolledCourses())}`;
}

function overviewPage(params) {
  const selected = state.classNames.includes(params.get("class")) ? params.get("class") : state.classNames[0];
  const courses = state.courses.filter((course) => course.className === selected);
  return `
    <div class="page-head">
      <h1>課表總覽</h1>
      <div class="button-row">
        <a class="btn btn-outline" href="${classLink("courses", selected)}">此年級課程清單</a>
        <button type="button" class="btn btn-solid" data-select-class="${esc(selected)}">選擇此年級</button>
      </div>
    </div>
    ${classPills("overview", selected)}
    <p class="muted small">列出此年級所有課程（必修、選修）。深色格子是已加選的課；同一節有多門課時顯示「等 N 門」，滑鼠移上去可以看全部。</p>
    ${timetableGrid(courses, true)}`;
}

function coursesPage(params) {
  const selected = state.classNames.includes(params.get("class")) ? params.get("class") : "";
  const list = selected ? state.courses.filter((course) => course.className === selected) : state.courses;
  const mine = enrolledCourses();
  const credits = mine.reduce((sum, course) => sum + course.credits, 0);

  const rows = list.map((course) => {
    const isEnrolled = state.enrolled.has(course.code);
    const conflict = isEnrolled ? null : findConflict(course);
    let action;
    if (isEnrolled) {
      action = `<button type="button" class="btn btn-small btn-danger-outline" data-drop="${esc(course.code)}">退選</button>`;
    } else if (conflict) {
      action = `<button type="button" class="btn btn-small btn-disabled" disabled title="與「${esc(conflict.name)}」（${esc(courseTimeLabel(conflict))}）時間衝突">時間衝突</button>`;
    } else {
      action = `<button type="button" class="btn btn-small btn-solid" data-enroll="${esc(course.code)}">加選</button>`;
    }
    return `<tr class="${isEnrolled ? "row-enrolled" : ""}">
      <td>${esc(course.code)}</td>
      <td>${esc(course.name)}</td>
      <td>${esc(course.className)}</td>
      <td>${esc(course.teacher)}</td>
      <td class="nowrap">${course.times.map((t) => `<div>${esc(timeLabel(t))}</div>`).join("")}</td>
      <td>${esc(course.classroom)}</td>
      <td class="num">${formatCredits(course.credits)}</td>
      <td>${esc(course.category)}</td>
      <td class="num nowrap">${action}</td>
    </tr>`;
  }).join("");

  return `
    <div class="page-head">
      <h1>課程清單</h1>
      <span class="muted">已選 ${mine.length} 門、${formatCredits(credits)} 學分</span>
    </div>
    ${classPills("courses", selected, true)}
    <div class="table-wrap">
      <table class="data-table">
        <thead><tr>
          <th>課程代碼</th><th>課程名稱</th><th>班級</th><th>授課教師</th><th>上課時間</th>
          <th>教室</th><th class="num">學分</th><th>選修別</th><th></th>
        </tr></thead>
        <tbody>${rows || `<tr><td colspan="9" class="muted center">沒有課程資料</td></tr>`}</tbody>
      </table>
    </div>`;
}

function printPage() {
  return `
    <div class="page-head no-print">
      <a class="btn btn-outline" href="#/">← 返回課表</a>
      <button type="button" class="btn btn-solid" id="print-btn">列印</button>
    </div>
    <h1 class="center">個人課表</h1>
    ${timetableGrid(enrolledCourses())}`;
}

// ===== 畫面 =====
function render() {
  const route = currentRoute();
  document.querySelectorAll(".topnav a").forEach((link) => {
    link.classList.toggle("active", link.dataset.route === route.name);
  });
  if (!state.ready) {
    return;
  }
  const pages = { timetable: timetablePage, overview: overviewPage, courses: coursesPage, print: printPage };
  const titles = { timetable: "我的課表", overview: "課表總覽", courses: "課程清單", print: "列印課表" };
  document.title = `${titles[route.name]}｜個人課表`;
  app.innerHTML = messagesHtml() + pages[route.name](route.params);
}

// 換頁時清掉舊訊息（選完年級自動跳回課表時例外）
window.addEventListener("hashchange", () => {
  if (!state.keepMessages) {
    state.messages = [];
  }
  state.keepMessages = false;
  render();
  window.scrollTo(0, 0);
});

// ===== 確認視窗 =====
const dialog = document.getElementById("confirm-dialog");

function confirmDialog({ title, body, okText = "確定", danger = false }) {
  document.getElementById("confirm-title").textContent = title;
  document.getElementById("confirm-body").innerHTML = body;
  const ok = document.getElementById("confirm-ok");
  ok.textContent = okText;
  ok.className = `btn ${danger ? "btn-danger" : "btn-solid"}`;
  dialog.showModal();
  return new Promise((resolve) => {
    // 按「確定」→ true；按「取消」、Esc 或其他方式關掉 → false
    const finish = (result) => {
      dialog.removeEventListener("close", onClose);
      ok.onclick = null;
      resolve(result);
    };
    const onClose = () => finish(false);
    ok.onclick = (event) => {
      event.preventDefault();
      finish(true);
      dialog.close();
    };
    dialog.addEventListener("close", onClose);
  });
}

// ===== 動作：加選、退選、選年級 =====
function enroll(code) {
  const course = state.byCode.get(code);
  state.messages = [];
  if (!course) return;
  if (state.enrolled.has(code)) {
    flash("error", `已經加選過「${course.name}」。`);
    render();
    return;
  }
  const conflict = findConflict(course);
  if (conflict) {
    flash("error", `時間衝突：與「${conflict.name}」（${courseTimeLabel(conflict)}）重疊。`);
    render();
    return;
  }
  flash("success", `已加選「${course.name}」。`);
  saveEnrolled([...state.enrolled, code]);
}

async function drop(code) {
  const course = state.byCode.get(code);
  if (!course) return;
  const times = course.times
    .map((t) => `<div>${esc(timeLabel(t))}（${PERIODS[t.start][0]}–${PERIODS[t.end][1]}）</div>`).join("");
  const ok = await confirmDialog({
    title: "確定要退選這門課嗎？",
    danger: true,
    okText: "確定退選",
    body: `<dl class="detail-list">
      <dt>課程代碼</dt><dd>${esc(course.code)}</dd>
      <dt>課程名稱</dt><dd>${esc(course.name)}</dd>
      <dt>時間</dt><dd>${times}</dd>
      <dt>教室</dt><dd>${esc(course.classroom || "—")}</dd>
      <dt>授課教師</dt><dd>${esc(course.teacher || "—")}</dd>
    </dl>`,
  });
  if (!ok) return;
  state.messages = [];
  flash("success", `已退選「${course.name}」。`);
  saveEnrolled([...state.enrolled].filter((c) => c !== code));
}

async function selectClass(className) {
  const courses = state.courses.filter((course) => course.className === className);
  if (!courses.length) return;

  const required = courses.filter((course) => isRequired(course) && !isGroupChoice(course));
  const current = enrolledCourses();
  if (current.length) {
    const ok = await confirmDialog({
      title: `選擇「${className}」`,
      danger: true,
      body: `<p>將自動加入此年級的 ${required.length} 門必修課（專必、通必、一般；分組課程需自行選一組）。</p>
        <p class="text-danger">目前課表上的 ${current.length} 門課會先全部退選：</p>
        <ul class="text-danger">${current.map((c) => `<li>${esc(c.name)}</li>`).join("")}</ul>`,
    });
    if (!ok) return;
  }

  const codes = new Set();
  const skipped = [];
  const groups = [];
  for (const course of courses) {
    if (!isRequired(course)) continue;
    // 分組課同時段多組只能選一組，留給學生自己選
    if (isGroupChoice(course)) {
      groups.push(course);
      continue;
    }
    if (findConflict(course, codes)) {
      skipped.push(course);
    } else {
      codes.add(course.code);
    }
  }

  state.messages = [];
  flash("success", `已加入${className}的 ${codes.size} 門必修課。`);
  if (groups.length) {
    // 「資訊系統專案設計(二)(A組)」→「資訊系統專案設計(二)」
    const names = [...new Set(groups.map((c) => `「${c.name.slice(0, c.name.lastIndexOf("("))}」`))].join("、");
    flash("info", `${names}有分組，請到課程清單自行加選一組。`);
  }
  if (skipped.length) {
    flash("warning", `${skipped.map((c) => `「${c.name}」`).join("、")}和其他必修課時間衝突，沒有加入。`);
  }
  if (currentRoute().name !== "timetable") {
    state.keepMessages = true; // 換頁時保留上面的訊息
    location.hash = "#/";      // 回到我的課表
  }
  saveEnrolled(codes, { className });
}

// 所有按鈕用事件委派處理（畫面每次都重畫）
app.addEventListener("click", (event) => {
  const target = event.target.closest("button");
  if (!target) return;
  if (target.dataset.enroll) enroll(target.dataset.enroll);
  else if (target.dataset.drop) drop(target.dataset.drop);
  else if (target.dataset.selectClass) selectClass(target.dataset.selectClass);
  else if (target.id === "print-btn") window.print();
});

app.addEventListener("change", (event) => {
  if (event.target.id === "reselect-class" && event.target.value) {
    const name = event.target.value;
    event.target.value = "";
    selectClass(name);
  }
});

document.getElementById("logout-btn").addEventListener("click", () => signOut(auth));

// ===== 啟動 =====
async function loadCourses() {
  const response = await fetch("data/courses.json", { cache: "no-cache" });
  if (!response.ok) throw new Error(`讀取課程資料失敗（${response.status}）`);
  state.courses = (await response.json()).sort((a, b) => a.code.localeCompare(b.code));
  state.byCode = new Map(state.courses.map((course) => [course.code, course]));
  state.classNames = [...new Set(state.courses.map((course) => course.className).filter(Boolean))];
}

const coursesLoaded = loadCourses();
let stopListening = null;

onAuthStateChanged(auth, async (user) => {
  if (stopListening) {
    stopListening();
    stopListening = null;
  }
  if (!user) {
    location.replace("index.html");
    return;
  }
  document.getElementById("user-name").textContent = user.displayName || user.email;

  try {
    await coursesLoaded;
  } catch (error) {
    app.innerHTML = `<div class="alert alert-error">${esc(error.message)}</div>`;
    return;
  }

  state.userRef = doc(db, "users", user.uid);
  // 即時同步：其他裝置改了選課，這裡也會馬上更新
  stopListening = onSnapshot(state.userRef, (snapshot) => {
    const codes = (snapshot.data()?.enrolled || []).filter((code) => state.byCode.has(code));
    state.enrolled = new Set(codes);
    state.ready = true;
    render();
  }, (error) => {
    console.error(error);
    app.innerHTML = `<div class="alert alert-error">讀取選課紀錄失敗：${esc(error.message)}<br>請確認 Firestore 已建立，並已發布 firestore.rules 的安全規則。</div>`;
  });
});
