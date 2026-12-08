# 🚀 Deploy no Cloudflare Pages

Seu site é HTML/CSS/JS puro — não precisa de build. O Cloudflare Pages detecta automaticamente o `index.html` na raiz.

## Passo a passo

### 1. Crie um repositório no GitHub

1. Acesse [github.com](https://github.com) e faça login
2. Clique em **"New repository"**
3. Dê o nome: `repo-geek`
4. Marque como **Private** (apenas você e a namorada)
5. **Não** inicialize com README (já temos um)
6. Clique em "Create repository"

### 2. Suba os arquivos

No terminal, dentro da pasta `repo-geek`:

```bash
cd "C:\Users\alex\OneDrive\Documentos\Projeto Padrão\repo-geek"
git init
git add .
git commit -m "Primeiro commit do Repo Geek"
git branch -M main
git remote add origin https://github.com/SEU_USUARIO/repo-geek.git
git push -u origin main
```

*(Substitua `SEU_USUARIO` pelo seu usuário do GitHub)*

Ou simplesmente arraste os arquivos para o GitHub via interface web.

### 3. Conecte ao Cloudflare Pages

1. Acesse [dash.cloudflare.com](https://dash.cloudflare.com/) e faça login
2. No menu lateral, vá em **Workers & Pages**
3. Clique em **"Create application"** → **"Pages"**
4. Clique em **"Connect to Git"**
5. Escolha o repositório `repo-geek`
5. Clique em **"Begin setup"**
6. **Build settings:**
   - Framework preset: `None` (ou deixe em branco)
   - Build command: deixe em branco
   - Build output directory: deixe em branco (ou `/`)
7. Clique em **"Save and Deploy"**

Pronto! Seu site estará online em algo como:
`https://repo-geek.pages.dev`

---

## 🔑 Lembrete: Supabase ainda é necessário

O Cloudflare Pages hospeda apenas os arquivos do site. Para a sincronização entre você e a namorada em tempo real, continue usando o **Supabase**:

1. Acesse [supabase.com](https://supabase.com)
2. Crie um projeto
3. Rode o SQL de `sql/supabase-setup.sql`
4. Ative o Realtime na tabela `library`
5. Preencha `js/config.js` com sua `SB_URL` e `SB_KEY`

O free tier do Supabase é mais que suficiente para duas pessoas.

---

## 📝 Atualizações futuras

Sempre que quiser atualizar o site:

```bash
git add .
git commit -m "Atualização do Repo Geek"
git push
```

O Cloudflare Pages detecta o push e faz o redeploy automaticamente.

---

## 📁 Estrutura final

```
repo-geek/
├── index.html
├── wrangler.toml          ← configuração Cloudflare Pages
├── .gitignore             ← arquivos que não sobem para o Git
├── README.md
├── css/
│   └── style.css
├── js/
│   ├── config.js
│   └── script.js
└── sql/
    └── supabase-setup.sql
```

---

Pronto! Qualquer dúvida durante o deploy, é só chamar.