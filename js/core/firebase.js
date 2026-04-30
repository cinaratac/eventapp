import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getAuth, GoogleAuthProvider } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";

const firebaseConfig = {
  apiKey: "AIzaSyAtuvgWGNk3H37VxSvh-KMMhDszSJqVUa8",
  authDomain: "eventapp-604a5.firebaseapp.com",
  projectId: "eventapp-604a5",
  storageBucket: "eventapp-604a5.firebasestorage.app",
  messagingSenderId: "738082064551",
  appId: "1:738082064551:web:96b3d0367a838bc904b382",
  measurementId: "G-KDR4SDH4W2"
};

const app = initializeApp(firebaseConfig);
const auth = getAuth(app);
const db = getFirestore(app);

function createGoogleProvider() {
  const provider = new GoogleAuthProvider();
  provider.setCustomParameters({ prompt: "select_account" });
  return provider;
}

export { app, auth, db, createGoogleProvider };
