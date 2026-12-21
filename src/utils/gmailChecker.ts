export interface RecommendedJob {
  id: string;
  title: string;
  company: string;
  source: string;
  date: string;
  snippet: string;
  url: string;
  emailUrl: string;
  matchScore: number; // 0 a 100
  matchedKeywords: string[];
  isRemote: boolean;
}

export function getGmailAuthToken(interactive = false): Promise<string> {
  return new Promise((resolve, reject) => {
    if (typeof chrome === 'undefined' || !chrome.identity) {
      reject(new Error('A autenticação do Gmail só está disponível na extensão do Chrome.'));
      return;
    }

    chrome.identity.getAuthToken({ interactive }, (token) => {
      const error = chrome.runtime.lastError;
      if (error) {
        reject(new Error(error.message || 'Não foi possível autenticar no Gmail.'));
        return;
      }

      if (!token) {
        reject(new Error('A autenticação do Gmail não retornou um token.'));
        return;
      }

      resolve(token);
    });
  });
}

interface GmailHeader {
  name: string;
  value: string;
}

interface GmailMessagePart {
  mimeType?: string;
  body?: { data?: string };
  parts?: GmailMessagePart[];
}

function getHeader(headers: GmailHeader[] | undefined, name: string): string {
  if (!headers) return '';
  return headers.find((h) => h.name.toLowerCase() === name.toLowerCase())?.value || '';
}

function decodeBase64Url(data?: string): string {
  if (!data) return '';
  try {
    const normalized = data.replace(/-/g, '+').replace(/_/g, '/');
    const binary = atob(normalized);
    const bytes = Uint8Array.from(binary, (c) => c.charCodeAt(0));
    return new TextDecoder('utf-8').decode(bytes);
  } catch {
    return '';
  }
}

function extractBody(part?: GmailMessagePart): string {
  if (!part) return '';
  let content = '';
  if (part.body?.data) {
    content += ' ' + decodeBase64Url(part.body.data);
  }
  if (part.parts) {
    for (const p of part.parts) {
      content += ' ' + extractBody(p);
    }
  }
  return content;
}

function isRemoteJob(subject: string, bodyText: string): boolean {
  const text = `${subject} ${bodyText}`.toLowerCase();
  const remotePatterns = [
    'remoto',
    'remota',
    'remote',
    'home office',
    'home-office',
    '100% remoto',
    'trabalho remoto',
    'teletrabalho',
    'anywhere',
    'work from home',
  ];
  return remotePatterns.some((term) => text.includes(term));
}

function isGroupDigest(subject: string): boolean {
  const lower = subject.toLowerCase();
  return (
    /\be\s+\d+\s+outras?\s+vagas?\b/i.test(subject) ||
    /\+\s*\d+\s+novas?\s+vagas?\b/i.test(subject) ||
    /\b,\s*[^,]+?\s+and\s+[^:]+:\s*candidatar-se\s+agora\b/i.test(subject) ||
    lower.startsWith('novas vagas:') ||
    lower.startsWith('seu novo alerta de vaga') ||
    lower.includes('alerta está pronto') ||
    lower.includes('ainda tem vagas disponíveis') ||
    lower.includes('outras vagas em')
  );
}

function decodeEmailText(raw: string): string {
  return raw
    .replace(/=\r?\n/g, '')
    .replace(/=3D/gi, '=')
    .replace(/&amp;/gi, '&')
    .replace(/&#38;/gi, '&')
    .replace(/&quot;/gi, '"');
}

function isSearchOrPartnerRedirectUrl(url: string): boolean {
  const lower = url.toLowerCase();
  return (
    /glassdoor\.[a-z.]+\/vaga\/.*-vagas-srch_/i.test(url) ||
    /glassdoor\.[a-z.]+\/job-listing\/jv\.htm/i.test(url) ||
    /glassdoor\.[a-z.]+\/partner\/joblisting\.htm/i.test(url) ||
    lower.includes('/jobs/search') ||
    lower.includes('/jobs/collections') ||
    lower.includes('vagas-de-') ||
    lower.includes('/busca/')
  );
}

function isDirectJobUrl(url: string): boolean {
  const lower = url.toLowerCase();
  if (isSearchOrPartnerRedirectUrl(url)) return false;

  return [
    'linkedin.com/jobs/view/',
    'linkedin.com/comm/jobs/view/',
    'gupy.io/job/',
    '.gupy.io/jobs/',
    'indeed.com/viewjob',
    'indeed.com/rc/clk',
    'catho.com.br/vagas/',
    'infojobs.com.br/vaga-de-',
    'vagas.com.br/vagas/v',
    'solides.com.br/vaga/',
    'trampos.co/oportunidades/',
    'lever.co/',
    'greenhouse.io/',
    'glassdoor.com/job-listing/',
    'glassdoor.com.br/job-listing/',
  ].some((pattern) => lower.includes(pattern));
}

function extractDirectJobUrl(body: string): string | null {
  const decoded = decodeEmailText(body);
  const urlRegex = /https?:\/\/[^\s"'<>)\]]+/gi;
  const matches = decoded.match(urlRegex) || [];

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
  ];

  for (const rawUrl of matches) {
    const cleaned = rawUrl.replace(/[.,;]+$/, '');
    const lower = cleaned.toLowerCase();
    if (ignored.some((bad) => lower.includes(bad))) continue;
    if (isDirectJobUrl(cleaned)) return cleaned;
  }

  return null;
}
function extractBestApplyUrl(body: string, fallbackMessageId: string): string {
  const emailUrl = `https://mail.google.com/mail/u/0/#inbox/${fallbackMessageId}`;
  return extractDirectJobUrl(body) || emailUrl;
}

function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '');
}

function calculateProfileMatch(
  jobText: string,
  profileText: string,
  jobTitle: string = ''
): { score: number; matchedKeywords: string[] } {
  const normalizedJob = normalizeText(jobText);
  const normalizedTitle = normalizeText(jobTitle);
  const normalizedProfile = normalizeText(profileText);

  const stopWords = new Set([
    'para', 'como', 'mais', 'com', 'sem', 'por', 'que', 'dos', 'das', 'uma',
    'uns', 'umas', 'sua', 'seu', 'suas', 'seus', 'sobre', 'entre', 'apos',
    'antes', 'durante', 'anos', 'meses', 'experiencia', 'profissional',
    'trabalho', 'vaga', 'vagas', 'remoto', 'remota', 'home', 'office',
    'empresa', 'brasil', 'teresina', 'piaui', 'perfil', 'curriculo', 'email',
    'junior', 'pleno', 'senior', 'nivel', 'area',
  ]);

  const tokens = Array.from(
    new Set(
      normalizedProfile
        .split(/[^a-z0-9+#.-]+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 4 && !stopWords.has(t))
    )
  );

  if (tokens.length === 0) {
    return { score: 0, matchedKeywords: [] };
  }

  let weightedMatches = 0;
  const matched: string[] = [];

  for (const token of tokens) {
    if (normalizedTitle.includes(token)) {
      weightedMatches += 3;
      matched.push(token);
    } else if (normalizedJob.includes(token)) {
      weightedMatches += 1;
      matched.push(token);
    }
  }

  // Base realista para triagem de e-mails curtos (evita tanto 100% inflado quanto 40% injusto)
  const rawScore = Math.round((weightedMatches / 10) * 100);
  const score = Math.min(90, Math.max(0, rawScore));

  return {
    score,
    matchedKeywords: matched.slice(0, 6),
  };
}

function getProfileTextFromStorage(): Promise<string> {
  return new Promise((resolve) => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(null, (items) => {
        const parts: string[] = [];
        const walk = (val: unknown) => {
          if (typeof val === 'string') {
            parts.push(val);
          } else if (Array.isArray(val)) {
            val.forEach(walk);
          } else if (val && typeof val === 'object') {
            Object.values(val as Record<string, unknown>).forEach(walk);
          }
        };
        // Prioriza chaves comuns de perfil/currículo mestre
        for (const [key, val] of Object.entries(items || {})) {
          if (/profile|perfil|resume|curriculo|cv|skills|cargo|role|target/i.test(key)) {
            walk(val);
          }
        }
        resolve(parts.join(' '));
      });
    } else {
      resolve('');
    }
  });
}

function parseSource(from: string): string {
  const lower = from.toLowerCase();
  if (lower.includes('glassdoor')) return 'Glassdoor';
  if (lower.includes('infojobs')) return 'Infojobs';
  if (lower.includes('linkedin')) return 'LinkedIn';
  if (lower.includes('gupy')) return 'Gupy';
  if (lower.includes('indeed')) return 'Indeed';
  if (lower.includes('catho')) return 'Catho';
  if (lower.includes('vagas.com')) return 'Vagas.com';
  return from.split('<')[0].trim() || 'E-mail';
}

export async function fetchRecommendedJobsFromGmail(
  token: string,
  customProfileText?: string
): Promise<RecommendedJob[]> {
  const profileText = customProfileText?.trim() || (await getProfileTextFromStorage());

  const query = [
    'newer_than:1d',
    '(vaga OR vagas OR oportunidade OR candidatura OR emprego OR "job alert" OR "nova vaga" OR "matching jobs")',
    '-from:notifications@github.com',
    '-from:noreply-apps-scripts-notifications@google.com',
    '-subject:("Run failed" OR "workflow run" OR "failed to finish" OR "Summary of failures")',
  ].join(' ');

  console.log('[LS VITAE] Query enviada ao Gmail:', query);

  const listUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages?maxResults=30&q=${encodeURIComponent(query)}`;
  const listRes = await fetch(listUrl, {
    headers: { Authorization: `Bearer ${token}` },
  });

  if (!listRes.ok) {
    throw new Error(`Erro Gmail API (${listRes.status}): ${await listRes.text()}`);
  }

  const listData = await listRes.json();
  const messages: Array<{ id: string }> = listData.messages || [];
  console.log('[LS VITAE] Total de mensagens (24h):', messages.length);

  const results: RecommendedJob[] = [];
  const dismissed = await getDismissedJobs();
  const dismissedIds = new Set(dismissed.map((job) => job.id));
  const dismissedKeys = new Set(dismissed.map((job) => job.key));

  for (const msg of messages) {
    if (dismissedIds.has(msg.id)) {
      console.log(`[LS VITAE] Ignorado (já vista/candidatada): ${msg.id}`);
      continue;
    }

    const detailUrl = `https://gmail.googleapis.com/gmail/v1/users/me/messages/${msg.id}?format=full`;
    const detailRes = await fetch(detailUrl, {
      headers: { Authorization: `Bearer ${token}` },
    });
    if (!detailRes.ok) continue;

    const detail = await detailRes.json();
    const headers: GmailHeader[] = detail.payload?.headers || [];
    const from = getHeader(headers, 'From');
    const subject = getHeader(headers, 'Subject');
    const title = subject || 'Vaga sem título';
    const company = parseSource(from);
    const jobKey = buildJobKey({ title, company });
    if (dismissedKeys.has(jobKey)) {
      console.log(`[LS VITAE] Ignorado (vaga duplicada já marcada): ${subject}`);
      continue;
    }

    const dateRaw = getHeader(headers, 'Date');
    const snippet: string = detail.snippet || '';
    const bodyRaw = extractBody(detail.payload);
    const bodyClean = bodyRaw.replace(/<[^>]+>/g, ' ').replace(/\s+/g, ' ');

    if (isGroupDigest(subject)) {
      console.log(`[LS VITAE] Ignorado (grupo): ${subject}`);
      continue;
    }

    const remote = isRemoteJob(subject, `${snippet} ${bodyClean}`);
    if (!remote) {
      console.log(`[LS VITAE] Ignorado (não remota): ${subject}`);
      continue;
    }

    const applyUrl = extractBestApplyUrl(bodyRaw, msg.id);
    const emailUrl = `https://mail.google.com/mail/u/0/#inbox/${msg.id}`;

    const { score, matchedKeywords } = calculateProfileMatch(
      `${subject} ${snippet} ${bodyClean}`,
      profileText,
      subject
    );

    results.push({
      id: msg.id,
      title,
      company,
      source: company,
      date: dateRaw
        ? new Date(dateRaw).toLocaleDateString('pt-BR', { day: '2-digit', month: '2-digit', year: '2-digit' })
        : '',
      snippet,
      url: applyUrl,
      emailUrl,
      matchScore: score,
      matchedKeywords,
      isRemote: true,
    });
  }

  // Ordena da maior adequação (%) para a menor
  return results.sort((a, b) => b.matchScore - a.matchScore);
}
const DISMISSED_JOBS_KEY = 'ls_vitae_dismissed_jobs';

export interface DismissedJobEntry {
  id: string;
  key: string; // título + empresa normalizados
  status: 'viewed' | 'applied';
  timestamp: string;
}

export function buildJobKey(job: Pick<RecommendedJob, 'title' | 'company'>): string {
  return normalizeText(`${job.title}::${job.company}`).replace(/\s+/g, ' ').trim();
}

export async function getDismissedJobs(): Promise<DismissedJobEntry[]> {
  return new Promise((resolve) => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get([DISMISSED_JOBS_KEY], (result) => {
        resolve(Array.isArray(result[DISMISSED_JOBS_KEY]) ? result[DISMISSED_JOBS_KEY] : []);
      });
    } else {
      resolve([]);
    }
  });
}

export async function markJobAsDismissed(
  job: Pick<RecommendedJob, 'id' | 'title' | 'company'>,
  status: 'viewed' | 'applied' = 'applied'
): Promise<void> {
  const current = await getDismissedJobs();
  const key = buildJobKey(job);

  if (current.some((entry) => entry.id === job.id || entry.key === key)) {
    return;
  }

  const updated: DismissedJobEntry[] = [
    ...current,
    { id: job.id, key, status, timestamp: new Date().toISOString() },
  ];

  return new Promise((resolve) => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({ [DISMISSED_JOBS_KEY]: updated }, () => resolve());
    } else {
      resolve();
    }
  });
}