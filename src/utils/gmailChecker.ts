export interface ProcessTimelineEvent {
  date: string;
  stage:
    | 'Inscrição confirmada'
    | 'Em análise / Triagem'
    | 'Entrevista / Teste'
    | 'Proposta / Aprovação'
    | 'Processo encerrado'
    | 'Atualização da empresa';
  subject: string;
  from: string;
  snippet: string;
}

export interface GmailMatchResult {
  found: boolean;
  currentStage?: ProcessTimelineEvent['stage'];
  suggestedStatus?: 'Aguardando retorno' | 'Em processo' | 'Entrevista' | 'Finalizado';
  events?: ProcessTimelineEvent[];
  subject?: string;
  from?: string;
  date?: string;
  snippet?: string;
}

function fetchWithTimeout(url: string, init: RequestInit = {}, timeoutMs = 15000): Promise<Response> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);

  return fetch(url, { ...init, signal: controller.signal }).finally(() => {
    clearTimeout(timer);
  });
}

export function getGmailAuthToken(): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.identity?.getAuthToken) {
      reject(new Error('Autenticação Google disponível apenas dentro da extensão no Chrome.'));
      return;
    }

    chrome.identity.getAuthToken({ interactive: true }, (token) => {
      const lastErr = chrome.runtime.lastError?.message;
      if (lastErr) {
        reject(new Error(`Erro na autenticação Google: ${lastErr}`));
        return;
      }

      if (!token) {
        reject(new Error('A autenticação foi cancelada ou não retornou token de acesso.'));
        return;
      }

      resolve(token);
    });
  });
}

function isGenericJobAlert(subject: string, from: string, snippet: string): boolean {
  const text = `${subject} ${from} ${snippet}`.toLowerCase();
  const blockedPatterns = [
    'candidate-se agora',
    'vagas recomendadas',
    'alerta de vagas',
    'novas vagas para',
    'vagas que combinam com',
    'vagas para você',
    'vagas para voce',
    'uma ótima opção para você',
    'uma otima opcao para voce',
    'confira as vagas mais recentes',
    'dicas de entrevista',
    'está contratando em',
    'new jobs for you',
    'job alert',
    'jobs you might like',
    'jobalerts-noreply@linkedin.com',
  ];
  return blockedPatterns.some((pattern) => text.includes(pattern));
}

function classifyEmailStage(
  subject: string,
  snippet: string
): {
  stage: ProcessTimelineEvent['stage'];
  suggestedStatus: 'Aguardando retorno' | 'Em processo' | 'Entrevista' | 'Finalizado';
} {
  const text = `${subject} ${snippet}`.toLowerCase();

  if (
    text.includes('não avanç') ||
    text.includes('nao avanc') ||
    text.includes('agradecemos sua participação') ||
    text.includes('agradecemos o seu interesse') ||
    text.includes('outro perfil') ||
    text.includes('outros candidatos') ||
    text.includes('vaga foi encerrada') ||
    text.includes('processo encerrado') ||
    text.includes('não foi selecionado') ||
    text.includes('nao foi selecionado') ||
    text.includes('unfortunately') ||
    text.includes('not moving forward')
  ) {
    return { stage: 'Processo encerrado', suggestedStatus: 'Finalizado' };
  }

  if (
    text.includes('parabéns') ||
    text.includes('parabens') ||
    text.includes('aprovado') ||
    text.includes('proposta') ||
    text.includes('oferta') ||
    text.includes('boas-vindas') ||
    text.includes('documentação para admissão')
  ) {
    return { stage: 'Proposta / Aprovação', suggestedStatus: 'Finalizado' };
  }

  if (
    text.includes('entrevista') ||
    text.includes('bate-papo') ||
    text.includes('conversa com') ||
    text.includes('agendar') ||
    text.includes('agendamento') ||
    text.includes('dinâmica') ||
    text.includes('teste técnico') ||
    text.includes('teste prático') ||
    text.includes('case') ||
    text.includes('interview')
  ) {
    return { stage: 'Entrevista / Teste', suggestedStatus: 'Entrevista' };
  }

  if (
    text.includes('avançou') ||
    text.includes('avancou') ||
    text.includes('próxima etapa') ||
    text.includes('proxima etapa') ||
    text.includes('em análise') ||
    text.includes('em analise') ||
    text.includes('visualizou sua candidatura') ||
    text.includes('gostamos do seu perfil')
  ) {
    return { stage: 'Em análise / Triagem', suggestedStatus: 'Em processo' };
  }

  if (
    text.includes('recebemos sua candidatura') ||
    text.includes('inscrição confirmada') ||
    text.includes('inscricao confirmada') ||
    text.includes('candidatura enviada') ||
    text.includes('candidatura recebida') ||
    text.includes('obrigado por se candidatar') ||
    text.includes('sua candidatura') ||
    text.includes('application received') ||
    text.includes('thank you for applying')
  ) {
    return { stage: 'Inscrição confirmada', suggestedStatus: 'Aguardando retorno' };
  }

  return { stage: 'Atualização da empresa', suggestedStatus: 'Em processo' };
}

function formatShortDate(rawDate: string): string {
  if (!rawDate) return '';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate;
  return parsed.toLocaleDateString('pt-BR', {
    day: '2-digit',
    month: '2-digit',
    year: '2-digit',
  });
}

export async function checkGmailForCompanyResponse(
  company: string,
  jobTitle: string
): Promise<GmailMatchResult> {
  const token = await getGmailAuthToken();

  const cleanCompany = company.replace(/["()]/g, '').trim();
  const cleanTitle = jobTitle.split('-')[0].replace(/["()]/g, '').trim();

  const hasValidCompany =
    Boolean(cleanCompany) &&
    !cleanCompany.toLowerCase().includes('não identificada') &&
    !cleanCompany.toLowerCase().includes('não informada');

  const hasValidTitle =
    Boolean(cleanTitle) && !cleanTitle.toLowerCase().includes('não identificado');

  const excludeAlerts =
    '-"candidate-se agora" -"vagas recomendadas" -"alerta de vagas" -"vagas para você" -"uma ótima opção para você" -"está contratando em" -"new jobs" -"job alert"';

  const lowerCompany = cleanCompany.toLowerCase();
  const isAtento = lowerCompany.includes('atento');

  let searchQuery = '';
  if (isAtento) {
    searchQuery = `("Atento" OR "@atento.com" OR "atento.com.br") ${excludeAlerts}`;
  } else if (hasValidCompany) {
    searchQuery = `"${cleanCompany}" ${excludeAlerts}`;
  } else if (hasValidTitle) {
    searchQuery = `"${cleanTitle}" (candidatura OR inscrição OR inscricao OR "processo seletivo" OR entrevista OR etapa OR retorno OR feedback) ${excludeAlerts}`;
  } else {
    searchQuery = `(candidatura OR "processo seletivo" OR "recebemos sua candidatura" OR "próxima etapa") ${excludeAlerts}`;
  }

  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=25&q=${encodeURIComponent(
    searchQuery
  )}`;

  const listRes = await fetchWithTimeout(listUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (listRes.status === 401 && chrome?.identity?.removeCachedAuthToken) {
    await new Promise<void>((resolve) => {
      chrome.identity.removeCachedAuthToken({ token }, () => resolve());
    });
    throw new Error('Sessão do Google expirada. Clique em Checar Gmail novamente para autenticar.');
  }

  if (!listRes.ok) {
    const errData = await listRes.json().catch(() => ({}));
    throw new Error(errData?.error?.message || `Erro ao consultar Gmail (${listRes.status})`);
  }

  const listData = await listRes.json();
  const messages: { id: string }[] = listData?.messages || [];

  if (messages.length === 0) {
    return { found: false };
  }

  const detailedMessages = await Promise.all(
    messages.map(async (msg) => {
      const msgRes = await fetchWithTimeout(
        `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=metadata&metadataHeaders=Subject&metadataHeaders=From&metadataHeaders=Date`,
        {
          headers: { Authorization: `Bearer ${token}` },
        }
      );
      if (!msgRes.ok) return null;
      return msgRes.json();
    })
  );

  const parsedEvents: {
    timestamp: number;
    event: ProcessTimelineEvent;
    suggestedStatus: GmailMatchResult['suggestedStatus'];
  }[] = [];

  for (const msgData of detailedMessages) {
    if (!msgData) continue;
    const headers: { name: string; value: string }[] = msgData?.payload?.headers || [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    const subject = getHeader('Subject') || '(Sem assunto)';
    const from = getHeader('From');
    const rawDate = getHeader('Date');
    const snippet = msgData?.snippet || '';

    if (isGenericJobAlert(subject, from, snippet)) {
      continue;
    }

    // Se a empresa foi informada, garante que o e-mail realmente menciona a empresa (ou domínio dela)
    if (hasValidCompany) {
      const combined = `${subject} ${from} ${snippet}`.toLowerCase();
      const companyKeyword = isAtento ? 'atento' : lowerCompany;
      if (!combined.includes(companyKeyword)) {
        continue;
      }
    }

    const { stage, suggestedStatus } = classifyEmailStage(subject, snippet);
    const timestamp = Number(msgData?.internalDate) || new Date(rawDate).getTime() || 0;

    parsedEvents.push({
      timestamp,
      suggestedStatus,
      event: {
        date: formatShortDate(rawDate),
        stage,
        subject,
        from,
        snippet,
      },
    });
  }

  if (parsedEvents.length === 0) {
    return { found: false };
  }

  parsedEvents.sort((a, b) => a.timestamp - b.timestamp);

  const timeline = parsedEvents.map((item) => item.event);
  const latest = parsedEvents[parsedEvents.length - 1];

  return {
    found: true,
    currentStage: latest.event.stage,
    suggestedStatus: latest.suggestedStatus,
    events: timeline,
    subject: latest.event.subject,
    from: latest.event.from,
    date: latest.event.date,
    snippet: latest.event.snippet,
  };
}
export interface EmailJobOpportunity {
  id: string;
  title: string;
  company: string;
  source: string;
  snippet: string;
  date: string;
  applyUrl: string;
}

function decodeBase64Url(data: string): string {
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(normalized);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function extractBodyText(payload: any): string {
  if (!payload) return '';
  if (payload.body?.data) {
    return decodeBase64Url(payload.body.data);
  }
  if (Array.isArray(payload.parts)) {
    const htmlPart = payload.parts.find((p: any) => p.mimeType === 'text/html');
    const textPart = payload.parts.find((p: any) => p.mimeType === 'text/plain');
    if (htmlPart?.body?.data) return decodeBase64Url(htmlPart.body.data);
    if (textPart?.body?.data) return decodeBase64Url(textPart.body.data);
    for (const part of payload.parts) {
      const nested = extractBodyText(part);
      if (nested) return nested;
    }
  }
  return '';
}

function extractBestApplyUrl(body: string, fallbackMessageId: string): string {
  const emailUrl = `https://mail.google.com/mail/u/0/#inbox/${fallbackMessageId}`;
  const urlRegex = /https?:\/\/[^\s"'<>)\]]+/gi;
  const matches = body.match(urlRegex) || [];

  const ignored = [
    'unsubscribe',
    'descadastrar',
    'optout',
    'privacy',
    'privacidade',
    'help',
    'ajuda',
    'terms',
    'termos',
    'settings',
    'configuracoes',
    'logo',
    'pixel',
    'fonts.googleapis',
    'fonts.gstatic',
    'static.',
    'cdn.',
    '.woff2',
    '.woff',
    '.ttf',
    '.otf',
    '.eot',
    '.css',
    '.js',
    '.png',
    '.jpg',
    '.jpeg',
    '.gif',
    '.webp',
    '.svg',
    '.ico',
    '/jobs/search',
    '/jobs/collections',
  ];

  const preferred = [
    'linkedin.com/jobs/view',
    'linkedin.com/comm/jobs/view',
    'gupy.io/job',
    '.gupy.io/jobs',
    'indeed.com/viewjob',
    'indeed.com/rc/clk',
    'glassdoor.com',
    'glassdoor.com.br',
    'infojobs.com.br/vaga',
    'infojobs.com.br',
    'catho.com.br/vagas',
    'vagas.com.br/vagas',
    'solides.com.br',
    'trampos.co',
    'inhire.app',
    'lever.co',
    'greenhouse.io',
  ];

  const cleanMatches = matches
    .map((u) => u.replace(/[.,;]+$/, ''))
    .filter((u) => {
      const lower = u.toLowerCase();
      return !ignored.some((bad) => lower.includes(bad));
    });

  for (const pref of preferred) {
    const found = cleanMatches.find((u) => u.toLowerCase().includes(pref));
    if (found) return found;
  }

  return emailUrl;
}

function guessSourceFromSender(from: string): string {
  const f = from.toLowerCase();
  if (f.includes('linkedin')) return 'LinkedIn';
  if (f.includes('gupy')) return 'Gupy';
  if (f.includes('indeed')) return 'Indeed';
  if (f.includes('glassdoor')) return 'Glassdoor';
  if (f.includes('catho')) return 'Catho';
  if (f.includes('infojobs')) return 'InfoJobs';
  if (f.includes('vagas.com')) return 'Vagas.com';
  return 'E-mail';
}

function cleanSubjectToTitle(subject: string): string {
  return subject
    .replace(/^(re:|fwd:|enc:|alerta de vaga[s]?:|nova[s]? vaga[s]?:)\s*/i, '')
    .trim();
}

export async function fetchJobAlertsFromGmail(
  accessToken: string,
  maxResults = 12
): Promise<EmailJobOpportunity[]> {
  if (!accessToken.trim()) {
    throw new Error('Informe o token de acesso do Gmail para buscar os alertas de vagas.');
  }

  const query = [
    'newer_than:1d',
    '(vaga OR vagas OR oportunidade OR candidatura OR emprego OR "job alert" OR "nova vaga" OR "matching jobs")',
    '-from:notifications@github.com',
    '-from:noreply-apps-scripts-notifications@google.com',
    '-subject:("Run failed" OR "workflow run" OR "failed to finish" OR "Summary of failures")',
  ].join(' ');

  console.log('[LS VITAE] Query enviada ao Gmail:', query);

  const listRes = await fetch(
    `https://gmail.googleapis.com/gmail/v1/users/me/messages?q=${encodeURIComponent(query)}&maxResults=${maxResults}`,
    {
      headers: { Authorization: `Bearer ${accessToken}` },
    }
  );

  if (!listRes.ok) {
    throw new Error(`Erro ao consultar Gmail (${listRes.status}). Verifique se o token OAuth ainda é válido.`);
  }

  const listData = await listRes.json();
  console.log(
    '[LS VITAE] Total de mensagens retornadas pela API:',
    listData.messages?.length ?? 0,
    listData
  );
  const messages: Array<{ id: string }> = listData.messages || [];

  const opportunities: EmailJobOpportunity[] = [];

  for (const msg of messages) {
    const detailRes = await fetch(
      `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=full`,
      {
        headers: { Authorization: `Bearer ${accessToken}` },
      }
    );

    if (!detailRes.ok) {
      const motivoDescarte = `Falha ao carregar detalhes (${detailRes.status})`;
      console.log(
        `[LS VITAE] ${motivoDescarte} | FROM:  | SUBJECT:  | URL: (nenhuma)`
      );
      continue;
    }
    const msgData = await detailRes.json();

    const headers: Array<{ name: string; value: string }> = msgData?.payload?.headers || [];
    const getHeader = (name: string) =>
      headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';

    const subject = getHeader('Subject') || 'Oportunidade encontrada';
    const lowerSubject = subject.toLowerCase();
    const isGroupDigest =
      /\be\s+\d+\s+outras?\s+vagas?\b/i.test(subject) ||
      /\+\s*\d+\s+novas?\s+vagas?\b/i.test(subject) ||
      lowerSubject.startsWith('novas vagas:') ||
      lowerSubject.includes('ainda tem vagas disponíveis');

    if (isGroupDigest) {
      console.log(`[LS VITAE] Ignorado (grupo de vagas) | SUBJECT: ${subject}`);
      continue;
    }

    const from = getHeader('From') || '';
    const rawDate = getHeader('Date') || '';
    const snippet = (msgData?.snippet || '').trim();
    const body = extractBodyText(msgData?.payload) || snippet;

    const extractedUrl = extractBestApplyUrl(body, msg.id);
    const emailUrl = `https://mail.google.com/mail/u/0/#inbox/${msg.id}`;
    const motivoDescarte = extractedUrl === emailUrl ? 'Sem link de vaga; usando e-mail' : 'OK';
    console.log(
      `[LS VITAE] ${motivoDescarte} | FROM: ${from} | SUBJECT: ${subject} | URL: ${extractedUrl || '(nenhuma)'}`
    );

    const source = guessSourceFromSender(from);
    const companyMatch = from.match(/^([^<]+)</);
    const company = companyMatch ? companyMatch[1].replace(/"/g, '').trim() : source;

    opportunities.push({
      id: msg.id,
      title: cleanSubjectToTitle(subject),
      company,
      source,
      snippet,
      date: formatShortDate(rawDate),
      applyUrl: extractedUrl,
    });
  }

  return opportunities;
}

