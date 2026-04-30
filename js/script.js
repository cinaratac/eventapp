import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, signInWithPopup, signInWithRedirect, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore, doc, setDoc, serverTimestamp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

// Firebase config
const firebaseConfig = {
  apiKey: "AIzaSyAtuvgWGNk3H37VxSvh-KMMhDszSJqVUa8",
  authDomain: "eventapp-604a5.firebaseapp.com",
  projectId: "eventapp-604a5",
  storageBucket: "eventapp-604a5.firebasestorage.app",
  messagingSenderId: "738082064551",
  appId: "1:738082064551:web:96b3d0367a838bc904b382",
  measurementId: "G-KDR4SDH4W2"
};

// Firebase baslat
const app = initializeApp(firebaseConfig);

// Auth ve database olustur
const auth = getAuth(app);
const db = getFirestore(app);

const events = [
  {
    title: "AI Summit",
    date: "12 Mayis 2026",
    image: "images/event1.jpg"
  },
  {
    title: "Startup Meetup",
    date: "20 Mayis 2026",
    image: "images/event2.jpg"
  },
  {
    title: "Tech Conference",
    date: "30 Mayis 2026",
    image: "images/event3.jpg"
  }
];

const container = document.querySelector(".event-container");

if (container) {
  events.forEach((event) => {
    const card = document.createElement("div");

    card.classList.add("event-card");

    card.innerHTML = `
      <img src="${event.image}">
      <h3>${event.title}</h3>
      <p>${event.date}</p>
      <button>Detay</button>
    `;

    container.appendChild(card);
  });
}

const loginModal = document.getElementById("loginModal");
const open1 = document.getElementById("openLogin");
const open2 = document.getElementById("openLogin2");
const open3 = document.getElementById("openLogin3");
const close = document.getElementById("closeLogin");

if (open1 && loginModal) open1.onclick = () => (loginModal.style.display = "flex");
if (open2 && loginModal) open2.onclick = () => (loginModal.style.display = "flex");
if (open3 && loginModal) open3.onclick = () => (loginModal.style.display = "flex");
if (close && loginModal) close.onclick = () => (loginModal.style.display = "none");

const googleBtn = document.querySelector(".google-login");

function getFriendlyErrorMessage(error) {
  const code = error?.code || "unknown";

  if (code === "auth/unauthorized-domain") {
    return "Bu domain Firebase Auth icin yetkili degil. Firebase Console > Authentication > Settings > Authorized domains kismina mevcut domaininizi ekleyin.";
  }

  if (code === "auth/operation-not-allowed") {
    return "Google ile giris su anda aktif degil. Firebase Console > Authentication > Sign-in method > Google secenegini Enabled yapin.";
  }

  if (code === "auth/popup-blocked") {
    return "Tarayici popup'i engelledi. Popup izni verin ve tekrar deneyin.";
  }

  if (code === "permission-denied") {
    return "Firestore yazma izni yok. Firestore rules icinde giris yapan kullaniciya yazma izni verin.";
  }

  if (code === "failed-precondition") {
    return "Firestore henuz olusturulmamis olabilir. Firebase Console'dan Firestore Database'i olusturun.";
  }

  return `Hata olustu (${code}). Detay icin console'u kontrol edin.`;
}

async function saveUserToFirestore(user) {
  await setDoc(
    doc(db, "users", user.uid),
    {
      name: user.displayName || "",
      email: user.email || "",
      photo: user.photoURL || "",
      createdAt: serverTimestamp()
    },
    { merge: true }
  );
}

if (googleBtn) {
  googleBtn.addEventListener("click", async () => {
    const provider = new GoogleAuthProvider();

    try {
      const result = await signInWithPopup(auth, provider);
      const user = result.user;

      console.log("Giris yapan kullanici:", user);

      try {
        await saveUserToFirestore(user);
        alert("Giris basarili. Kullanici bilgisi veritabanina kaydedildi.");
      } catch (dbError) {
        console.error("Firestore kayit hatasi:", dbError);
        alert(getFriendlyErrorMessage(dbError));
      }
    } catch (authError) {
      // Popup engellenirse redirect fallback deneyelim.
      if (authError?.code === "auth/popup-blocked") {
        await signInWithRedirect(auth, provider);
        return;
      }

      console.error("Auth hatasi:", authError);
      alert(getFriendlyErrorMessage(authError));
    }
  });
}
