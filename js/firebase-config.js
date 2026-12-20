// Конфиг веб-приложения Firebase. Это не секрет: доступ ограничивают правила в firestore.rules.
export const firebaseConfig = {
  apiKey: 'AIzaSyBUcwFuxbDEtHcbb3mb5ZXlOOVW4jSiXvE',
  authDomain: 'ukradennaya-zvezda.firebaseapp.com',
  projectId: 'ukradennaya-zvezda',
  storageBucket: 'ukradennaya-zvezda.firebasestorage.app',
  messagingSenderId: '1053684324672',
  appId: '1:1053684324672:web:42163d80aab7af4b5102a5',
};

// UID ведущей (aki): только ей доступны Диспетчерская и запись в общий мир.
export const ADMIN_UID = 'GUIjHYNrt8Qf5g8rDCQr3UIwlZu2';
