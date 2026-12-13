export interface ExtractedJob {
  title: string;
  company: string;
  description: string;
  portal: string;
  url: string;
}

function parseHtmlDocument(doc: Document, urlString: string): ExtractedJob {
  let hostname = '';
  try {
    hostname = new URL(urlString).hostname.toLowerCase();
  } catch {
    hostname = window.location.hostname.toLowerCase();
  }

  let title = '';
  let company = '';
  let description = '';
  let portal = hostname.replace('www.', '') || 'Portal';

  const getCleanText = (el: Element | null): string => {
    if (!el) return '';
    return ((el.textContent || "") || el.textContent || '')
      .replace(/\n{3,}/g, '\n\n')
      .replace(/[ \t]{2,}/g, ' ')
      .trim();
  };

  // 1. LINKEDIN
  if (hostname.includes('linkedin.com')) {
    portal = 'LinkedIn';
    title =
      doc.querySelector('.job-details-jobs-unified-top-card__job-title')?.textContent?.trim() ||
      doc.querySelector('.jobs-unified-top-card__job-title')?.textContent?.trim() ||
      doc.querySelector('h1')?.textContent?.trim() ||
      '';

    company =
      doc.querySelector('.job-details-jobs-unified-top-card__company-name')?.textContent?.trim() ||
      doc.querySelector('.jobs-unified-top-card__company-name')?.textContent?.trim() ||
      '';

    const descEl =
      doc.querySelector('#job-details') ||
      doc.querySelector('.jobs-description__content') ||
      doc.querySelector('.jobs-box__html-content');
    description = getCleanText(descEl);
  }

  // 2. INDEED
  else if (hostname.includes('indeed.com')) {
    portal = 'Indeed';
    title =
      doc.querySelector('[data-testid="jobsearch-JobInfoHeader-title"]')?.textContent?.trim() ||
      doc.querySelector('.jobsearch-JobInfoHeader-title')?.textContent?.trim() ||
      doc.querySelector('h1')?.textContent?.trim() ||
      '';

    company =
      doc.querySelector('[data-testid="inlineHeader-companyName"]')?.textContent?.trim() ||
      doc.querySelector('[data-company-name="true"]')?.textContent?.trim() ||
      '';

    const descEl = doc.querySelector('#jobDescriptionText');
    description = getCleanText(descEl);
  }

  // 3. GLASSDOOR
  else if (hostname.includes('glassdoor.com')) {
    portal = 'Glassdoor';
    const h1El = doc.querySelector('h1');
    const h1Text = h1El?.textContent?.trim() || '';

    title =
      h1Text ||
      doc.querySelector('[data-test="job-title"]')?.textContent?.trim() ||
      '';

    const headerParent = h1El?.parentElement;
    company =
      headerParent?.querySelector('[data-test="employer-name"]')?.textContent?.trim() ||
      headerParent?.previousElementSibling?.textContent?.trim() ||
      doc.querySelector('[data-test="employer-name"]')?.textContent?.trim() ||
      '';

    const descEl =
      doc.querySelector('[data-test="jobDescriptionContent"]') ||
      doc.querySelector('[class*="JobDetails_jobDescription"]') ||
      doc.querySelector('main');
    description = getCleanText(descEl);
  }

  // 4. GUPY
  else if (hostname.includes('gupy.io')) {
    portal = 'Gupy';
    title = doc.querySelector('h1')?.textContent?.trim() || '';
    company =
      doc.querySelector('[data-testid="company-name"]')?.textContent?.trim() ||
      doc.title.split('-').pop()?.trim() ||
      '';

    const descEl =
      doc.querySelector('[data-testid="job-description"]') ||
      doc.querySelector('main');
    description = getCleanText(descEl);
  }

  // 5. FALLBACK GENÉRICO
  if (!title) {
    title =
      doc.querySelector('h1')?.textContent?.trim() ||
      doc.title.split('|')[0].split('-')[0].trim();
  }

  if (!description || description.length < 120) {
    const mainEl = doc.querySelector('main') || doc.querySelector('article') || doc.body;
    description = getCleanText(mainEl).slice(0, 12000);
  }

  return {
    title: title || 'Cargo não identificado',
    company: company || 'Empresa não identificada',
    description: description.slice(0, 14000),
    portal,
    url: urlString,
  };
}

function scrapePageDOM(): ExtractedJob {
  const urlString = window.location.href;
  const hostname = window.location.hostname.toLowerCase();
  let title = '';
  let company = '';
  let description = '';
  let portal = hostname.replace('www.', '');

  const cleanText = (raw: string | null | undefined): string => {
    if (!raw) return '';
    return raw
      .replace(/\r/g, '')
      .replace(/[ \t]+/g, ' ')
      .replace(/\n{3,}/g, '\n\n')
      .trim();
  };

  const isNoiseLine = (line: string): boolean => {
    const l = line.toLowerCase();
    return (
      l.includes('use a ia para avaliar') ||
      l.includes('seja mais eficiente na pesquisa') ||
      l.includes('destaque-se da concorrência') ||
      l.includes('experimente 1 mês do premium') ||
      l.includes('procurando um talento?') ||
      l.includes('respostas gerenciadas fora do linkedin')
    );
  };

  const filterJobBodyText = (el: Element | null): string => {
    if (!el) return '';
    const htmlEl = el as HTMLElement;
    const raw = (htmlEl.innerText || htmlEl.textContent || '');
    const lines = raw
      .split('\n')
      .map((s) => s.trim())
      .filter((s) => s.length > 0 && !isNoiseLine(s));
    return cleanText(lines.join('\n'));
  };

  if (hostname.includes('linkedin.com')) {
    portal = 'LinkedIn';

    const h1El =
      (document.querySelector('main h1') as HTMLElement | null) ||
      (document.querySelector('h1') as HTMLElement | null);

    title =
      cleanText(document.querySelector('.job-details-jobs-unified-top-card__job-title')?.textContent) ||
      cleanText(document.querySelector('.jobs-unified-top-card__job-title')?.textContent) ||
      cleanText(h1El?.innerText || h1El?.textContent) ||
      '';

    const companyLink =
      document.querySelector('main a[href*="/company/"]') ||
      document.querySelector('a[href*="/company/"]');

    company =
      cleanText(document.querySelector('.job-details-jobs-unified-top-card__company-name')?.textContent) ||
      cleanText(document.querySelector('.jobs-unified-top-card__company-name')?.textContent) ||
      cleanText(companyLink?.textContent) ||
      '';

    if (!company && h1El?.parentElement) {
      const prev = h1El.parentElement.previousElementSibling as HTMLElement | null;
      const prevText = cleanText(prev?.innerText || prev?.textContent);
      if (prevText && prevText.length < 90 && !prevText.toLowerCase().includes('candidatar')) {
        company = prevText;
      }
    }

    const descCandidates = [
      document.querySelector('#job-details'),
      document.querySelector('.jobs-description__content'),
      document.querySelector('.jobs-box__html-content'),
      document.querySelector('[class*="jobs-description"]'),
      document.querySelector('main article'),
      document.querySelector('main'),
      document.body,
    ];

    for (const cand of descCandidates) {
      const txt = filterJobBodyText(cand);
      if (txt.length >= 120) {
        description = txt;
        break;
      }
      if (!description && txt.length > 0) {
        description = txt;
      }
    }
  } else if (hostname.includes('indeed.com')) {
    portal = 'Indeed';
    title =
      cleanText(document.querySelector('[data-testid="jobsearch-JobInfoHeader-title"]')?.textContent) ||
      cleanText(document.querySelector('.jobsearch-JobInfoHeader-title')?.textContent) ||
      cleanText(document.querySelector('h1')?.textContent) ||
      '';
    company =
      cleanText(document.querySelector('[data-testid="inlineHeader-companyName"]')?.textContent) ||
      cleanText(document.querySelector('[data-company-name="true"]')?.textContent) ||
      '';
    description = filterJobBodyText(
      document.querySelector('#jobDescriptionText') || document.querySelector('main')
    );
  } else if (hostname.includes('glassdoor.com')) {
    portal = 'Glassdoor';
    const h1El = document.querySelector('h1') as HTMLElement | null;
    title =
      cleanText(h1El?.innerText || h1El?.textContent) ||
      cleanText(document.querySelector('[data-test="job-title"]')?.textContent) ||
      '';
    company =
      cleanText(document.querySelector('[data-test="employer-name"]')?.textContent) ||
      cleanText(h1El?.parentElement?.previousElementSibling?.textContent) ||
      '';
    description = filterJobBodyText(
      document.querySelector('[data-test="jobDescriptionContent"]') ||
        document.querySelector('[class*="JobDetails_jobDescription"]') ||
        document.querySelector('main')
    );
  } else if (hostname.includes('gupy.io')) {
    portal = 'Gupy';
    title = cleanText(document.querySelector('h1')?.textContent) || '';
    company =
      cleanText(document.querySelector('[data-testid="company-name"]')?.textContent) ||
      cleanText(document.title.split('-').pop()) ||
      '';
    description = filterJobBodyText(
      document.querySelector('[data-testid="job-description"]') || document.querySelector('main')
    );
  }

  if (!title) {
    title = cleanText(
      document.querySelector('h1')?.textContent ||
        document.title.split('|')[0].split('-')[0]
    );
  }

  if (!description || description.length < 80) {
    const fallbackText = filterJobBodyText(
      document.querySelector('main') || document.querySelector('article') || document.body
    );
    description = fallbackText.slice(0, 12000);
  }

  return {
    title: title || 'Cargo não identificado',
    company: company || 'Empresa não identificada',
    description: description.slice(0, 14000),
    portal,
    url: urlString,
  };
}

function withTimeout<T>(promise: Promise<T>, ms: number, message: string): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(message)), ms);
    promise.then(
      (val) => {
        clearTimeout(timer);
        resolve(val);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

export async function extractJobFromActiveTab(): Promise<ExtractedJob> {
  if (typeof chrome === 'undefined' || !chrome.tabs || !chrome.scripting) {
    return extractJobFromClipboardOrTab();
  }

  let tabs: chrome.tabs.Tab[] = [];
  try {
    if (chrome.windows?.getLastFocused) {
      const win = await chrome.windows.getLastFocused({ windowTypes: ['normal'] });
      if (win?.id !== undefined) {
        tabs = await chrome.tabs.query({ active: true, windowId: win.id });
      }
    }
  } catch {
    // Fallback abaixo
  }

  if (!tabs.length) {
    const normalTabs = await chrome.tabs.query({ active: true, windowType: 'normal' });
    tabs = normalTabs.length
      ? normalTabs
      : await chrome.tabs.query({ active: true, lastFocusedWindow: true });
  }

  const activeTab = tabs.find(
    (t) =>
      t.id !== undefined &&
      (!t.url ||
        (!t.url.startsWith('chrome://') &&
          !t.url.startsWith('chrome-extension://') &&
          !t.url.startsWith('edge://') &&
          !t.url.startsWith('about:')))
  );

  if (!activeTab?.id) {
    return extractJobFromClipboardOrTab();
  }

  try {
    const mainResults = await withTimeout(
      chrome.scripting.executeScript({
        target: { tabId: activeTab.id },
        func: scrapePageDOM,
      }),
      1800,
      'TIMEOUT_DOM'
    );

    const mainJob = mainResults?.[0]?.result as ExtractedJob | undefined;
    if (mainJob && mainJob.description && mainJob.description.trim().length >= 80) {
      return {
        ...mainJob,
        url: activeTab.url || mainJob.url,
      };
    }
  } catch {
    // Se executeScript travar ou falhar, cai direto no leitor de aba + clipboard sem esperar muito
  }

  const fallback = await extractJobFromClipboardOrTab();
  return {
    ...fallback,
    url: activeTab.url || fallback.url,
  };
}

export async function extractJobFromUrl(rawUrl: string): Promise<ExtractedJob> {
  const cleanUrl = rawUrl.trim();
  if (!cleanUrl) {
    throw new Error('Cole o link completo da vaga antes de buscar.');
  }

  let parsedUrl: URL;
  try {
    parsedUrl = new URL(cleanUrl.startsWith('http') ? cleanUrl : `https://${cleanUrl}`);
  } catch {
    throw new Error('O link informado não é uma URL válida.');
  }

  const finalUrl = parsedUrl.toString();

  try {
    const response = await fetch(finalUrl);
    if (!response.ok) {
      throw new Error(`HTTP ${response.status}`);
    }
    const html = await response.text();
    const parser = new DOMParser();
    const doc = parser.parseFromString(html, 'text/html');
    const extracted = parseHtmlDocument(doc, finalUrl);

    if (!extracted.description || extracted.description.length < 80) {
      return {
        ...extracted,
        description:
          extracted.description ||
          'Este portal exige login ou carregamento dinâmico. Cole aqui o texto da descrição da vaga para analisar.',
      };
    }

    return extracted;
  } catch {
    return {
      title: 'Vaga via Link (edite o cargo)',
      company: parsedUrl.hostname.replace('www.', ''),
      description:
        'Não foi possível ler o texto automaticamente por bloqueio de login do portal. Cole aqui a descrição da vaga para analisar.',
      portal: parsedUrl.hostname.replace('www.', ''),
      url: finalUrl,
    };
  }
}






export async function extractJobFromClipboardOrTab(): Promise<ExtractedJob> {
  let activeUrl = '';
  let activeTitle = '';

  if (typeof chrome !== 'undefined' && chrome.tabs) {
    try {
      const tabs = await chrome.tabs.query({ active: true, lastFocusedWindow: true });
      const t = tabs.find((item) => item.id && item.url && !item.url.startsWith('chrome://'));
      if (t) {
        activeUrl = t.url || '';
        activeTitle = (t.title || '').replace(/\s*\|\s*LinkedIn.*$/i, '').replace(/^\(\d+\)\s*/, '').trim();
      }
    } catch {
      // ignora
    }
  }

  let clipText = '';
  try {
    if (navigator.clipboard && navigator.clipboard.readText) {
      clipText = (await navigator.clipboard.readText()) || '';
    }
  } catch {
    clipText = '';
  }

  let hostname = 'Portal';
  try {
    if (activeUrl) hostname = new URL(activeUrl).hostname.replace('www.', '');
  } catch {
    // ignora
  }

  const portal = hostname.includes('linkedin') ? 'LinkedIn' : hostname;

  return {
    title: activeTitle || 'Vaga capturada',
    company: portal === 'LinkedIn' ? 'LinkedIn' : portal,
    description: clipText.trim(),
    portal,
    url: activeUrl,
  };
}


