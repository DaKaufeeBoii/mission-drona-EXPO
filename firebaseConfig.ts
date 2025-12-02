// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getAnalytics } from "firebase/analytics";

import { getDatabase, Database } from "firebase/database";
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
// For Firebase JS SDK v7.20.0 and later, measurementId is optional
const firebaseConfig = {
  apiKey: "AIzaSyCpBbjxD2-69M5zZl_5JZOPpT2uaxQgRYI",
  authDomain: "mission-drona.firebaseapp.com",
  databaseURL: "https://mission-drona-default-rtdb.firebaseio.com",
  projectId: "mission-drona",
  storageBucket: "mission-drona.firebasestorage.app",
  messagingSenderId: "54745068229",
  appId: "1:54745068229:web:19cd11359f232938eef6ac",
  measurementId: "G-XPBDTSZEXJ"
};

// Initialize Firebase
const app = initializeApp(firebaseConfig);
const analytics = getAnalytics(app);

const db: Database = getDatabase(app);

export { db };
