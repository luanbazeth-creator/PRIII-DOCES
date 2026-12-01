# PRII DOCES — Painel administrativo com Firebase

Este ZIP vem com DOIS sites prontos para configurar:

- **`loja/`**: seu site atual dos clientes, com FOTO MAIS TRANSPARENTE NO TOPO, SEIS BOTÕES ORIGINAIS, LOGO ABAIXO DOS BOTÕES, cardápio, estações, carrinho e envio do pedido por WhatsApp. O cardápio lê produtos e status em tempo real.
- **`painel/`**: site privado para a administradora editar nome, categoria, descrição, foto, preços, mostrar/ocultar, esgotar/repor e abrir/fechar a loja.
- **`firestore.rules`** e **`storage.rules`**: bloqueiam escritas de pessoas não autorizadas. É obrigatório publicar as regras antes de usar!

**Importante:** o sistema ainda NÃO está conectado à conta Firebase de ninguém. Você precisa criar/configurar seu próprio projeto, cadastro e URL. Não envie senhas para outras pessoas nem cole senhas em arquivos JavaScript.

## SUA VERSÃO ATUAL DA HOME FOI PRESERVADA

A página inicial usa a última versão que você aprovou: foto mais transparente em cima, **seis botões originais** e a **logo PRII DOCES embaixo**. Layout preparado para celular. Só a página `cardapio.html` passou a ler dados dinâmicos do Firestore.

## 1. Criar o Firebase

1. Acesse <https://console.firebase.google.com/> e clique em **Adicionar projeto**. Dê um nome (ex.: `prii-doces`).
2. No projeto, adicione um **Aplicativo Web** (`</>`). Anote o objeto `firebaseConfig` que contém `apiKey`, `authDomain`, `projectId`, `storageBucket`, `messagingSenderId`, `appId`.
3. Ative **Build → Authentication → Sign-in method → Email/Password**.
4. Em **Authentication → Users → Add user**, crie um usuário para a dona, com e-mail dela e uma senha FORTE que só ela conhece.
5. Copie o **UID** do usuário (identificador na lista de usuários). Não é o e-mail, nem a senha.
6. Ative **Build → Firestore Database** (edição Standard, modo production/produção). Escolha uma região próxima e adequada ao projeto. Não use regras abertas de teste em produção.

## 2. Preencher os dados que faltam (3 arquivos)

Abra estes arquivos no Visual Studio Code:

- `loja/js/firebase-config.js`
- `painel/js/firebase-config.js`
- `firestore.rules`

Nos **dois** `firebase-config.js`, troque todos os valores `COLE_...` pelos dados da configuração Web do Firebase. Eles devem conter EXATAMENTE o mesmo projeto. Troque `COLE_UID_DA_DONA` pelo UID do usuário criado, nos **dois arquivos**.

No arquivo **`firestore.rules`**, troque a expressão `'COLE_UID_DA_DONA'` pelo mesmo UID **mantendo as aspas**. Exemplo fictício: `request.auth.uid == 'ABC123uidExemplo'`.

### Fotos novas e Firebase Storage (opcional)

O painel permite usar um **endereço de imagem (URL)**, sem usar Firebase Storage; as imagens que já vieram no ZIP funcionam sem mudar nada.

Para enviar uma foto pelo seletor de arquivos do painel, é necessário ativar **Firebase Storage**, configurar `storageBucket` e publicar `storage.rules`. **O Firebase Storage exige o plano Blaze (com faturamento habilitado)**; uso pode gerar cobranças. Consulte os preços e configure alertas de orçamento no Google Cloud. Se preferir evitar faturamento, não use o campo de upload: use a URL HTTPS de imagem já hospedada.

Em `storage.rules`, substitua `'COLE_UID_DA_DONA'` pelo mesmo UID. O limite de envio está configurado em 5 MB por imagem e só aceita JPG, PNG, WebP e GIF. O arquivo é público para leitura, mas apenas o UID autorizado consegue criar ou excluir.

## 3. Publicar regras seguras (obrigatório)

**Opção A — Firebase Console:** no Firestore, abra a aba **Rules** e substitua pelo conteúdo de `firestore.rules` já configurado. Clique em **Publish**. Se habilitou Storage, faça o mesmo em Storage → Rules com `storage.rules`.

**Opção B — Terminal (Firebase CLI):** veja o passo 5. Com os destinos configurados, rode:

```bash
firebase deploy --only firestore:rules
# rode somente se tiver habilitado Storage:
firebase deploy --only storage
```

**Não coloque `allow read, write: if true` em produção!** O endereço do painel não substitui as regras de segurança.

## 4. Importar seus produtos

**ATENÇÃO:** a lista de produtos não aparecerá no cardápio público até que você configure o Firebase e importe seus dados. Quando as chaves estiverem preenchidas, o cardápio será sincronizado somente com o Firestore.

Entre no site `painel/` usando o e-mail e senha que criou no Firebase Authentication. Quando o banco estiver vazio, aparecerá o botão **Importar 15 produtos**. Clique nele **uma única vez**.

Os produtos importados são os 15 que vieram do cardápio anterior, com os nomes, preços, caminhos de foto e a configuração de mostrar/ocultar o título. O painel importa a loja inicialmente como **fechada** para você poder conferir tudo.

Revise nomes e preços e clique em **Abrir loja**. A partir daí, a página dos clientes usa **somente** os dados do Firestore. Alterações aparecerão automaticamente sem publicar novamente os arquivos do site.

- **Esgotar:** mantém o produto visível com etiqueta **Esgotado** e impede adição ao carrinho.
- **Ocultar:** remove o produto da vitrine sem excluir do banco.
- **Excluir:** apaga permanentemente o cadastro. Fotos enviadas ao Storage não são excluídas automaticamente; você pode removê-las em Storage → Files.
- **Fechar loja:** mostra **Fechado agora**, desabilita adicionar produtos e bloqueia pedidos via carrinho/WhatsApp. O cardápio continua visível.

## 5. Publicar DOIS sites separados pelo Firebase Hosting

Instale Node.js (se não tiver) e use o terminal dentro da pasta que contém `firebase.json`:

```bash
npm install -g firebase-tools
firebase login
firebase use --add
```

Selecione o projeto que criou. Crie dois nomes exclusivos de site (troque os exemplos abaixo por nomes disponíveis):

```bash
firebase hosting:sites:create prii-doces-loja-EXEMPLO
firebase hosting:sites:create prii-doces-painel-EXEMPLO
firebase target:apply hosting loja prii-doces-loja-EXEMPLO
firebase target:apply hosting painel prii-doces-painel-EXEMPLO
```

Se o Firebase já tiver criado um site padrão, você pode usá-lo como o site `loja`, sem tentar criar o mesmo ID novamente. Depois, publique:

```bash
firebase deploy --only firestore:rules,hosting
```

Se habilitou Storage, publique `storage.rules` pelo Console ou com `firebase deploy --only storage`.

**Exemplo de URLs:**
- Site de clientes: `https://prii-doces-loja-EXEMPLO.web.app`
- Painel da dona: `https://prii-doces-painel-EXEMPLO.web.app`

Esses links são apenas **exemplos**. O Firebase mostrará seus endereços reais após o deploy.

**Authorized domains:** em Authentication → Settings → Authorized domains, verifique se o domínio onde o painel está hospedado está autorizado. Para testar localmente, adicione `localhost` se necessário.

## 6. Se preferir manter o GitHub Pages como loja

Você também pode publicar somente a pasta `loja/` no GitHub Pages do site atual e publicar apenas `painel/` no Firebase Hosting. Os dois continuarão usando o mesmo Firestore. Para funcionar no GitHub Pages, os arquivos da pasta `loja/` devem ficar dentro da pasta configurada para publicação do repositório, preservando as subpastas `js/`, `assets/` e `css/`.

## 7. Teste local

Com Python instalado, abra o terminal na pasta extraída e execute:

```bash
python -m http.server 8080
```

Acesse:
- Cliente: <http://localhost:8080/loja/cardapio.html>
- Painel: <http://localhost:8080/painel/>

Não abra os arquivos diretamente via `file://`, pois os módulos JavaScript e algumas APIs do navegador precisam de um servidor HTTP. O Firebase também exige acesso à internet para autenticar e sincronizar.

## 8. Organização do banco

```text
Firestore
  products/
    9: {name:'Açaí',category:'Sobremesas',price:12,active:true,soldOut:false,...}
    10: {...}
    ...
  settings/
    store: {open:false,updatedAt:timestamp}
```

Os `15` produtos iniciais são inseridos com IDs que já existiam no código antigo. Produtos novos recebem um ID automático.

## Observações de segurança e funcionamento

- **Não há senha fixa, senha no código, cadastro aberto de administradores, nem login de clientes.** Apenas o UID configurado pode alterar dados nas regras do Firestore e Storage.
- A configuração Web (`apiKey`) do Firebase não é uma senha secreta. **As regras e o Firebase Authentication são a proteção.**
- O status da loja controla pedidos realizados pelo cardápio. Links diretos de WhatsApp/Instagram das outras páginas continuam disponíveis para consultas.
- Enquanto o Firestore estiver carregando ou falhar após a configuração, a finalização do pedido fica bloqueada para evitar valores antigos.
- O painel gerencia os **produtos do cardápio**. Páginas informativas de Estações e Artelato continuam iguais à versão anterior.
- O site **não registra nem processa pagamentos**: organiza o pedido e envia a mensagem ao WhatsApp da loja.
- Firebase e Hosting têm cotas/preços; acompanhe o uso do projeto e evite publicar regras abertas.

Links úteis:
- <https://firebase.google.com/docs/web/setup>
- <https://firebase.google.com/docs/firestore/security/get-started>
- <https://firebase.google.com/docs/hosting/multisites>
- <https://firebase.google.com/docs/storage/web/start>


## 9. Passo a passo resumido para publicar no GitHub Pages + painel separado

1. Preencha **as duas** cópias de `firebase-config.js` (`loja/js/` e `painel/js/`).
2. Em Firebase Authentication habilite e-mail/senha, crie a conta administradora e copie seu UID.
3. Coloque o UID em ambos arquivos `firebase-config.js`, em `firestore.rules` e, se for usar upload de foto, em `storage.rules`.
4. Em Firestore → Rules publique `firestore.rules`. **Não utilize regras com leitura e gravação liberadas para todos.**
5. Faça o upload do **conteúdo da pasta `loja/`** para o repositório GitHub Pages. O arquivo `index.html` deve ficar na raiz publicada, junto às pastas `assets`, `css` e `js`.
6. Publique a pasta `painel/` no Firebase Hosting (ver passo 5) ou em outro serviço de hospedagem HTTPS. O painel é separado do link público da loja.
7. Entre no painel e use o botão **Importar 15 produtos** uma única vez; confira os preços e abra a loja.
8. Teste com dois dispositivos: altere um preço no painel e confira a mudança no cardápio.

## E se não quiser contratar o Storage?

Para **editar preços, cadastrar produtos e marcar esgotado**, o Firestore é suficiente. Para **fotos novas**, use uma URL HTTPS pública de imagem. Para usar o botão **Enviar nova foto**, o Cloud Storage for Firebase exige plano Blaze (faturamento). Verifique as cobranças e limites oficiais antes de ativar.

## Onde personalizar

- Transparência da foto da home: `loja/css/index.css`, procure `opacity: 0.68` no bloco `.profile-cover img`.
- Foto da home: `loja/assets/perfil.jpg`.
- Logo da home: `loja/assets/logo-prii-doces.png`.
- Config Firebase: `loja/js/firebase-config.js` e `painel/js/firebase-config.js`.
- Preços e produtos depois de conectado: **somente no painel**, não edite o JavaScript.

## Atualização do checkout (30/11/2026)

- **Chave Pix da loja:** `64624140000113`. Ao selecionar Pix, o cliente vê a chave com botão de copiar. A mensagem do WhatsApp inclui a chave apenas quando o pagamento selecionado for Pix.
- **Frete fixo de entrega:** R$ 2,00 (antes R$ 3,00). O resumo, o total do pedido, a mensagem do WhatsApp e o cálculo do troco usam o novo valor.
- **Retirada no local:** R$ 0,00 de taxa. O cliente continua obrigado a escolher como receber o pedido.
- O site exibe a chave, **não processa pagamentos automaticamente**, nem valida recebimento.
- As configurações de Firebase, os produtos, a home e o painel administrativo não foram alterados.
- Depois de publicar, atualize o navegador para carregar os novos arquivos `cardapio.js` e `cardapio.css`.
