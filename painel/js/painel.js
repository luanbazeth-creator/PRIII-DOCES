/*
  PRII DOCES | PAINEL DA ADMINISTRADORA
  Login: Firebase Authentication (email/senha).
  Dados: Cloud Firestore; fotos novas opcionais: Cloud Storage (plano Blaze).
  IMPORTANTE: o frontend nao protege dados sozinho. Publique firestore.rules
  e storage.rules e configure o UID antes de liberar acesso ao painel.
*/
import { initializeApp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-app.js';
import { getAuth, onAuthStateChanged, signInWithEmailAndPassword, signOut } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-auth.js';
import { getFirestore, collection, doc, onSnapshot, setDoc, deleteDoc, getDocs, getDoc, writeBatch, serverTimestamp } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-firestore.js';
import { getStorage, ref, uploadBytes, getDownloadURL } from 'https://www.gstatic.com/firebasejs/13.4.0/firebase-storage.js';
import { SEED_PRODUCTS } from './seed-products.js';

const $ = id => document.getElementById(id);
const config = window.PRII_FIREBASE_CONFIG;
const ADMIN_UID = window.PRII_ADMIN_UID;
const configured = !!(config?.apiKey && !config.apiKey.startsWith('COLE_') &&
  config?.projectId && !config.projectId.startsWith('COLE_') &&
  ADMIN_UID && !ADMIN_UID.startsWith('COLE_'));
let auth, db, storage;
let products = [];
let storeOpen = false;
let storeLoaded = false;
let editId = null;
let busy = false;
let uploadPreviewUrl = '';
let unsubs = [];
let toastTimer = null;
let productsLoaded = false;

function escapeHtml(value) {
  return String(value ?? '').replace(/[&<>"']/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '"':'&quot;', "'":'&#39;'}[c]));
}
function safeImage(url) {
  const value = String(url || '').trim();
  if (/^assets\/[\w .()\-/%À-ÿ]+$/i.test(value)) return value;
  try {const parsed = new URL(value); if (['https:', 'http:'].includes(parsed.protocol)) return parsed.href;} catch (_) {}
  return '';
}
function formatMoney(n) {return Number(n).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});}
function parseMoney(raw) {
  const s = String(raw).trim().replace(/\s/g, '');
  if (!/^\d+(?:[,.]\d{1,2})?$/.test(s)) return NaN;
  return Number(s.replace(',', '.'));
}
function firebaseError(error) {
  const messages = {
    'auth/invalid-credential':'E-mail ou senha incorretos.',
    'auth/wrong-password':'E-mail ou senha incorretos.',
    'auth/user-not-found':'E-mail ou senha incorretos.',
    'auth/too-many-requests':'Muitas tentativas. Tente novamente mais tarde.',
    'auth/unauthorized-domain':'Este domínio não foi autorizado em Authentication > Settings.',
    'auth/network-request-failed':'Sem conexão com a internet. Tente novamente.',
    'permission-denied':'Sem permissão no Firestore. Confira o UID e as regras de segurança.',
    'storage/unauthorized':'Sem permissão para enviar esta foto. Confira as regras do Storage.',
    'storage/quota-exceeded':'Limite de armazenamento atingido.'
  };
  return messages[error?.code] || error?.message || 'Ocorreu um erro inesperado.';
}
function notify(message, isError=false) {
  const t = $('toast');
  t.textContent = message;
  t.hidden = false;
  t.style.background = isError ? '#a2364c' : '#50233b';
  clearTimeout(toastTimer);
  toastTimer = setTimeout(() => t.hidden = true, 5500);
}
function setBusy(isBusy) {
  busy = isBusy;
  $('saveProduct').disabled = isBusy;
  $('saveProduct').textContent = isBusy ? 'Salvando...' : 'Salvar produto';
  $('seedButton').disabled = isBusy;
  $('storeButton').disabled = isBusy || !storeLoaded;
}
function validateAuth() { return auth?.currentUser?.uid === ADMIN_UID; }
function stopListeners() {unsubs.forEach(f => f());unsubs=[];}

function showDashboard(user) {
  $('loginView').hidden = true;
  $('dashboard').hidden = false;
  $('logout').hidden = false;
  productsLoaded = false;
  $('productList').innerHTML = '<div class="empty-state">Carregando produtos...</div>';
  unsubs.push(onSnapshot(collection(db,'products'), snap => {
    productsLoaded = true;
    products = snap.docs.map(d => ({ ...d.data(), id:d.id }))
      .sort((a,b) => (Number(a.order)||0)-(Number(b.order)||0) || String(a.name).localeCompare(String(b.name),'pt-BR'));
    renderAll();
  }, error => {
    productsLoaded = false;
    $('productList').innerHTML = `<div class="empty-state">Falha ao buscar produtos. ${escapeHtml(firebaseError(error))}</div>`;
    notify(firebaseError(error),true);
  }));
  unsubs.push(onSnapshot(doc(db,'settings','store'), snap => {
    storeOpen = snap.exists() && snap.data().open === true;
    storeLoaded = true;
    renderStore();
  }, error => {storeLoaded = false;renderStore();notify(firebaseError(error),true);}));
}
function renderStore() {
  $('storeTitle').textContent = !storeLoaded ? 'Indisponível' : storeOpen ? 'Loja aberta' : 'Loja fechada';
  $('storeSubtitle').textContent = !storeLoaded
    ? 'Não foi possível verificar o funcionamento.'
    : storeOpen ? 'Clientes podem fazer pedidos pelo cardápio.' : 'Pedidos bloqueados no cardápio. Os produtos seguem visíveis.';
  $('storeButton').textContent = !storeLoaded ? 'Carregando...' : storeOpen ? 'Fechar loja' : 'Abrir loja';
  $('storeButton').disabled = busy || !storeLoaded;
}
function renderAll() {
  $('totalProducts').textContent = products.length;
  $('availableProducts').textContent = products.filter(p => p.active !== false && p.soldOut !== true).length;
  $('soldoutProducts').textContent = products.filter(p => p.soldOut === true).length;
  $('hiddenProducts').textContent = products.filter(p => p.active === false).length;
  $('seedBlock').hidden = !productsLoaded || products.length !== 0;
  const current = $('categoryFilter').value;
  const categories = [...new Set(products.map(p => String(p.category || 'Outros')))].sort((a,b)=>a.localeCompare(b,'pt-BR'));
  $('categoryFilter').innerHTML = '<option value="">Todas as categorias</option>' +
    categories.map(cat => `<option value="${escapeHtml(cat)}">${escapeHtml(cat)}</option>`).join('');
  $('categoryFilter').value = categories.includes(current) ? current : '';
  $('categorySuggestions').innerHTML = categories.map(cat => `<option value="${escapeHtml(cat)}"></option>`).join('');
  renderProducts();
}
function renderProducts() {
  if (!productsLoaded) return;
  const q = $('search').value.toLowerCase().trim();
  const category = $('categoryFilter').value;
  const status = $('availabilityFilter').value;
  const filtered = products.filter(p => {
    const matchesSearch = `${p.name || ''} ${p.category || ''} ${p.description || ''}`.toLowerCase().includes(q);
    const matchesStatus = !status || (status==='hidden' ? p.active===false
      : status==='soldout' ? p.soldOut===true : p.active!==false && p.soldOut!==true);
    return matchesSearch && (!category || p.category===category) && matchesStatus;
  });
  const list = $('productList');
  if (!filtered.length) {list.innerHTML='<div class="empty-state">Nenhum produto encontrado com esses filtros. ♡</div>';return;}
  list.innerHTML = filtered.map(p => {
    const img = safeImage(p.image);
    return `<article class="product-row" data-id="${escapeHtml(p.id)}">
      <div class="product-thumb">${img ? `<img src="${escapeHtml(img)}" alt="" loading="lazy">` : '🍓'}</div>
      <div class="product-details"><h3>${escapeHtml(p.name || 'Produto sem nome')}</h3>
        <p>${escapeHtml(p.description || 'Sem descrição')}</p>
        <div class="product-meta"><span class="pill">${escapeHtml(p.category || 'Outros')}</span>
          ${p.soldOut ? '<span class="pill pill-soldout">Esgotado</span>':''}
          ${p.active===false ? '<span class="pill pill-hidden">Oculto</span>':''}
        </div></div>
      <div class="price"><strong>${formatMoney(p.price || 0)}</strong><div class="row-actions">
        <button class="mini-btn" type="button" data-action="edit" data-id="${escapeHtml(p.id)}">Editar</button>
        <button class="mini-btn ${p.soldOut ? 'mini-btn-active':''}" type="button" data-action="soldout" data-id="${escapeHtml(p.id)}">${p.soldOut ? 'Repor' : 'Esgotar'}</button>
        <button class="mini-btn" type="button" data-action="visible" data-id="${escapeHtml(p.id)}">${p.active===false ? 'Mostrar' : 'Ocultar'}</button>
        <button class="mini-btn mini-btn-danger" type="button" data-action="delete" data-id="${escapeHtml(p.id)}">Excluir</button>
      </div></div>
    </article>`;
  }).join('');
}
function updatePreview(url) {
  const area = $('imagePreview');
  const image = (url === uploadPreviewUrl && String(url).startsWith('blob:')) ? url : safeImage(url);
  area.innerHTML = image ? `<img src="${escapeHtml(image)}" alt="Prévia da foto">` : '<span>🍓</span>';
}
function clearFilePreview() {
  if (uploadPreviewUrl) URL.revokeObjectURL(uploadPreviewUrl);
  uploadPreviewUrl = '';
}
function openEditor(id=null) {
  const item = products.find(p => p.id===id);
  editId = item?.id || null;
  $('productForm').reset();
  $('productActive').checked = item?.active !== false;
  $('productSoldout').checked = item?.soldOut === true;
  $('productShowName').checked = item?.showName !== false;
  $('productName').value = item?.name || '';
  $('productDescription').value = item?.description || '';
  $('productCategory').value = item?.category || 'Sobremesas';
  $('productPrice').value = item ? Number(item.price || 0).toFixed(2).replace('.',',') : '';
  $('productImage').value = item?.image || '';
  $('modalTitle').textContent = item ? 'Editar produto' : 'Novo produto';
  clearFilePreview();updatePreview(item?.image);
  $('productModal').hidden = false;
  document.body.style.overflow = 'hidden';
  $('productName').focus();
}
function closeEditor() {
  if (busy) return;
  $('productModal').hidden = true;
  document.body.style.overflow = '';
  clearFilePreview();
}
async function uploadFile(file) {
  if (!['image/png','image/jpeg','image/webp','image/gif'].includes(file.type)) throw new Error('Formato inválido. Envie JPG, PNG, WebP ou GIF.');
  if (file.size > 5*1024*1024) throw new Error('A foto deve ter no máximo 5 MB.');
  if (!config.storageBucket || config.storageBucket.startsWith('COLE_')) throw new Error('Configure o storageBucket para enviar imagens.');
  if (!storage) storage = getStorage();
  const ext = ({'image/png':'png','image/jpeg':'jpg','image/webp':'webp','image/gif':'gif'})[file.type];
  const imgRef = ref(storage, `product-images/${crypto.randomUUID()}.${ext}`);
  await uploadBytes(imgRef,file,{contentType:file.type});
  return getDownloadURL(imgRef);
}
async function saveProduct(event) {
  event.preventDefault();
  if (!validateAuth() || busy) return;
  const name=$('productName').value.trim(), category=$('productCategory').value.trim();
  const price=parseMoney($('productPrice').value);
  if (!name || !category || !Number.isFinite(price) || price<0 || price>100000) {
    notify('Confira nome, categoria e preço. Exemplo de valor: 12,00.',true);return;
  }
  let image=$('productImage').value.trim();
  if (image && !safeImage(image)) {notify('A imagem deve ser um link http(s) ou começar com assets/.',true);return;}
  try {
    setBusy(true);
    if ($('productFile').files[0]) image=await uploadFile($('productFile').files[0]);
    const id=editId || doc(collection(db,'products')).id;
    const previous=products.find(p=>p.id===id);
    await setDoc(doc(db,'products',id), {
      name,category,price,description:$('productDescription').value.trim(),image,
      active:$('productActive').checked, soldOut:$('productSoldout').checked,
      showName:$('productShowName').checked,
      order: Number(previous?.order) || Date.now(),
      updatedAt:serverTimestamp()
    });
    setBusy(false);closeEditor();notify('Produto salvo e enviado para o cardápio! ♡');
  } catch(error) {console.error(error);notify(firebaseError(error),true);setBusy(false);}
}
async function toggleStore() {
  if (!validateAuth() || busy || !storeLoaded) return;
  const newStatus=!storeOpen;
  try {
    setBusy(true);
    await setDoc(doc(db,'settings','store'), {open:newStatus,updatedAt:serverTimestamp()});
    notify(newStatus ? 'Loja aberta para pedidos!' : 'Loja fechada para pedidos.');
  } catch(error){notify(firebaseError(error),true);} finally {setBusy(false);}
}
async function productAction(event) {
  const button=event.target.closest('button[data-action][data-id]');
  if (!button || !validateAuth() || busy) return;
  const id=button.dataset.id;
  const item=products.find(p=>p.id===id);
  if (!item) return;
  const action=button.dataset.action;
  if (action==='edit') {openEditor(id);return;}
  if (action==='delete' && !confirm(`Excluir "${item.name}" do cardápio? Esta ação não pode ser desfeita.`)) return;
  try {
    button.disabled=true;
    if (action==='delete') await deleteDoc(doc(db,'products',id));
    else await setDoc(doc(db,'products',id),{
      ...Object.fromEntries(['name','category','price','description','image','active','soldOut','showName','order'].map(k=>[k,item[k]])),
      active:action==='visible' ? item.active===false : item.active!==false,
      soldOut:action==='soldout' ? !item.soldOut : item.soldOut===true,
      description:String(item.description||''),image:String(item.image||''),
      name:String(item.name||''),category:String(item.category||'Outros'),
      price:Number(item.price)||0,showName:item.showName!==false,order:Number(item.order)||0,
      updatedAt:serverTimestamp()
    });
    notify(action==='delete' ? 'Produto excluído.' : 'Disponibilidade atualizada!');
  } catch(error){notify(firebaseError(error),true);button.disabled=false;}
}
async function seedProducts() {
  if (!validateAuth() || busy || !productsLoaded) return;
  if (!confirm('Importar os 15 produtos da versão anterior? Faça isso somente uma vez. A loja começará fechada.')) return;
  try {
    setBusy(true);
    // Revalida com o servidor, evitando duplicação caso outra aba tenha importado.
    const existing = await getDocs(collection(db,'products'));
    if (!existing.empty) throw new Error('O banco já contém produtos. A importação foi cancelada para evitar substituir itens.');
    const storeDoc=await getDoc(doc(db,'settings','store'));
    const batch=writeBatch(db);
    for(const p of SEED_PRODUCTS) {
      const {id,...data}=p;
      batch.set(doc(db,'products',id),{...data,updatedAt:serverTimestamp()});
    }
    if (!storeDoc.exists()) batch.set(doc(db,'settings','store'),{open:false,updatedAt:serverTimestamp()});
    await batch.commit();
    notify('15 produtos importados! Revise os valores e depois abra a loja.');
  } catch(error){console.error(error);notify(firebaseError(error),true);} finally {setBusy(false);}
}

$('loginForm').addEventListener('submit', async event => {
  event.preventDefault();
  if (!configured) { $('loginMessage').textContent='Configure o Firebase antes de entrar.';return; }
  const button=$('loginButton');button.disabled=true;button.textContent='Entrando...';
  $('loginMessage').textContent='';
  try { await signInWithEmailAndPassword(auth,$('email').value.trim(),$('password').value); }
  catch(error) {$('loginMessage').textContent=firebaseError(error);}
  finally {button.disabled=false;button.textContent='Entrar no painel →';}
});
$('logout').addEventListener('click',()=>signOut(auth));
$('storeButton').addEventListener('click',toggleStore);
$('seedButton').addEventListener('click',seedProducts);
$('addProduct').addEventListener('click',()=>openEditor());
$('search').addEventListener('input',renderProducts);
$('categoryFilter').addEventListener('change',renderProducts);
$('availabilityFilter').addEventListener('change',renderProducts);
$('productList').addEventListener('click',productAction);
$('productForm').addEventListener('submit',saveProduct);
$('closeModal').addEventListener('click',closeEditor);
$('cancelProduct').addEventListener('click',closeEditor);
$('productModal').addEventListener('click',e=>{if(e.target===$('productModal'))closeEditor();});
document.addEventListener('keydown',e=>{if(e.key==='Escape'&&!$('productModal').hidden)closeEditor();});
$('productImage').addEventListener('input',()=>{if(!$('productFile').files.length)updatePreview($('productImage').value);});
$('productFile').addEventListener('change',()=>{
  clearFilePreview();const file=$('productFile').files[0];
  if (file) {uploadPreviewUrl=URL.createObjectURL(file);updatePreview(uploadPreviewUrl);} else updatePreview($('productImage').value);
});

if (!configured) {
  $('configAlert').hidden=false;
  $('loginButton').disabled=true;
  $('loginMessage').textContent='Preencha a configuração Firebase e o UID da administradora.';
} else {
  try {
    const app=initializeApp(config);
    auth=getAuth(app);db=getFirestore(app);
    onAuthStateChanged(auth,async user=>{
      stopListeners();
      if (!user) {
        $('dashboard').hidden=true;$('loginView').hidden=false;$('logout').hidden=true;
        $('password').value='';
        return;
      }
      if (user.uid!==ADMIN_UID) {
        await signOut(auth);
        $('loginMessage').textContent='Conta não autorizada. Confira o UID nas configurações e nas regras do Firebase.';
        return;
      }
      showDashboard(user);
    },error=>{$('loginMessage').textContent=firebaseError(error);});
  } catch(error){
    $('loginMessage').textContent='Configuração inválida: '+firebaseError(error);
  }
}
