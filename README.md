# Repo Geek

Biblioteca digital privada e compartilhada por **ahee** (verde) e **mare** (roxo). Organize tudo o que assistem e jogam com modo de descoberta tipo Tinder (swipe em 4 direções), biblioteca separada por tipo e status, e perfis individuais com indicio compartilhado.

---

## 🎨 Design

- **Dark mode** cinematográfico (fundo quase preto, painéis cinza escuro)
- **Ahee = Verde** | **Mare = Roxo** (cores invertidas conforme pedido)
- Tipografia **Space Grotesk** — personalidade geek sem parecer dashboard corporativo
- Pôsteres como elemento central, não cards administrativos
- Badges direto nas capas — sem abrir o título para saber o status de cada pessoa
- Swipe com dicas visuais nas 4 direções (setas sempre visíveis no card)

---

## 📱 Telas

| Tela | O que faz |
|------|-----------|
| **Explorar** | Swipe tipo Tinder: títulos aparecem um por um. Arraste para **direita** (já assisti/joguei), **esquerda** (quero assistir/jogar), **cima** (em andamento) ou **baixo** (tô nem aí). Filtro por categoria e busca por nome. |
| **Biblioteca** | Grid de pôsteres **separado por tipo E status**: filmes já assisti, séries quero assistir, jogos tô nem aí, etc. Cada pôster mostra badges independentes de ahee e mare. |
| **Perfil** | Estatísticas pessoais + aviso quando o outro também assistiu algo (`mare também assistiu/jogou X`). Cada pôster mostra um círculo verde no canto com o status da outra pessoa. |
| **Adicionar** | Cadastro manual de título não encontrado no catálogo (capa, título, ano, gêneros, sinopse, status inicial para cada um). |
| **Detalhe** | Capa, sinopse, 👍/👎, seleção de status independente para cada pessoa, remoção. |

---

## 🧭 Como o swipe funciona

| Direção | Status | Cor |
|---------|--------|-----|
| ➡️ Direita | Já assisti / Já joguei | Verde |
| ⬅️ Esquerda | Quero assistir / Quero jogar | Roxo |
| ⬆️ Cima | Em andamento / Jogando | Verde escuro |
| ⬇️ Baixo | Tô nem aí | Vermelho |

Funciona com **arrastar (mouse ou toque)** e **setas do teclado** (→ ← ↑ ↓).

---

## 🚀 Como rodar localmente (localhost)

O site é HTML/CSS/JS puro. Não basta clicar duas vezes no `index.html` — precisa de um servidor local (por causa dos módulos ES e chamadas de API).

### Opção A: Node.js (recomendado)
```bash
cd "C:\Users\alex\OneDrive\Documentos\Projeto Padrão\repo-geek"
npx serve . -l 3000
```
Acesse: http://localhost:3000

### Opção B: Python (se tiver)
```bash
cd "C:\Users\alex\OneDrive\Documentos\Projeto Padrão\repo-geek"
python -m http.server 3000
```
Acesse: http://localhost:3000

### Opção C: VS Code
Instale a extensão **"Live Server"**, clique com o botão direito no `index.html` e escolha "Open with Live Server".

---

## ☁️ Deploy no Cloudflare Pages

1. Crie um repositório no GitHub e suba a pasta `repo-geek/`
2. Vá em [Cloudflare Pages](https://pages.cloudflare.com/)
3. Clique em "Create a project" → "Connect to Git"
4. Selecione o repositório do Repo Geek
5. Build settings: deixe em branco (não precisa de build, é HTML estático)
6. Clique em "Save and Deploy"

Seu site fica disponível em algo como `repo-geek.pages.dev`

---

## 🗄️ Supabase (banco + sincronização em tempo real)

O Supabase é opcional para testar — o app funciona offline com localStorage + catálogo built-in. Para sincronizar entre ahee e mare em tempo real:

1. Acesse [supabase.com](https://supabase.com), crie um projeto
2. Vá em **SQL Editor → New query**, cole o conteúdo de `sql/supabase-setup.sql` e clique em **Run**
3. Vá em **Database → Publications → supabase_realtime** e ative o toggle da tabela `library`
4. Vá em **Realtime → Settings** e confirme que o serviço está **Enabled**
5. Preencha `js/config.js` com sua `SB_URL` e `SB_KEY` (anon key pública — segura para expor no frontend por causa da RLS)

⚠️ **Segurança:** as chaves TMDB e RAWG estão expostas no frontend. Para uso pessoal entre vocês dois está tudo bem. Para produção, mova essas chamadas para uma função serverless.

---

## 📁 Estrutura

```
repo-geek/
├── index.html          # HTML principal (estrutura das telas)
├── README.md
├── css/
│   └── style.css       # Estilos (dark mode, identidade Ahee/Mare)
├── js/
│   ├── config.js       # Chaves de API e Supabase
│   └── script.js       # Lógica completa (swipe, biblioteca, perfil, Supabase)
├── sql/
│   └── supabase-setup.sql  # SQL para criar a tabela no Supabase
└── BUILTIN catálogo    # 30 títulos pré-carregados (filmes, séries, animes, jogos)
```

---

## 📌 Sobre as APIs

Nem todo catálogo das APIs aparece. O que acontece:
- **TMDB**: títulos em alta (trending) da semana + busca por nome
- **Jikan**: animes populares/top + busca por nome
- **RAWG**: jogos bem avaliados + busca por nome

Se um título não aparecer, use a busca ou cadastre manualmente em **+ Adicionar**.

---

Feito com ❤️ para ahee e mare."# REPO-GEEK" 
"# REPO-GEEK" 
