require('dotenv').config();
const express = require('express');
const path = require('path');

const app = express();
const port = process.env.PORT || 3000;

// Configuração do EJS
app.set('view engine', 'ejs');
app.set('views', path.join(__dirname, 'views'));

// Middleware para processar body JSON e Form
app.use(express.json());
app.use(express.urlencoded({ extended: true }));

// Middleware de Autenticação Básica
const basicAuth = (req, res, next) => {
  const authHeader = req.headers.authorization;

  if (!authHeader) {
    res.setHeader('WWW-Authenticate', 'Basic realm="Acesso Restrito"');
    return res.status(401).send('Autenticação necessária.');
  }

  const auth = Buffer.from(authHeader.split(' ')[1], 'base64').toString().split(':');
  const user = auth[0];
  const pass = auth[1];

  if (user === process.env.APP_USERNAME && pass === process.env.APP_PASSWORD) {
    return next();
  }

  res.setHeader('WWW-Authenticate', 'Basic realm="Acesso Restrito"');
  return res.status(401).send('Credenciais inválidas.');
};

// Aplicar autenticação básica em todas as rotas
app.use(basicAuth);

const CHATWOOT_API_URL = process.env.CHATWOOT_API_URL;
const PLATFORM_TOKEN = process.env.CHATWOOT_PLATFORM_TOKEN;

// Helper para chamadas Fetch
async function chatwootFetch(endpoint, options = {}) {
  const url = `${CHATWOOT_API_URL}${endpoint}`;
  const headers = {
    'api_access_token': PLATFORM_TOKEN,
    'Content-Type': 'application/json',
    ...options.headers
  };

  const response = await fetch(url, { ...options, headers });

  let data = {};
  const contentType = response.headers.get('content-type');
  if (contentType && contentType.includes('application/json')) {
    data = await response.json();
  }

  if (!response.ok) {
    throw { status: response.status, data };
  }

  return data;
}

// Rota principal (Formulário)
app.get('/', (req, res) => {
  res.render('index', { message: null });
});

// Rota POST /accounts
app.post('/accounts', async (req, res) => {
  const { username, email, password, company } = req.body;
  let userId = null;
  let accountId = null;

  try {
    // 1. Cadastrar o usuário
    console.log('Criando usuário...');
    const userData = await chatwootFetch('/platform/api/v1/users', {
      method: 'POST',
      body: JSON.stringify({
        name: username,
        display_name: username,
        email: email,
        password: password
      })
    });
    userId = userData.id;
    console.log(`Usuário criado com ID: ${userId}`);

    // 2. Cadastrar a conta
    try {
      console.log('Criando conta...');
      const accountData = await chatwootFetch('/platform/api/v1/accounts', {
        method: 'POST',
        body: JSON.stringify({
          name: company,
          locale: "pt_BR",
          suport_email: email,
          status: "active",
          limits: {}
        })
      });
      accountId = accountData.id;
      console.log(`Conta criada com ID: ${accountId}`);
    } catch (error) {
      console.error('Erro ao criar conta, iniciando rollback do usuário...');
      // Rollback usuário
      await chatwootFetch(`/platform/api/v1/users/${userId}`, { method: 'DELETE' });
      throw error;
    }

    // 3. Associar usuário à conta
    try {
      console.log('Associando usuário à conta...');
      await chatwootFetch(`/platform/api/v1/accounts/${accountId}/account_users`, {
        method: 'POST',
        body: JSON.stringify({
          user_id: userId,
          role: "administrator"
        })
      });
      console.log('Associação concluída com sucesso.');
    } catch (error) {
      console.error('Erro ao associar usuário, iniciando rollback total...');
      // Rollback conta
      await chatwootFetch(`/platform/api/v1/accounts/${accountId}`, { method: 'DELETE' });
      // Rollback usuário
      await chatwootFetch(`/platform/api/v1/users/${userId}`, { method: 'DELETE' });
      throw error;
    }

    res.render('index', {
      message: { type: 'success', text: 'Conta e usuário criados com sucesso!' }
    });

  } catch (error) {
    console.error('Erro no processo de cadastro:', error);

    // Tenta extrair a mensagem de erro da API do Chatwoot
    const apiErrorMessage = error.data?.message || error.data?.error;
    const displayMessage = apiErrorMessage || error.message || 'Falha no cadastro';

    res.render('index', {
      message: {
        type: 'error',
        text: `Erro: ${displayMessage}`
      }
    });
  }
});

app.listen(port, () => {
  console.log(`Servidor rodando em http://localhost:${port}`);
});
