export type ViabilityVerdict = 'PROSSEGUIR' | 'AVALIAR_RESSALVAS' | 'PULAR_VAGA';
export type ChanceLevel = 'Alta' | 'Moderada' | 'Baixa';

export interface JobCompatibilityReport {
  compatibilityScore: number; // 0 a 100
  chanceLevel: ChanceLevel;
  verdict: ViabilityVerdict;
  verdictLabel: string;
  recommendation: string; // Explicação direta se deve ou não prosseguir
  strengthsForJob: string[]; // Pontos do perfil que favorecem a vaga
  blockersOrGaps: string[]; // Requisitos exigidos, conflitos com preferências ou lacunas
}

export interface TailoredResumeResult {
  matchScore: number;
  summaryDiagnosis: string;
  matchedKeywords: string[];
  missingKeywords: string[];
  optimizedResume: {
    fullName: string;
    targetRole: string;
    contactInfo: string;
    professionalSummary: string;
    coreSkills: string[];
    experiences: {
      role: string;
      company: string;
      period: string;
      highlights: string[];
    }[];
    education: string[];
    certifications: string[];
  };
  coverLetter: string;
}

const GEMINI_ENDPOINT =
  'https://generativelanguage.googleapis.com/v1beta/models/gemini-3.5-flash-lite:generateContent';

async function callGeminiJson<T>(apiKey: string, prompt: string, temperature = 0.25): Promise<T> {
  const response = await fetch(`${GEMINI_ENDPOINT}?key=${encodeURIComponent(apiKey.trim())}`, {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      contents: [{ parts: [{ text: prompt }] }],
      generationConfig: {
        temperature,
        responseMimeType: 'application/json',
      },
    }),
  });

  if (!response.ok) {
    const errData = await response.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Erro na API Gemini (${response.status})`);
  }

  const data = await response.json();
  const rawText = data?.candidates?.[0]?.content?.parts?.[0]?.text;

  if (!rawText) {
    throw new Error('A IA não retornou uma resposta válida.');
  }

  return JSON.parse(rawText) as T;
}

function validateInputs(apiKey: string, masterResumeText: string) {
  if (!apiKey.trim()) {
    throw new Error('Configure sua chave de API do Gemini na aba Config primeiro.');
  }
  if (!masterResumeText.trim()) {
    throw new Error('Preencha seu Currículo Mestre na aba "Currículo" antes de analisar.');
  }
}

// ETAPA 1: Triagem rápida consultando Currículo Mestre + Preferências do candidato
export async function evaluateJobCompatibility(
  apiKey: string,
  masterResumeText: string,
  jobTitle: string,
  company: string,
  jobDescription: string,
  jobPreferencesText = ''
): Promise<JobCompatibilityReport> {
  validateInputs(apiKey, masterResumeText);

  const preferencesBlock = jobPreferencesText.trim()
    ? `PREFERÊNCIAS E CRITÉRIOS OBRIGATÓRIOS DO CANDIDATO:\n${jobPreferencesText.trim()}`
    : 'PREFERÊNCIAS DO CANDIDATO: Nenhuma preferência extra informada; baseie-se apenas no Currículo Mestre.';

  const prompt = `
Você é um consultor de carreira pragmático e especialista em recrutamento.
Sua função nesta etapa NÃO é reescrever currículo, e sim fazer uma TRIAGEM HONESTA E DIRETA para poupar o tempo do candidato.

Compare a VAGA com:
1. O CURRÍCULO MESTRE do candidato;
2. As PREFERÊNCIAS E CRITÉRIOS DO CANDIDATO (se a vaga contrariar preferências claras como modelo de trabalho, local, faixa salarial ou tipo de função, trate isso como ponto de atenção ou motivo para pular a vaga).

Responda:
1. Qual o percentual real de compatibilidade considerando perfil + preferências (0 a 100)?
2. Qual a chance realista do candidato avançar e aceitar a vaga ("Alta", "Moderada" ou "Baixa")?
3. Qual o veredito ("PROSSEGUIR", "AVALIAR_RESSALVAS" ou "PULAR_VAGA")?
   - Use "PROSSEGUIR" quando houver boa aderência ao currículo e alinhamento com as preferências.
   - Use "AVALIAR_RESSALVAS" quando houver aderência parcial ou pontos que precisam de confirmação.
   - Use "PULAR_VAGA" quando houver incompatibilidade técnica/experiência OU conflito direto com as preferências listadas pelo candidato.
4. Seja sincero, objetivo e sem floreios. Nunca invente informações que não estejam no currículo.
5. Responda EXCLUSIVAMENTE em Português do Brasil no formato JSON exato abaixo.

VAGA:
Cargo: ${jobTitle}
Empresa: ${company}
Descrição:
${jobDescription}

CURRÍCULO MESTRE:
${masterResumeText}

${preferencesBlock}

Retorne APENAS um JSON válido com esta estrutura exata:
{
  "compatibilityScore": 75,
  "chanceLevel": "Moderada",
  "verdict": "AVALIAR_RESSALVAS",
  "verdictLabel": "Vale considerar com ressalvas",
  "recommendation": "Parecer direto de 2 a 3 frases dizendo se vale a pena prosseguir ou poupar tempo e seguir para outra vaga.",
  "strengthsForJob": ["Ponto forte ou alinhamento com preferência 1", "Ponto forte 2"],
  "blockersOrGaps": ["Lacuna, conflito com preferência ou exigência crítica 1", "Ponto de atenção 2"]
}
`;

  return callGeminiJson<JobCompatibilityReport>(apiKey, prompt, 0.2);
}

// ETAPA 2: Geração do Super Currículo sob medida respeitando Currículo Mestre + Preferências
export async function optimizeResumeWithAI(
  apiKey: string,
  masterResumeText: string,
  jobTitle: string,
  company: string,
  jobDescription: string,
  jobPreferencesText = ''
): Promise<TailoredResumeResult> {
  validateInputs(apiKey, masterResumeText);

  const preferencesBlock = jobPreferencesText.trim()
    ? `PREFERÊNCIAS E FOCO DO CANDIDATO:\n${jobPreferencesText.trim()}`
    : 'PREFERÊNCIAS DO CANDIDATO: Nenhuma preferência adicional informada.';

  const prompt = `
Você é um Headhunter Sênior e Especialista em Sistemas ATS.
Sua missão é criar um CURRÍCULO SOB MEDIDA (curadoria estratégica) extraindo do CURRÍCULO MESTRE apenas as informações mais relevantes para conquistar a VAGA DE EMPREGO abaixo, respeitando as PREFERÊNCIAS DO CANDIDATO.

DIRETRIZES DE CURADORIA E ADEQUAÇÃO:
1. FILTRO DE RELEVÂNCIA: Selecione e destaque principalmente as experiências, competências e formações que têm conexão direta ou transferível com os requisitos da vaga e com o direcionamento desejado pelo candidato.
2. ADAPTAÇÃO SEMÂNTICA: Reescreva os tópicos de experiência (highlights) conectando as vivências reais do candidato às responsabilidades descritas na vaga. Use verbos de impacto, foco em eficiência, processos e resultados.
3. VERACIDADE ABSOLUTA (ZERO ALUCINAÇÃO): Jamais invente empresas, cargos, datas, diplomas ou ferramentas técnicas que não constem no Currículo Mestre.
4. PALAVRAS-CHAVE ATS: Incorpore de forma natural os termos exatos da vaga onde houver lastro real no perfil do candidato.
5. Idioma: Português do Brasil.

VAGA ALVO:
Cargo: ${jobTitle}
Empresa: ${company}
Descrição Completa:
${jobDescription}

CURRÍCULO MESTRE DO CANDIDATO:
${masterResumeText}

${preferencesBlock}

Retorne APENAS um JSON válido com esta estrutura exata:
{
  "matchScore": 88,
  "summaryDiagnosis": "Diagnóstico objetivo de 2 frases sobre a aderência e as adaptações estratégicas feitas.",
  "matchedKeywords": ["palavra1", "palavra2"],
  "missingKeywords": ["requisito faltante 1", "requisito faltante 2"],
  "optimizedResume": {
    "fullName": "Nome Completo do Candidato",
    "targetRole": "Título Profissional alinhado à Vaga",
    "contactInfo": "Cidade/UF | Telefone | E-mail | LinkedIn",
    "professionalSummary": "Resumo executivo de 3 a 4 linhas posicionando o candidato exatamente para os desafios desta vaga.",
    "coreSkills": ["Competência Chave 1", "Competência Chave 2"],
    "experiences": [
      {
        "role": "Cargo exercido",
        "company": "Nome da Empresa",
        "period": "Mês/Ano – Mês/Ano",
        "highlights": [
          "Tópico estratégico conectando a experiência real às exigências da vaga",
          "Segundo tópico de destaque com foco em resultado e processo"
        ]
      }
    ],
    "education": ["Formação Acadêmica"],
    "certifications": ["Certificações e cursos mais relevantes para a vaga"]
  },
  "coverLetter": "Carta de apresentação persuasiva e moderna em 3 parágrafos curtos, conectando a trajetória do candidato às dores da empresa."
}
`;

  return callGeminiJson<TailoredResumeResult>(apiKey, prompt, 0.25);
}