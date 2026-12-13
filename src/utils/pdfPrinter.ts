import type { TailoredResumeResult } from './aiOptimizer';

export type ResumeTemplateId = 'executive' | 'modern-sidebar' | 'ats-minimal';

export interface PrintOptions {
  template: ResumeTemplateId;
  includePhoto: boolean;
  photoDataUrl?: string;
}

function escapeHtml(value: string): string {
  return value.replace(/[&<>"']/g, (character) => {
    const entities: Record<string, string> = {
      '&': '&amp;',
      '<': '&lt;',
      '>': '&gt;',
      '"': '&quot;',
      "'": '&#39;',
    };
    return entities[character];
  });
}

export function printResumeAsPDF(
  resume: TailoredResumeResult['optimizedResume'],
  options: PrintOptions
) {
  const printWindow = window.open('', '_blank', 'width=920,height=1150');
  if (!printWindow) {
    alert('Permita pop-ups no navegador para visualizar e salvar o PDF.');
    return;
  }

  const showPhoto = options.includePhoto && Boolean(options.photoDataUrl);
  const contactItems = resume.contactInfo
    .split('|')
    .map((item) => item.trim())
    .filter(Boolean);
  const safePhotoDataUrl = escapeHtml(options.photoDataUrl ?? '');
  const safeResume = {
    fullName: escapeHtml(resume.fullName),
    targetRole: escapeHtml(resume.targetRole),
    contactInfo: escapeHtml(resume.contactInfo),
    professionalSummary: escapeHtml(resume.professionalSummary),
    contactItems: contactItems.map(escapeHtml),
    coreSkills: resume.coreSkills.map(escapeHtml),
    experiences: resume.experiences.map((experience) => ({
      role: escapeHtml(experience.role),
      period: escapeHtml(experience.period),
      company: escapeHtml(experience.company),
      highlights: experience.highlights.map(escapeHtml),
    })),
    education: resume.education?.map(escapeHtml),
    certifications: resume.certifications?.map(escapeHtml),
  };

  let bodyHtml: string;
  let templateCss: string;

  // =========================================================================
  // MODELO 1: EXECUTIVO MODERNO (Navy Profundo + Ciano, Cabeçalho de Impacto)
  // =========================================================================
  if (options.template === 'executive') {
    templateCss = `
      .header-banner {
        background: #0f172a;
        color: #ffffff;
        padding: 24px 28px;
        border-radius: 10px;
        display: flex;
        align-items: center;
        gap: 20px;
        margin-bottom: 20px;
      }
      .avatar {
        width: 82px;
        height: 82px;
        border-radius: 50%;
        object-fit: cover;
        border: 3px solid #38bdf8;
        flex-shrink: 0;
      }
      .header-info h1 {
        font-family: 'Montserrat', sans-serif;
        font-size: 18pt;
        font-weight: 700;
        margin: 0 0 4px 0;
        letter-spacing: 0.4px;
        color: #ffffff;
      }
      .header-info .role {
        font-size: 11.5pt;
        font-weight: 600;
        color: #38bdf8;
        margin-bottom: 8px;
      }
      .header-info .contacts {
        font-size: 9pt;
        color: #cbd5e1;
        display: flex;
        flex-wrap: wrap;
        gap: 6px 14px;
      }
      .section { margin-bottom: 18px; }
      .section-title {
        font-family: 'Montserrat', sans-serif;
        font-size: 10.5pt;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 1px;
        color: #0f172a;
        border-left: 4px solid #0284c7;
        padding-left: 10px;
        margin-bottom: 10px;
      }
      .summary-box {
        background: #f8fafc;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        padding: 12px 15px;
        font-size: 10pt;
        color: #334155;
        text-align: justify;
      }
      .skills-grid {
        display: flex;
        flex-wrap: wrap;
        gap: 7px;
      }
      .skill-pill {
        background: #e0f2fe;
        color: #0369a1;
        font-weight: 600;
        font-size: 9pt;
        padding: 4px 10px;
        border-radius: 6px;
      }
      .exp-card {
        margin-bottom: 14px;
        padding-left: 12px;
        border-left: 2px solid #cbd5e1;
      }
      .exp-top {
        display: flex;
        justify-content: space-between;
        align-items: baseline;
        gap: 12px;
      }
      .exp-role { font-weight: 700; font-size: 10.5pt; color: #0f172a; }
      .exp-period {
        font-size: 8.8pt;
        font-weight: 600;
        color: #0284c7;
        background: #f0f9ff;
        padding: 2px 8px;
        border-radius: 4px;
        white-space: nowrap;
      }
      .exp-company { font-size: 9.8pt; font-weight: 600; color: #475569; margin: 2px 0 6px 0; }
      ul.clean-list { margin: 0; padding-left: 16px; }
      ul.clean-list li { margin-bottom: 4px; font-size: 9.8pt; color: #334155; }
      .two-col-bottom {
        display: grid;
        grid-template-columns: 1fr 1fr;
        gap: 18px;
      }
    `;

    bodyHtml = `
      <div class="header-banner">
        ${showPhoto ? `<img src="${safePhotoDataUrl}" class="avatar" alt="Foto" />` : ''}
        <div class="header-info">
          <h1>${safeResume.fullName}</h1>
          <div class="role">${safeResume.targetRole}</div>
          <div class="contacts">
            ${safeResume.contactItems.map((contact) => `<span>• ${contact}</span>`).join('')}
          </div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">Perfil Executivo</div>
        <div class="summary-box">${safeResume.professionalSummary}</div>
      </div>

      <div class="section">
        <div class="section-title">Competências Estratégicas</div>
        <div class="skills-grid">
          ${safeResume.coreSkills.map((skill) => `<span class="skill-pill">${skill}</span>`).join('')}
        </div>
      </div>

      <div class="section">
        <div class="section-title">Experiência Relevante</div>
        ${safeResume.experiences
          .map(
            (experience) => `
          <div class="exp-card">
            <div class="exp-top">
              <span class="exp-role">${experience.role}</span>
              <span class="exp-period">${experience.period}</span>
            </div>
            <div class="exp-company">${experience.company}</div>
            <ul class="clean-list">
              ${experience.highlights.map((highlight) => `<li>${highlight}</li>`).join('')}
            </ul>
          </div>
        `
          )
          .join('')}
      </div>

      <div class="two-col-bottom">
        ${
          safeResume.education?.length
            ? `<div class="section">
                <div class="section-title">Formação Acadêmica</div>
                <ul class="clean-list">${safeResume.education.map((education) => `<li>${education}</li>`).join('')}</ul>
              </div>`
            : ''
        }
        ${
          safeResume.certifications?.length
            ? `<div class="section">
                <div class="section-title">Certificações & Cursos</div>
                <ul class="clean-list">${safeResume.certifications.map((certification) => `<li>${certification}</li>`).join('')}</ul>
              </div>`
            : ''
        }
      </div>
    `;
  }

  // =========================================================================
  // MODELO 2: TECH & MINIMALISTA (Duas Colunas Assimétricas Modernas)
  // =========================================================================
  else if (options.template === 'modern-sidebar') {
    templateCss = `
      .layout-grid {
        display: grid;
        grid-template-columns: 32% 68%;
        min-height: 265mm;
        border: 1px solid #e2e8f0;
        border-radius: 8px;
        overflow: hidden;
      }
      .sidebar {
        background: #f1f5f9;
        padding: 22px 18px;
        border-right: 1px solid #e2e8f0;
      }
      .main-content {
        padding: 24px 24px;
        background: #ffffff;
      }
      .avatar-box {
        text-align: center;
        margin-bottom: 16px;
      }
      .avatar {
        width: 96px;
        height: 96px;
        border-radius: 16px;
        object-fit: cover;
        border: 3px solid #0f172a;
      }
      .side-group { margin-bottom: 18px; }
      .side-title {
        font-family: 'Montserrat', sans-serif;
        font-size: 9.5pt;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.8px;
        color: #0f172a;
        border-bottom: 2px solid #0284c7;
        padding-bottom: 4px;
        margin-bottom: 8px;
      }
      .contact-line {
        font-size: 8.8pt;
        color: #334155;
        margin-bottom: 6px;
        word-break: break-word;
      }
      .side-skill {
        display: block;
        background: #ffffff;
        border: 1px solid #cbd5e1;
        border-radius: 5px;
        padding: 4px 8px;
        font-size: 8.8pt;
        font-weight: 500;
        color: #1e293b;
        margin-bottom: 5px;
      }
      .side-list {
        margin: 0;
        padding-left: 14px;
        font-size: 8.8pt;
        color: #334155;
      }
      .side-list li { margin-bottom: 5px; }
      .main-header {
        margin-bottom: 18px;
        padding-bottom: 12px;
        border-bottom: 1px solid #e2e8f0;
      }
      .main-header h1 {
        font-family: 'Montserrat', sans-serif;
        font-size: 17.5pt;
        font-weight: 800;
        color: #0f172a;
        margin: 0 0 4px 0;
      }
      .main-header .role {
        font-size: 11pt;
        font-weight: 600;
        color: #0284c7;
      }
      .main-title {
        font-family: 'Montserrat', sans-serif;
        font-size: 10.5pt;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 0.8px;
        color: #0f172a;
        margin: 0 0 8px 0;
      }
      .summary-text {
        font-size: 9.8pt;
        color: #334155;
        margin-bottom: 18px;
        text-align: justify;
      }
      .exp-block { margin-bottom: 14px; }
      .exp-role { font-weight: 700; font-size: 10.2pt; color: #0f172a; }
      .exp-meta { font-size: 9pt; font-weight: 600; color: #0284c7; margin: 2px 0 5px 0; }
      .exp-bullets { margin: 0; padding-left: 16px; font-size: 9.5pt; color: #334155; }
      .exp-bullets li { margin-bottom: 4px; }
    `;

    bodyHtml = `
      <div class="layout-grid">
        <aside class="sidebar">
          ${
            showPhoto
              ? `<div class="avatar-box"><img src="${safePhotoDataUrl}" class="avatar" alt="Foto" /></div>`
              : ''
          }
          <div class="side-group">
            <div class="side-title">Contato</div>
            ${safeResume.contactItems.map((contact) => `<div class="contact-line">${contact}</div>`).join('')}
          </div>

          <div class="side-group">
            <div class="side-title">Competências</div>
            ${safeResume.coreSkills.map((skill) => `<span class="side-skill">${skill}</span>`).join('')}
          </div>

          ${
            safeResume.education?.length
              ? `<div class="side-group">
                  <div class="side-title">Formação</div>
                  <ul class="side-list">${safeResume.education.map((education) => `<li>${education}</li>`).join('')}</ul>
                </div>`
              : ''
          }

          ${
            safeResume.certifications?.length
              ? `<div class="side-group">
                  <div class="side-title">Certificações</div>
                  <ul class="side-list">${safeResume.certifications.map((certification) => `<li>${certification}</li>`).join('')}</ul>
                </div>`
              : ''
          }
        </aside>

        <main class="main-content">
          <div class="main-header">
            <h1>${safeResume.fullName}</h1>
            <div class="role">${safeResume.targetRole}</div>
          </div>

          <div class="main-title">Resumo Profissional</div>
          <div class="summary-text">${safeResume.professionalSummary}</div>

          <div class="main-title">Trajetória & Resultados</div>
          ${safeResume.experiences
            .map(
              (experience) => `
            <div class="exp-block">
              <div class="exp-role">${experience.role}</div>
              <div class="exp-meta">${experience.company} • ${experience.period}</div>
              <ul class="exp-bullets">
                ${experience.highlights.map((highlight) => `<li>${highlight}</li>`).join('')}
              </ul>
            </div>
          `
            )
            .join('')}
        </main>
      </div>
    `;
  }

  // =========================================================================
  // MODELO 3: ATS CLEAN PREMIUM (Coluna Única Contemporânea de Alta Legibilidade)
  // =========================================================================
  else {
    templateCss = `
      .top-header {
        display: flex;
        justify-content: space-between;
        align-items: center;
        border-bottom: 2.5px solid #0f172a;
        padding-bottom: 14px;
        margin-bottom: 16px;
        gap: 16px;
      }
      .top-header h1 {
        font-family: 'Montserrat', sans-serif;
        font-size: 18pt;
        font-weight: 800;
        color: #0f172a;
        margin: 0 0 3px 0;
      }
      .top-header .role {
        font-size: 11pt;
        font-weight: 600;
        color: #0369a1;
        margin-bottom: 6px;
      }
      .top-header .contact {
        font-size: 9.2pt;
        color: #475569;
      }
      .avatar {
        width: 76px;
        height: 76px;
        border-radius: 10px;
        object-fit: cover;
        border: 2px solid #cbd5e1;
        flex-shrink: 0;
      }
      .sec-heading {
        font-family: 'Montserrat', sans-serif;
        font-size: 10pt;
        font-weight: 700;
        text-transform: uppercase;
        letter-spacing: 1px;
        color: #0369a1;
        border-bottom: 1px solid #e2e8f0;
        padding-bottom: 4px;
        margin: 16px 0 8px 0;
      }
      .summary { font-size: 10pt; color: #1e293b; text-align: justify; }
      .skills-inline {
        font-size: 9.5pt;
        color: #1e293b;
        line-height: 1.6;
      }
      .skills-inline span {
        display: inline-block;
        background: #f8fafc;
        border: 1px solid #cbd5e1;
        padding: 2px 8px;
        border-radius: 4px;
        margin: 0 5px 5px 0;
        font-weight: 500;
      }
      .exp-row { margin-bottom: 13px; }
      .exp-head {
        display: flex;
        justify-content: space-between;
        font-weight: 700;
        font-size: 10.3pt;
        color: #0f172a;
      }
      .exp-sub { font-size: 9.5pt; font-weight: 600; color: #475569; margin-bottom: 4px; }
      ul.ats-list { margin: 0; padding-left: 18px; font-size: 9.8pt; color: #1e293b; }
      ul.ats-list li { margin-bottom: 3px; }
    `;

    bodyHtml = `
      <div class="top-header">
        <div>
          <h1>${safeResume.fullName}</h1>
          <div class="role">${safeResume.targetRole}</div>
          <div class="contact">${safeResume.contactInfo}</div>
        </div>
        ${showPhoto ? `<img src="${safePhotoDataUrl}" class="avatar" alt="Foto" />` : ''}
      </div>

      <div class="sec-heading">Resumo Profissional</div>
      <div class="summary">${safeResume.professionalSummary}</div>

      <div class="sec-heading">Competências & Palavras-Chave</div>
      <div class="skills-inline">
        ${safeResume.coreSkills.map((skill) => `<span>${skill}</span>`).join('')}
      </div>

      <div class="sec-heading">Experiência Profissional</div>
      ${safeResume.experiences
        .map(
          (experience) => `
        <div class="exp-row">
          <div class="exp-head">
            <span>${experience.role}</span>
            <span>${experience.period}</span>
          </div>
          <div class="exp-sub">${experience.company}</div>
          <ul class="ats-list">
            ${experience.highlights.map((highlight) => `<li>${highlight}</li>`).join('')}
          </ul>
        </div>
      `
        )
        .join('')}

      ${
        safeResume.education?.length
          ? `<div class="sec-heading">Formação Acadêmica</div>
             <ul class="ats-list">${safeResume.education.map((education) => `<li>${education}</li>`).join('')}</ul>`
          : ''
      }

      ${
        safeResume.certifications?.length
          ? `<div class="sec-heading">Cursos & Certificações</div>
             <ul class="ats-list">${safeResume.certifications.map((certification) => `<li>${certification}</li>`).join('')}</ul>`
          : ''
      }
    `;
  }

  const fullHtml = `
    <!DOCTYPE html>
    <html lang="pt-BR">
    <head>
      <meta charset="UTF-8" />
      <title>${safeResume.fullName} - ${safeResume.targetRole}</title>
      <link rel="preconnect" href="https://fonts.googleapis.com">
      <link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
      <link href="https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Montserrat:wght@600;700;800&display=swap" rel="stylesheet">
      <style>
        @page { size: A4; margin: 12mm 14mm; }
        * { box-sizing: border-box; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
        body {
          font-family: 'Inter', -apple-system, BlinkMacSystemFont, sans-serif;
          color: #1e293b;
          line-height: 1.45;
          margin: 0;
          padding: 0;
          background: #ffffff;
        }
        ${templateCss}
      </style>
    </head>
    <body>
      ${bodyHtml}
    </body>
    </html>
  `;

  printWindow.onload = () => {
    void printWindow.document.fonts.ready.then(() => {
      printWindow.focus();
      printWindow.print();
    });
  };
  printWindow.document.open();
  printWindow.document.write(fullHtml);
  printWindow.document.close();
}