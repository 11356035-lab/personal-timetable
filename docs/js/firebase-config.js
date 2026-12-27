// ===== Firebase 設定 =====
// 到 Firebase Console → 專案設定 → 一般 → 你的應用程式（網頁 </>）複製 firebaseConfig 貼到下面。
// 這些值是公開的（會出現在瀏覽器裡），不是密碼；資料安全靠 Firestore 安全規則（firestore.rules）保護。
import { initializeApp } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/13.2.0/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyCI2QpQwpeIXhIpMxvAdUmip_Au2kezUm8",
  authDomain: "personal-timetable-19f29.firebaseapp.com",
  projectId: "personal-timetable-19f29",
  storageBucket: "personal-timetable-19f29.firebasestorage.app",
  messagingSenderId: "1026383698996",
  appId: "1:1026383698996:web:274afe16efa8d247d6fe61",
};

// 還沒填設定時，頁面會顯示提醒
export const isConfigured = !firebaseConfig.apiKey.startsWith("YOUR_");

export const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);
