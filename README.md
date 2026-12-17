# Meteoro — Sistema de Ponto Eletrônico da Encautech Jr. Consultoria

Sistema de controle de ponto eletrônico e acompanhamento de horas desenvolvido pela **Encautech Jr. Consultoria**, empresa júnior vinculada aos cursos de **Engenharia de Computação** e **Engenharia de Controle e Automação** da **UFCI-MG (Universidade Federal de Ciência e Inovação de Minas Gerais)** — **Campus Leopoldina**.

---

## Sobre o Projeto

O **Meteoro** centraliza o registro e a gestão de presença, horas trabalhadas, metas semanais, férias, auditoria de logs e configurações administrativas da **Encautech Jr. Consultoria**, oferecendo áreas dedicadas para membros e administradores.

---

## Estrutura do Repositório

```text
Meteoro/
├── meteoro-front/      # Aplicação web em React + Vite (componentes .jsx, services e utils)
├── meteoro-back/       # API REST, agendamentos e regras de negócio em Node.js
├── bd.sql              # Script SQL de estrutura e dados do banco de dados
├── .gitignore
└── README.md
```

---

## Frontend (`meteoro-front`)

A aplicação frontend utiliza **React** com **Vite** (`vite.config.mjs`, com build configurado para `build/`) e é organizada em camadas para manter clareza e manutenibilidade:

```text
meteoro-front/
├── build/                      # Saída do build de produção
├── public/
│   └── favicon.ico             # Ícone da aplicação
├── src/
│   ├── components/
│   │   ├── admin/              # AuditoriaLogsSection.jsx, ConfiguracoesSection.jsx, HorasMetasFeriasSection.jsx, UsuariosSection.jsx
│   │   ├── login/              # ModoLoginForm.jsx, RecuperarSenhaForm.jsx
│   │   ├── pages/              # Admin.jsx, FormUsuario.jsx, Login.jsx, Presenca.jsx, Usuario.jsx
│   │   ├── presenca/           # DialogoMinimoPresenca.jsx, ListaMembrosPresentes.jsx
│   │   ├── usuario/            # CardResumoPonto.jsx, DialogoMinimoPonto.jsx
│   │   ├── CardHorasFeita.jsx
│   │   ├── CardPresenca.jsx
│   │   ├── FooterEncautech.jsx
│   │   ├── FormLogin.jsx
│   │   ├── HeaderEncautech.jsx
│   │   ├── Relogio.jsx
│   │   ├── Sidebar.css
│   │   └── Sidebar.jsx
│   ├── img/                    # Imagens e ativos visuais (ex.: Logo.png)
│   ├── services/               # adminService.js, api.js, authService.js, pontoUsuarioService.js, presencaService.js
│   ├── utils/                  # adminHelpers.js, authHelpers.js, pontoUsuarioHelpers.js, presencaHelpers.js
│   ├── App.css
│   ├── App.jsx
│   ├── App.test.jsx
│   ├── index.css
│   └── index.jsx
├── .gitignore
├── index.html
├── package.json
├── package-lock.json
├── README.md
└── vite.config.mjs
```

### Como Executar o Frontend Localmente

1. Acesse o diretório do frontend:

```bash
cd meteoro-front
```

2. Instale as dependências:

```bash
npm install
```

3. Inicie o servidor de desenvolvimento:

```bash
npm run dev
```

4. Gere o build de produção:

```bash
npm run build
```

---

## Backend (`meteoro-back`)

A API do sistema é estruturada em **Node.js**, separando configuração, rotas, tarefas agendadas e utilitários:

```text
meteoro-back/
├── src/
│   ├── config/
│   │   ├── db.js             # Configuração e conexão com o banco de dados
│   │   └── env.js            # Carregamento e validação de variáveis de ambiente
│   ├── jobs/
│   │   └── scheduler.js      # Rotinas automáticas e tarefas agendadas
│   ├── routes/
│   │   ├── adminRoutes.js    # Endpoints administrativos (usuários, metas, férias, locais, logs)
│   │   └── publicRoutes.js   # Endpoints públicos e de registro/consulta de ponto
│   └── utils/
│       ├── auth.js           # Autenticação e verificação de permissões
│       ├── formatters.js     # Formatação de datas, horários e respostas
│       └── weeklyHours.js    # Cálculo e apuração de horas semanais
├── .env                      # Variáveis de ambiente locais (não versionado)
├── .gitignore
├── package.json
├── package-lock.json
└── server.js                 # Ponto de entrada do servidor
```

### Como Executar o Backend Localmente

1. Acesse o diretório do backend:

```bash
cd meteoro-back
```

2. Instale as dependências:

```bash
npm install
```

3. Configure o arquivo `.env` na raiz de `meteoro-back` com as credenciais do banco de dados e variáveis de ambiente necessárias.

4. Inicie o servidor:

```bash
node server.js
```

---

## Banco de Dados (`bd.sql`)

O arquivo `bd.sql` na raiz do repositório reúne as definições de tabelas e estruturas necessárias para inicializar o banco de dados do **Meteoro**.

---

## Fluxo de Contribuição e Branches

* Crie uma branch a partir da branch principal (por exemplo, `git checkout -b feat/nome-da-feature`).
* Execute `npm run build` no frontend e valide as rotas e telas antes de commitar.
* Envie a branch para o repositório remoto e abra um Pull Request no GitHub (`projetos-encautech/Meteoro`) para revisão e merge.

---

## Direitos Autorais

Todos os direitos reservados à **Encautech Jr. Consultoria** — **UFCI-MG (Universidade Federal de Ciência e Inovação de Minas Gerais)**, Campus Leopoldina.