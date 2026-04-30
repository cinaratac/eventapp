// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyAtuvgWGNk3H37VxSvh-KMMhDszSJqVUa8",
  authDomain: "eventapp-604a5.firebaseapp.com",
  projectId: "eventapp-604a5",
  storageBucket: "eventapp-604a5.firebasestorage.app",
  messagingSenderId: "738082064551",
  appId: "1:738082064551:web:96b3d0367a838bc904b382",
  measurementId: "G-KDR4SDH4W2"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);