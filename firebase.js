// Import the functions you need from the SDKs you need
import { initializeApp } from "firebase/app";
import { getMessaging, getToken, onMessage} from "firebase/messaging"
// TODO: Add SDKs for Firebase products that you want to use
// https://firebase.google.com/docs/web/setup#available-libraries

// Your web app's Firebase configuration
const firebaseConfig = {
  apiKey: "AIzaSyCgZUir_LmrnxvjNmil_jCxuxurk48qjhw",
  authDomain: "jornada-milhas-aa9e4.firebaseapp.com",
  projectId: "jornada-milhas-aa9e4",
  storageBucket: "jornada-milhas-aa9e4.firebasestorage.app",
  messagingSenderId: "807075313927",
  appId: "1:807075313927:web:63eee53e9c61460c6a2da2"
};

// Initialize Firebase
//const app = initializeApp(firebaseConfig);
//const messaging = getMessaging()
initializeApp(firebaseConfig);
const messaging = getMessaging()

export const requestToken = async () => {
  try{
    const currentToken = await getToken(messaging,{
      vapidKey:'BF4erU2SyDdRSLrKUjfjfD2Z2mz3mnCyCBZJC9jfbqVI5Wqr9dIciYiJzg3BOGOnEglQkLg3xnQkiA21uQDMzu8'
    })
    if(currentToken){
      console.log(currentToken)
    } else {
      console.log('Nehum token recebido')
    }
  } catch (err){
    console.log(err)
  }
}

export const onMessageListener = () => 
  new Promise((resolve) => {
    onMessage(messaging, (payload) =>{
      console.log("Notificação em primeiro plano - Payload", payload.notification);
      const notificationTitle = payload.notification.title;
      const notificationOptions = {
        body: payload.notification.body,
      };
      new Notification(notificationTitle, notificationOptions);
      //self.registration.showNotification(notificationTitle, notificationOptions);
      resolve(payload);
    })
  }
)
