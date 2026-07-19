import { initializeApp } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-app.js";
import { getFirestore } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-firestore.js";
import { getAuth } from "https://www.gstatic.com/firebasejs/10.12.2/firebase-auth.js";

// INSTRUÇÕES:
// 1. Crie um projeto no Firebase e copie as suas chaves.
// 2. Cole as suas chaves aqui no lugar das strings vazias.
// 3. Renomeie este arquivo de 'firebase.example.js' para 'firebase.js'.

const firebaseConfig = {
  apiKey: "SUA_API_KEY_AQUI",
  authDomain: "SEU_AUTH_DOMAIN_AQUI",
  projectId: "SEU_PROJECT_ID_AQUI",
  storageBucket: "SEU_STORAGE_BUCKET_AQUI",
  messagingSenderId: "SEU_MESSAGING_SENDER_ID_AQUI",
  appId: "SEU_APP_ID_AQUI"
};

const app = initializeApp(firebaseConfig);
const db = getFirestore(app);
const auth = getAuth(app);

const cloudinaryConfig = {
  cloudName: "SEU_CLOUD_NAME_AQUI",
  uploadPreset: "SEU_UPLOAD_PRESET_AQUI"
};

export { app, db, auth, cloudinaryConfig };
