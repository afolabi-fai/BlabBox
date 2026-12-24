// Import Firebase SDKs directly from CDN (no npm build step needed!)
import { initializeApp } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-app.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-auth.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/11.0.2/firebase-firestore.js";

// Your BlabBox Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCllwJKwiDhrK8NNCnAOlxntKKgGhdOda4",
  authDomain: "blabbox-80518.firebaseapp.com",
  projectId: "blabbox-80518",
  storageBucket: "blabbox-80518.firebasestorage.app",
  messagingSenderId: "328798793193",
  appId: "1:328798793193:web:ba937e97b4e3e0e8d2ef78"
};

// Initialize Firebase, Auth, and Firestore
const app = initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const db = getFirestore(app);