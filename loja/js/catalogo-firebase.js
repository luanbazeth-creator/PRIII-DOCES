/*
  PRII DOCES — Leitura publica em tempo real.
  Sem credenciais privadas: Firestore protege todas as gravacoes nas rules.
  Se nao foi configurado, o site permanece como demonstracao local.
*/
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getFirestore, collection, doc, onSnapshot } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';

const config = window.PRII_FIREBASE_CONFIG;
const enabled = config?.apiKey && !config.apiKey.startsWith('COLE_') &&
  config?.projectId && !config.projectId.startsWith('COLE_');

if (enabled) {
  try {
    const db = getFirestore(initializeApp(config));
    onSnapshot(collection(db, 'products'), snapshot => {
      window.PRII_RECEIVE_PRODUCTS(snapshot.docs.map(item => ({ ...item.data(), id: item.id })));
    }, error => {
      console.error('Falha ao ler os produtos:', error);
      window.PRII_RECEIVE_PRODUCTS([], 'Falha de conexão com o cardápio');
    });
    onSnapshot(doc(db, 'settings', 'store'), snapshot => {
      // Sem documento publicado, loja inicia FECHADA para evitar pedidos indevidos.
      window.PRII_RECEIVE_STORE(snapshot.exists() && snapshot.data().open === true);
    }, error => {
      console.error('Falha ao ler o status:', error);
      window.PRII_RECEIVE_STORE(false, 'Falha ao verificar o funcionamento');
    });
  } catch (error) {
    console.error('Firebase não inicializou:', error);
    window.PRII_RECEIVE_PRODUCTS([], 'Configuração inválida');
    window.PRII_RECEIVE_STORE(false, 'Configuração inválida');
  }
}
