import { auth, db, isConfigured } from "./firebase-config.js";
import {
  createUserWithEmailAndPassword,
  GoogleAuthProvider,
  onAuthStateChanged,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
} from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { doc, serverTimestamp, setDoc } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const form = document.getElementById("login-form");
const emailInput = document.getElementById("email");
const passwordInput = document.getElementById("password");
const confirmField = document.getElementById("confirm-field");
const confirmInput = document.getElementById("password-confirm");
const message = document.getElementById("message");
const submitBtn = document.getElementById("submit-btn");
const submitText = document.getElementById("submit-text");
const toggleMode = document.getElementById("toggle-mode");
const toggleModeFooter = document.getElementById("toggle-mode-footer");
const footerQuestion = document.getElementById("footer-question");

let isRegister = false; // false = 登入模式，true = 註冊模式
let isSigningIn = false; // 正在登入／註冊：等個人資料存好才跳轉

if (!isConfigured) {
  document.getElementById("config-warning").hidden = false;
}

// 已經登入的人直接進首頁
onAuthStateChanged(auth, (user) => {
  if (user && !isSigningIn) {
    location.replace("home.html");
  }
});

// ===== 訊息 =====
function showMessage(text, type = "error") {
  message.textContent = text;
  message.classList.toggle("success", type === "success");
  message.hidden = false;
}

function hideMessage() {
  message.hidden = true;
}

// Firebase 的錯誤代碼 → 中文說明
function errorText(error) {
  const messages = {
    "auth/invalid-email": "電子郵件格式不正確。",
    "auth/missing-email": "請輸入電子郵件。",
    "auth/missing-password": "請輸入密碼。",
    "auth/invalid-credential": "帳號或密碼錯誤。",
    "auth/wrong-password": "帳號或密碼錯誤。",
    "auth/user-not-found": "帳號或密碼錯誤。",
    "auth/user-disabled": "這個帳號已被停用。",
    "auth/email-already-in-use": "這個電子郵件已經註冊過了，請直接登入。",
    "auth/weak-password": "密碼至少需要 6 個字元。",
    "auth/too-many-requests": "嘗試次數太多，請稍後再試。",
    "auth/network-request-failed": "網路連線失敗，請檢查網路。",
    "auth/operation-not-allowed": "Firebase 尚未啟用這種登入方式（Authentication → Sign-in method）。",
    "auth/unauthorized-domain": "這個網域尚未授權（Authentication → Settings → Authorized domains）。",
    "auth/popup-blocked": "彈出視窗被瀏覽器封鎖了，請允許後再試一次。",
    "auth/api-key-not-valid.-please-pass-a-valid-api-key.": "Firebase 設定不正確，請檢查 firebase-config.js。",
  };
  return messages[error.code] || `發生錯誤：${error.message}`;
}

// ===== 切換登入／註冊 =====
function setMode(register) {
  isRegister = register;
  hideMessage();
  confirmField.hidden = !register;
  confirmInput.required = register;
  passwordInput.autocomplete = register ? "new-password" : "current-password";
  submitText.textContent = register ? "註冊" : "登入";
  toggleMode.textContent = register ? "返回登入" : "註冊新帳號";
  footerQuestion.textContent = register ? "已經有帳號了？" : "還沒有帳號嗎？";
  toggleModeFooter.textContent = register ? "返回登入" : "立即註冊";
  document.title = `${register ? "註冊" : "登入"}｜個人課表`;
}

for (const link of [toggleMode, toggleModeFooter]) {
  link.addEventListener("click", (event) => {
    event.preventDefault();
    setMode(!isRegister);
  });
}

// 第一次登入或註冊時，在 Firestore 建立 users/{uid} 文件
async function saveUserProfile(user) {
  await setDoc(
    doc(db, "users", user.uid),
    {
      email: user.email,
      displayName: user.displayName || "",
      lastLoginAt: serverTimestamp(),
    },
    { merge: true },
  );
}

// 登入成功後：先存個人資料再進首頁
// 存檔失敗或超過 5 秒沒回應（例如網路不穩）也照樣進首頁，不擋住登入
async function finishSignIn(user) {
  try {
    await Promise.race([
      saveUserProfile(user),
      new Promise((_, reject) => setTimeout(() => reject(new Error("儲存個人資料逾時")), 5000)),
    ]);
  } catch (error) {
    console.error(error);
  }
  location.replace("home.html");
}

function setBusy(busy) {
  submitBtn.disabled = busy;
}

// ===== 登入／註冊 =====
form.addEventListener("submit", async (event) => {
  event.preventDefault();
  hideMessage();

  const email = emailInput.value.trim();
  const password = passwordInput.value;

  if (!email || !password) {
    showMessage("請輸入電子郵件和密碼。");
    return;
  }
  if (isRegister && password !== confirmInput.value) {
    showMessage("兩次輸入的密碼不一樣。");
    return;
  }

  setBusy(true);
  isSigningIn = true;
  try {
    const credential = isRegister
      ? await createUserWithEmailAndPassword(auth, email, password)
      : await signInWithEmailAndPassword(auth, email, password);
    await finishSignIn(credential.user);
  } catch (error) {
    isSigningIn = false;
    console.error(error);
    showMessage(errorText(error));
    setBusy(false);
  }
});

// ===== Google 登入 =====
document.getElementById("google-login").addEventListener("click", async (event) => {
  event.preventDefault();
  hideMessage();
  isSigningIn = true;
  try {
    const credential = await signInWithPopup(auth, new GoogleAuthProvider());
    await finishSignIn(credential.user);
  } catch (error) {
    isSigningIn = false;
    if (error.code === "auth/popup-closed-by-user" || error.code === "auth/cancelled-popup-request") {
      return; // 使用者自己關掉視窗，不算錯誤
    }
    console.error(error);
    showMessage(errorText(error));
  }
});

// ===== 忘記密碼 =====
document.getElementById("forgot-password").addEventListener("click", async (event) => {
  event.preventDefault();
  hideMessage();
  const email = emailInput.value.trim();
  if (!email) {
    showMessage("請先在上方輸入你的電子郵件，再按「忘記密碼」。");
    emailInput.focus();
    return;
  }
  try {
    await sendPasswordResetEmail(auth, email);
    showMessage(`如果 ${email} 有註冊過，重設密碼的信已經寄出，請到信箱查看。`, "success");
  } catch (error) {
    console.error(error);
    showMessage(errorText(error));
  }
});
