# LS VITAE — Assistente Inteligente de Recolocação & Super CV ATS

Extensão para Google Chrome desenvolvida em **React + TypeScript + Vite** que analisa a aderência real do candidato às vagas, gera currículos otimizados para filtros ATS (com carta de apresentação e exportação em PDF) e acompanha o histórico completo de processos seletivos com rastreamento automatizado no Gmail.

---

## Principais Funcionalidades

### 1. Captura Inteligente de Vagas
- **Captura da Aba Ativa:** Extrai automaticamente cargo, empresa, portal e descrição da vaga diretamente da página aberta no navegador (LinkedIn, Gupy, Indeed, Glassdoor, Vagas.com, entre outros).
- **Extração por Link (URL):** Permite carregar os dados de uma vaga informando apenas a URL, além de edição manual de todos os campos.

### 2. Triagem de Compatibilidade & Preferências
- Cruza o **Currículo Mestre** e as **Preferências Obrigatórias do Candidato** (modelo de trabalho, localidade, faixa salarial, cargos-alvo) com os requisitos da vaga.
- Gera um diagnóstico antes da candidatura contendo:
  - **Score de Compatibilidade (0% a 100%)** e nível de chance.
  - **Veredito estratégico:** `PROSSEGUIR`, `AVALIAR_RESSALVAS` ou `PULAR_VAGA`.
  - **Pontos fortes** a favor do perfil e **lacunas/conflitos** de requisitos.

### 3. Gerador de Super CV (ATS) & PDF Profissional
- Reescreve e estrutura o currículo destacando palavras-chave e experiências relevantes para a vaga específica sem inventar dados.
- Gera **Carta de Apresentação personalizada** pronta para copiar com um clique.
- **Exportação em PDF** com escolha de layout (`Executivo`, `Moderno` ou `Minimalista`) e opção de incluir ou ocultar a foto profissional antes da impressão.

### 4. Gestão de Candidaturas & Linha do Tempo via Gmail
- Registro de vagas enviadas com status (`Aguardando retorno`, `Em processo`, `Entrevista`, `Encerrada / Sem retorno`), score de match e link original.
- **Edição rápida do nome da empresa** diretamente no cartão da candidatura.
- **Checagem Automatizada no Gmail (`gmail.readonly`):** Busca comunicações da empresa, filtra alertas genéricos de portais e monta a **linha do tempo cronológica** do processo seletivo (da confirmação de inscrição até etapas de entrevista ou encerramento), atualizando o status automaticamente.

### 5. Backup Protegido em Pasta Local
- Além do armazenamento interno da extensão (`chrome.storage.local`), permite vincular um arquivo JSON em uma pasta local do computador via *File System Access API*, garantindo sincronização automática e restauração fácil do histórico.

---

## Stack Tecnológica

- **Frontend:** React 18, TypeScript, Vite
- **Ícones & UI:** Lucide React, CSS-in-JS responsivo para Side Panel do Chrome
- **Inteligência Artificial:** Google Gemini API (`aiOptimizer.ts`)
- **Integrações Chrome & Google:**
  - `chrome.sidePanel`, `chrome.tabs`, `chrome.scripting`, `chrome.storage`
  - `chrome.identity` + Gmail REST API (`gmailChecker.ts`)

---

## Estrutura do Projeto

```text
super-cv-extension/
├── public/
│   ├── icons/                  # Ícones da extensão (16, 48, 128px)
│   └── manifest.json           # Manifesto V3, permissões e configuração OAuth2
├── src/
│   ├── utils/
│   │   ├── aiOptimizer.ts          # Análise de compatibilidade e geração do Super CV
│   │   ├── applicationTracker.ts   # Persistência de candidaturas e backup local
│   │   ├── gmailChecker.ts         # Busca OAuth no Gmail e linha do tempo do processo
│   │   ├── jobScraper.ts           # Extração de dados da aba ativa e por URL
│   │   └── pdfPrinter.ts           # Renderização de templates e impressão em PDF
│   ├── App.tsx                 # Interface principal e navegação por abas
│   └── main.tsx                # Ponto de entrada React
├── package.json
└── vite.config.ts