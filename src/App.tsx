import { useState, useEffect } from 'react';
import {
  Briefcase,
  FileText,
  Sparkles,
  Settings,
  Send,
  CheckCircle2,
  AlertTriangle,
  XCircle,
  Download,
  Copy,
  Check,
  Save,
  Trash2,
  LayoutTemplate,
  Compass,
  ArrowRight,
  SlidersHorizontal,
  Link2,
} from 'lucide-react';
import {
  extractJobFromActiveTab,
  extractJobFromUrl,
  type ExtractedJob,
} from './utils/jobScraper';
import {
  evaluateJobCompatibility,
  optimizeResumeWithAI,
  type JobCompatibilityReport,
  type TailoredResumeResult,
} from './utils/aiOptimizer';
import { printResumeAsPDF, type ResumeTemplateId } from './utils/pdfPrinter';
import {
  loadApplications,
  addOrUpdateApplication,
  type TrackedApplication,
} from './utils/applicationTracker';
import { SentApplicationsTab } from './components/SentApplicationsTab';
import { RecommendedJobsTab } from './components/RecommendedJobsTab';
import { extractTextFromResumeFile } from './utils/resumeFileReader';

type TabType = 'job' | 'resume' | 'recommended' | 'applied' | 'result' | 'settings';

function getErrorMessage(error: unknown, fallback: string): string {
  return error instanceof Error ? error.message : fallback;
}

export default function App() {
  const [activeTab, setActiveTab] = useState<TabType>('job');
  const [apiKey, setApiKey] = useState('');
  const [masterResume, setMasterResume] = useState('');
  const [jobPreferences, setJobPreferences] = useState('');
  const [profilePhoto, setProfilePhoto] = useState<string>('');
  const [savedNotice, setSavedNotice] = useState('');

  const [jobUrlInput, setJobUrlInput] = useState('');
  const [job, setJob] = useState<ExtractedJob | null>(null);
  const [compatibility, setCompatibility] = useState<JobCompatibilityReport | null>(null);
  const [result, setResult] = useState<TailoredResumeResult | null>(null);

  const [applications, setApplications] = useState<TrackedApplication[]>([]);
  const [justRecordedNotice, setJustRecordedNotice] = useState('');

  const [loadingJob, setLoadingJob] = useState(false);
  const [loadingCompat, setLoadingCompat] = useState(false);
  const [loadingAI, setLoadingAI] = useState(false);
  const [error, setError] = useState('');
  const [copiedCover, setCopiedCover] = useState(false);

  const [showPrintConfig, setShowPrintConfig] = useState(false);
  const [selectedTemplate, setSelectedTemplate] = useState<ResumeTemplateId>('executive');
  const [includePhotoInPdf, setIncludePhotoInPdf] = useState<boolean>(false);

  useEffect(() => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.get(
        ['gemini_api_key', 'master_resume', 'job_preferences', 'profile_photo'],
        (data) => {
          if (typeof data.gemini_api_key === 'string') setApiKey(data.gemini_api_key);
          if (typeof data.master_resume === 'string') setMasterResume(data.master_resume);
          if (typeof data.job_preferences === 'string') setJobPreferences(data.job_preferences);
          if (typeof data.profile_photo === 'string') setProfilePhoto(data.profile_photo);
        }
      );
    }

    loadApplications().then(setApplications);
  }, []);

  const saveSettingsAndResume = () => {
    if (typeof chrome !== 'undefined' && chrome.storage?.local) {
      chrome.storage.local.set({
        gemini_api_key: apiKey,
        master_resume: masterResume,
        job_preferences: jobPreferences,
        profile_photo: profilePhoto,
      });
    }
    setSavedNotice('Currículo, preferências e configurações salvos!');
    setTimeout(() => setSavedNotice(''), 3000);
  };

  const handlePhotoUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') setProfilePhoto(reader.result);
    };
    reader.readAsDataURL(file);
  };

    const handleMasterResumeUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    setError('');
    setSavedNotice('');
    try {
      const extractedText = await extractTextFromResumeFile(file);
      if (!extractedText || extractedText.trim().length < 20) {
        setError('Não foi possível extrair texto legível deste arquivo. Tente outro formato ou cole no campo.');
        return;
      }
      setMasterResume(extractedText);
      setSavedNotice(`Arquivo "${file.name}" carregado no Currículo Mestre. Revise e clique em Salvar.`);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao ler arquivo do Currículo Mestre.'));
    }
  };

  const handleCaptureJob = async () => {
    setLoadingJob(true);
    setError('');
    setJob(null);
    setCompatibility(null);
    setResult(null);
    setJustRecordedNotice('');
    try {
      const extracted = await extractJobFromActiveTab();
      setJob(extracted);
      setJobUrlInput(extracted.url || '');
      setLoadingJob(false);

      if (apiKey.trim() && masterResume.trim()) {
        setLoadingCompat(true);
        try {
          const report = await evaluateJobCompatibility(
            apiKey,
            masterResume,
            extracted.title,
            extracted.company,
            extracted.description,
            jobPreferences
          );
          setCompatibility(report);
        } catch (compatErr: unknown) {
          setError(
            getErrorMessage(
              compatErr,
              'Vaga capturada, mas houve erro ao analisar a compatibilidade.'
            )
          );
        } finally {
          setLoadingCompat(false);
        }
      }
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao capturar vaga.'));
      setLoadingJob(false);
    }
  };

  const handleFetchJobByUrl = async () => {
    setLoadingJob(true);
    setError('');
    setJob(null);
    setCompatibility(null);
    setResult(null);
    setJustRecordedNotice('');
    try {
      const extracted = await extractJobFromUrl(jobUrlInput);
      setJob(extracted);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao carregar link da vaga.'));
    } finally {
      setLoadingJob(false);
    }
  };

  const handleEvaluateCompatibility = async () => {
    if (!job) {
      setError('Capture uma vaga ou insira o link primeiro.');
      return;
    }
    setLoadingCompat(true);
    setError('');
    try {
      const report = await evaluateJobCompatibility(
        apiKey,
        masterResume,
        job.title,
        job.company,
        job.description,
        jobPreferences
      );
      setCompatibility(report);
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao analisar compatibilidade da vaga.'));
    } finally {
      setLoadingCompat(false);
    }
  };

  const handleGenerateSuperCV = async () => {
    if (!job) {
      setError('Capture uma vaga primeiro.');
      return;
    }
    setLoadingAI(true);
    setError('');
    try {
      const aiOutput = await optimizeResumeWithAI(
        apiKey,
        masterResume,
        job.title,
        job.company,
        job.description,
        jobPreferences
      );
      setResult(aiOutput);
      setShowPrintConfig(false);
      setActiveTab('result');
    } catch (err: unknown) {
      setError(getErrorMessage(err, 'Erro ao gerar currículo com IA.'));
    } finally {
      setLoadingAI(false);
    }
  };

  const handleRecordSentJob = async () => {
    if (!job) return;
    const score = compatibility?.compatibilityScore ?? result?.matchScore;
    const novaCandidatura: TrackedApplication = {
      id: `app_${Date.now()}`,
      jobTitle: job.title,
      company: job.company,
      portal: job.portal,
      jobUrl: job.url || jobUrlInput,
      compatibilityScore: score,
      status: 'Aguardando retorno',
      appliedAt: new Date().toLocaleDateString('pt-BR'),
    };
    const { list } = await addOrUpdateApplication(novaCandidatura);
    setApplications(list);
    setJustRecordedNotice('Vaga registrada e salva como "Aguardando retorno"!');
    setTimeout(() => setJustRecordedNotice(''), 3000);
  };

  const handleOpenPrintPrompt = () => {
    setShowPrintConfig(true);
  };

  const handleSelectPhotoMode = (withPhoto: boolean) => {
    setIncludePhotoInPdf(withPhoto);
    if (withPhoto && !profilePhoto) {
      setError('Envie uma foto na aba Perfil para ela aparecer no PDF.');
    } else {
      setError('');
    }
  };

  const handleConfirmPrint = () => {
    if (!result) return;
    printResumeAsPDF(result.optimizedResume, {
      template: selectedTemplate,
      includePhoto: includePhotoInPdf,
      photoDataUrl: profilePhoto,
    });
    setShowPrintConfig(false);
  };

  const copyCoverLetter = () => {
    if (!result?.coverLetter) return;
    navigator.clipboard.writeText(result.coverLetter);
    setCopiedCover(true);
    setTimeout(() => setCopiedCover(false), 2500);
  };

  const getVerdictStyle = (verdict: JobCompatibilityReport['verdict']) => {
    if (verdict === 'PROSSEGUIR') {
      return { bg: '#f0fdf4', border: '#86efac', badgeBg: '#16a34a', text: '#14532d' };
    }
    if (verdict === 'AVALIAR_RESSALVAS') {
      return { bg: '#fffbeb', border: '#fcd34d', badgeBg: '#d97706', text: '#78350f' };
    }
    return { bg: '#fef2f2', border: '#fca5a5', badgeBg: '#dc2626', text: '#7f1d1d' };
  };

  const waitingCount = applications.filter((a) => a.status === 'Aguardando retorno').length;

  return (
    <div style={{ fontFamily: "'Segoe UI', sans-serif", color: '#0f172a', backgroundColor: '#f8fafc', minHeight: '100vh', display: 'flex', flexDirection: 'column' }}>
      {/* Cabeçalho */}
      <header style={{ backgroundColor: '#0f172a', color: '#fff', padding: '12px 14px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
            <img src="/icons/icon-48.png" alt="LS" style={{ width: '22px', height: '22px', borderRadius: '4px' }} />
            <strong style={{ fontSize: '15px', letterSpacing: '0.5px' }}>LS VITAE</strong>
          </div>
          <span style={{ fontSize: '10.5px', backgroundColor: '#1e293b', color: '#38bdf8', padding: '2px 8px', borderRadius: '12px' }}>
            {waitingCount} aguardando
          </span>
        </div>
      </header>

      {/* Navegação por Abas */}
      <nav style={{ display: 'grid', gridTemplateColumns: 'repeat(6, 1fr)', backgroundColor: '#fff', borderBottom: '1px solid #e2e8f0' }}>
        {[
          { id: 'job', label: 'Vaga', icon: Briefcase },
          { id: 'resume', label: 'Perfil', icon: FileText },
          { id: 'applied', label: 'Enviadas', icon: Send },
          { id: 'recommended', label: 'Recomendadas', icon: Compass },
          { id: 'result', label: 'Super CV', icon: Sparkles },
          { id: 'settings', label: 'Config', icon: Settings },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              onClick={() => setActiveTab(tab.id as TabType)}
              style={{
                padding: '9px 2px',
                border: 'none',
                borderBottom: active ? '2px solid #0284c7' : '2px solid transparent',
                backgroundColor: active ? '#f0f9ff' : 'transparent',
                color: active ? '#0284c7' : '#64748b',
                fontWeight: active ? 600 : 500,
                fontSize: '11px',
                cursor: 'pointer',
                display: 'flex',
                flexDirection: 'column',
                alignItems: 'center',
                gap: '3px',
              }}
            >
              <Icon size={14} />
              {tab.label}
            </button>
          );
        })}
      </nav>

      {/* Alertas Globais */}
      {error && (
        <div style={{ margin: '10px 14px 0', padding: '9px 10px', backgroundColor: '#fef2f2', border: '1px solid #fecaca', borderRadius: '8px', color: '#b91c1c', fontSize: '12px' }}>
          {error}
        </div>
      )}

      {savedNotice && (
        <div style={{ margin: '10px 14px 0', padding: '9px 10px', backgroundColor: '#f0fdf4', border: '1px solid #bbf7d0', borderRadius: '8px', color: '#15803d', fontSize: '12px' }}>
          {savedNotice}
        </div>
      )}

      {justRecordedNotice && (
        <div style={{ margin: '10px 14px 0', padding: '9px 10px', backgroundColor: '#eff6ff', border: '1px solid #bfdbfe', borderRadius: '8px', color: '#1d4ed8', fontSize: '12px' }}>
          {justRecordedNotice}
        </div>
      )}

      <main style={{ padding: '14px', flex: 1 }}>
        {/* ABA 1: VAGA */}
        {activeTab === 'job' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <button
              onClick={handleCaptureJob}
              disabled={loadingJob || loadingCompat}
              style={{
                width: '100%',
                padding: '11px',
                backgroundColor: '#0284c7',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
              }}
            >
              {loadingJob ? 'Extraindo dados...' : loadingCompat ? 'Analisando compatibilidade...' : '1. Capturar Vaga da Aba Atual'}
            </button>

            <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '9px 10px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '5px', fontSize: '11px', fontWeight: 600, color: '#475569', marginBottom: '5px' }}>
                <Link2 size={13} color="#0284c7" /> Ou insira o link da vaga (URL):
              </label>
              <div style={{ display: 'flex', gap: '6px' }}>
                <input
                  type="url"
                  value={jobUrlInput}
                  onChange={(e) => setJobUrlInput(e.target.value)}
                  placeholder="https://www.linkedin.com/jobs/view/..."
                  style={{
                    flex: 1,
                    padding: '7px 8px',
                    fontSize: '11.5px',
                    border: '1px solid #cbd5e1',
                    borderRadius: '6px',
                    boxSizing: 'border-box',
                  }}
                />
                <button
                  onClick={handleFetchJobByUrl}
                  disabled={loadingJob || loadingCompat}
                  style={{
                    padding: '7px 11px',
                    backgroundColor: '#0f172a',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                  }}
                >
                  Abrir Link
                </button>
              </div>
            </div>

            {job && (
              <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
                <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px' }}>
                  <span style={{ fontSize: '11px', backgroundColor: '#e0f2fe', color: '#0369a1', padding: '2px 8px', borderRadius: '4px', fontWeight: 600 }}>
                    {job.portal}
                  </span>
                  <button
                    onClick={handleRecordSentJob}
                    style={{
                      backgroundColor: '#eff6ff',
                      color: '#1d4ed8',
                      border: '1px solid #bfdbfe',
                      borderRadius: '6px',
                      padding: '4px 8px',
                      fontSize: '11px',
                      fontWeight: 600,
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '4px',
                    }}
                  >
                    <Send size={11} /> Registrar Envio
                  </button>
                </div>

                <input
                  value={job.title}
                  onChange={(e) => setJob({ ...job, title: e.target.value })}
                  placeholder="Cargo da vaga"
                  style={{ width: '100%', marginTop: '8px', padding: '6px 8px', fontWeight: 600, fontSize: '13.5px', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }}
                />
                <input
                  value={job.company}
                  onChange={(e) => setJob({ ...job, company: e.target.value })}
                  placeholder="Nome da empresa"
                  style={{ width: '100%', marginTop: '6px', padding: '6px 8px', fontSize: '12px', color: '#475569', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }}
                />
                <input
                  value={job.url}
                  onChange={(e) => setJob({ ...job, url: e.target.value })}
                  placeholder="Link da vaga (salvo no histórico)"
                  style={{ width: '100%', marginTop: '6px', padding: '6px 8px', fontSize: '11.5px', color: '#0284c7', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }}
                />

                <label style={{ display: 'block', fontSize: '11px', fontWeight: 600, color: '#64748b', marginTop: '10px', marginBottom: '4px' }}>
                  Descrição da vaga ({job.description.length} caracteres):
                </label>
                <textarea
                  value={job.description}
                  onChange={(e) => setJob({ ...job, description: e.target.value })}
                  rows={5}
                  style={{ width: '100%', fontSize: '12px', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }}
                />

                <button
                  onClick={handleEvaluateCompatibility}
                  disabled={loadingCompat}
                  style={{
                    width: '100%',
                    marginTop: '10px',
                    padding: '11px',
                    backgroundColor: '#0f172a',
                    color: '#fff',
                    border: 'none',
                    borderRadius: '8px',
                    fontWeight: 600,
                    fontSize: '13px',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    gap: '8px',
                  }}
                >
                  <Compass size={16} color="#38bdf8" />
                  {loadingCompat ? 'Avaliando perfil e preferências...' : '2. Analisar Compatibilidade & Chance'}
                </button>
              </div>
            )}

            {compatibility && (() => {
              const style = getVerdictStyle(compatibility.verdict);
              return (
                <div
                  style={{
                    backgroundColor: style.bg,
                    border: `1.5px solid ${style.border}`,
                    borderRadius: '10px',
                    padding: '12px',
                    display: 'flex',
                    flexDirection: 'column',
                    gap: '10px',
                  }}
                >
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                    <span
                      style={{
                        backgroundColor: style.badgeBg,
                        color: '#fff',
                        fontSize: '11px',
                        fontWeight: 700,
                        padding: '3px 9px',
                        borderRadius: '999px',
                      }}
                    >
                      {compatibility.verdictLabel}
                    </span>
                    <div style={{ textAlign: 'right' }}>
                      <span style={{ fontSize: '17px', fontWeight: 800, color: style.text }}>
                        {compatibility.compatibilityScore}%
                      </span>
                      <div style={{ fontSize: '10.5px', fontWeight: 600, color: style.text }}>
                        Chance: {compatibility.chanceLevel}
                      </div>
                    </div>
                  </div>

                  <p style={{ margin: 0, fontSize: '12px', lineHeight: 1.45, color: style.text, fontWeight: 500 }}>
                    {compatibility.recommendation}
                  </p>

                  {compatibility.strengthsForJob.length > 0 && (
                    <div style={{ backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: '7px', padding: '8px 10px' }}>
                      <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#15803d', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        <CheckCircle2 size={13} /> O que favorece seu perfil e preferências:
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '11.5px', color: '#1e293b' }}>
                        {compatibility.strengthsForJob.map((item, idx) => (
                          <li key={idx} style={{ marginBottom: '2px' }}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  {compatibility.blockersOrGaps.length > 0 && (
                    <div style={{ backgroundColor: 'rgba(255,255,255,0.75)', borderRadius: '7px', padding: '8px 10px' }}>
                      <div style={{ fontSize: '11.5px', fontWeight: 700, color: '#b91c1c', marginBottom: '4px', display: 'flex', alignItems: 'center', gap: '4px' }}>
                        {compatibility.verdict === 'PULAR_VAGA' ? <XCircle size={13} /> : <AlertTriangle size={13} />}
                        Conflitos, exigências ou pontos de atenção:
                      </div>
                      <ul style={{ margin: 0, paddingLeft: '16px', fontSize: '11.5px', color: '#1e293b' }}>
                        {compatibility.blockersOrGaps.map((item, idx) => (
                          <li key={idx} style={{ marginBottom: '2px' }}>{item}</li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <div style={{ display: 'flex', flexDirection: 'column', gap: '6px' }}>
                    <button
                      onClick={handleGenerateSuperCV}
                      disabled={loadingAI}
                      style={{
                        width: '100%',
                        padding: '11px',
                        backgroundColor: compatibility.verdict === 'PULAR_VAGA' ? '#475569' : '#16a34a',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '8px',
                        fontWeight: 600,
                        fontSize: '12.5px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                      }}
                    >
                      <Sparkles size={15} />
                      {loadingAI
                        ? 'Gerando Super Currículo...'
                        : compatibility.verdict === 'PULAR_VAGA'
                        ? 'Gerar Currículo Mesmo Assim'
                        : 'Prosseguir e Gerar Super Currículo'}
                      {!loadingAI && <ArrowRight size={14} />}
                    </button>

                    <button
                      onClick={handleRecordSentJob}
                      style={{
                        width: '100%',
                        padding: '8px',
                        backgroundColor: '#ffffff',
                        color: '#1e293b',
                        border: '1px solid #cbd5e1',
                        borderRadius: '8px',
                        fontWeight: 600,
                        fontSize: '11.5px',
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'center',
                        gap: '6px',
                      }}
                    >
                      <Send size={13} /> Já enviei currículo — registrar como "Aguardando retorno"
                    </button>
                  </div>
                </div>
              );
            })()}
          </div>
        )}

        {/* ABA 2: PERFIL */}
        {activeTab === 'resume' && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px', display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
              <span style={{ fontSize: '12px', fontWeight: 600, color: '#0f172a' }}>
                Currículo no PDF:
              </span>
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => handleSelectPhotoMode(true)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid #cbd5e1',
                    backgroundColor: includePhotoInPdf ? '#0284c7' : '#fff',
                    color: includePhotoInPdf ? '#fff' : '#475569',
                  }}
                >
                  Com foto
                </button>
                <button
                  type="button"
                  onClick={() => handleSelectPhotoMode(false)}
                  style={{
                    padding: '5px 10px',
                    borderRadius: '6px',
                    fontSize: '11.5px',
                    fontWeight: 600,
                    cursor: 'pointer',
                    border: '1px solid #cbd5e1',
                    backgroundColor: !includePhotoInPdf ? '#0f172a' : '#fff',
                    color: !includePhotoInPdf ? '#fff' : '#475569',
                  }}
                >
                  Sem foto
                </button>
              </div>
            </div>

            <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '10px' }}>
              <div style={{ display: 'flex', gap: '6px' }}>
                <label style={{ backgroundColor: '#e0f2fe', color: '#0369a1', padding: '6px 9px', borderRadius: '6px', fontSize: '11px', fontWeight: 600, cursor: 'pointer' }}>
                  {profilePhoto ? 'Trocar' : 'Enviar'}
                  <input type="file" accept="image/*" onChange={handlePhotoUpload} style={{ display: 'none' }} />
                </label>
                {profilePhoto && (
                  <button
                    onClick={() => setProfilePhoto('')}
                    title="Remover foto"
                    style={{ backgroundColor: '#fee2e2', color: '#b91c1c', border: 'none', borderRadius: '6px', padding: '6px', cursor: 'pointer' }}
                  >
                    <Trash2 size={14} />
                  </button>
                )}
              </div>
            </div>

            <div style={{ backgroundColor: '#fff', border: '1px solid #cbd5e1', borderRadius: '8px', padding: '10px' }}>
              <label style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px', fontWeight: 700, color: '#0f172a', marginBottom: '4px' }}>
                <SlidersHorizontal size={14} color="#0284c7" />
                Preferências de Vagas (Consultadas em toda avaliação)
              </label>
              <textarea
                value={jobPreferences}
                onChange={(e) => setJobPreferences(e.target.value)}
                placeholder="Liste aqui seus critérios obrigatórios: cargos desejados, modelo remoto/híbrido/presencial, localidade, faixa salarial, etc."
                rows={4}
                style={{ width: '100%', fontSize: '11.5px', padding: '8px', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }}
              />
            </div>

            <div>
              <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', gap: '8px', marginBottom: '4px' }}>
                <label style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
                  Currículo Mestre (Base Completa)
                </label>
                <label
                  style={{
                    fontSize: '11px',
                    fontWeight: 600,
                    color: '#0284c7',
                    backgroundColor: '#f0f9ff',
                    border: '1px solid #bae6fd',
                    borderRadius: '6px',
                    padding: '3px 8px',
                    cursor: 'pointer',
                  }}
                >
                  Enviar arquivo (.pdf, .docx, .txt, .md)
                  <input
                    type="file"
                    accept=".pdf,.docx,.txt,.md,text/plain,application/pdf,application/vnd.openxmlformats-officedocument.wordprocessingml.document"
                    onChange={handleMasterResumeUpload}
                    style={{ display: 'none' }}
                  />
                </label>
              </div>
              <textarea
                value={masterResume}
                onChange={(e) => setMasterResume(e.target.value)}
                placeholder="Cole aqui todas as suas informações: contatos, resumo, experiências, formações e cursos..."
                rows={9}
                style={{ width: '100%', fontSize: '12px', padding: '9px', border: '1px solid #cbd5e1', borderRadius: '8px', boxSizing: 'border-box' }}
              />
            </div>

            <button
              onClick={saveSettingsAndResume}
              style={{
                width: '100%',
                padding: '11px',
                backgroundColor: '#0f172a',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: 600,
                fontSize: '13px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <Save size={15} /> Salvar Currículo e Preferências
            </button>
          </div>
        )}

        {/* ABA 3: ENVIADAS */}
        {activeTab === 'applied' && (
          <SentApplicationsTab
            applications={applications}
            onApplicationsChange={setApplications}
          />
        )}
        {/* ABA 3B: VAGAS RECOMENDADAS (E-MAIL) */}
        {activeTab === 'recommended' && (
          <RecommendedJobsTab
            apiKey={apiKey}
            masterResume={masterResume}
            jobPreferences={jobPreferences}
          />
        )}

        {/* ABA 4: SUPER CV */}
        {activeTab === 'result' && (
          <div>
            {!result ? (
              <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '16px', textAlign: 'center', color: '#64748b', fontSize: '12px' }}>
                Capture uma vaga e gere seu currículo otimizado na aba <strong>Vaga</strong>.
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '10px' }}>
                <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '8px' }}>
                    <strong style={{ fontSize: '13px' }}>Aderência ATS: {result.matchScore}%</strong>
                    <button
                      onClick={handleOpenPrintPrompt}
                      style={{
                        backgroundColor: '#0284c7',
                        color: '#fff',
                        border: 'none',
                        borderRadius: '6px',
                        padding: '6px 10px',
                        fontSize: '11.5px',
                        fontWeight: 600,
                        cursor: 'pointer',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '5px',
                      }}
                    >
                      <Download size={13} /> Baixar PDF
                    </button>
                  </div>

                {showPrintConfig && (
                  <div
                    style={{
                      backgroundColor: '#f8fafc',
                      border: '1px solid #cbd5e1',
                      borderRadius: '8px',
                      padding: '10px',
                      marginBottom: '10px',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '8px',
                    }}
                  >
                  <div style={{ fontSize: '11.5px', fontWeight: 700, display: 'flex', alignItems: 'center', gap: '5px' }}>
                    <LayoutTemplate size={13} /> Modelo e Foto do PDF
                  </div>

                  <select
                    value={selectedTemplate}
                    onChange={(e) => setSelectedTemplate(e.target.value as ResumeTemplateId)}
                    style={{ padding: '6px 8px', fontSize: '11.5px', borderRadius: '6px', border: '1px solid #cbd5e1' }}
                  >
                    <option value="executive">Executivo</option>
                    <option value="modern">Moderno</option>
                    <option value="minimal">Minimalista</option>
                  </select>

                  <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '6px', flexWrap: 'wrap' }}>
                    <span style={{ fontSize: '11.5px', fontWeight: 600, color: '#334155' }}>
                      Foto no currículo:
                    </span>

                    <div style={{ display: 'flex', gap: '6px', alignItems: 'center', flexWrap: 'wrap' }}>
                      <button
                        type="button"
                        onClick={() => {
                          setIncludePhotoInPdf(true);
                          if (!profilePhoto) {
                            setError('Clique em "Subir foto" para escolher a imagem do PDF.');
                          } else {
                            setError('');
                          }
                        }}
                        style={{
                          padding: '4px 9px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: '1px solid #cbd5e1',
                          backgroundColor: includePhotoInPdf ? '#0284c7' : '#fff',
                          color: includePhotoInPdf ? '#fff' : '#475569',
                        }}
                      >
                        Com foto
                      </button>

                      <button
                        type="button"
                        onClick={() => {
                          setIncludePhotoInPdf(false);
                          setError('');
                        }}
                        style={{
                          padding: '4px 9px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          border: '1px solid #cbd5e1',
                          backgroundColor: !includePhotoInPdf ? '#0f172a' : '#fff',
                          color: !includePhotoInPdf ? '#fff' : '#475569',
                        }}
                      >
                        Sem foto
                      </button>

                      <label
                        style={{
                          padding: '4px 9px',
                          borderRadius: '6px',
                          fontSize: '11px',
                          fontWeight: 600,
                          cursor: 'pointer',
                          backgroundColor: '#e0f2fe',
                          color: '#0369a1',
                          border: '1px solid #bae6fd',
                        }}
                      >
                        {profilePhoto ? 'Trocar foto' : 'Subir foto'}
                        <input
                          type="file"
                          accept="image/*"
                          onChange={(e) => {
                            handlePhotoUpload(e);
                            setIncludePhotoInPdf(true);
                            setError('');
                          }}
                          style={{ display: 'none' }}
                        />
                      </label>
                    </div>
                  </div>

                  {profilePhoto && includePhotoInPdf && (
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', backgroundColor: '#fff', padding: '6px 8px', borderRadius: '6px', border: '1px solid #e2e8f0' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                        <img
                          src={profilePhoto}
                          alt="Foto selecionada"
                          style={{ width: '28px', height: '28px', borderRadius: '50%', objectFit: 'cover' }}
                        />
                        <span style={{ fontSize: '11px', color: '#15803d', fontWeight: 600 }}>
                          Foto pronta para o PDF
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => {
                          setProfilePhoto('');
                          setIncludePhotoInPdf(false);
                        }}
                        style={{
                          backgroundColor: '#fee2e2',
                          color: '#b91c1c',
                          border: 'none',
                          borderRadius: '5px',
                          padding: '3px 7px',
                          fontSize: '10.5px',
                          fontWeight: 600,
                          cursor: 'pointer',
                        }}
                      >
                        Remover
                      </button>
                    </div>
                  )}

                  {includePhotoInPdf && !profilePhoto && (
                    <div style={{ fontSize: '10.5px', color: '#b45309' }}>
                      Nenhuma foto enviada — clique em <strong>Subir foto</strong> para selecionar uma imagem.
                    </div>
                  )}

                  <button
                    onClick={handleConfirmPrint}
                    style={{
                      padding: '7px',
                      backgroundColor: '#16a34a',
                      color: '#fff',
                      border: 'none',
                      borderRadius: '6px',
                      fontSize: '11.5px',
                      fontWeight: 600,
                      cursor: 'pointer',
                    }}
                  >
                    Gerar PDF Agora
                  </button>
                  </div>
                )}

                  <div
                    style={{
                      whiteSpace: 'pre-wrap',
                      fontFamily: 'inherit',
                      fontSize: '11.5px',
                      backgroundColor: '#f8fafc',
                      padding: '10px',
                      borderRadius: '6px',
                      border: '1px solid #e2e8f0',
                      maxHeight: '260px',
                      overflowY: 'auto',
                      lineHeight: 1.45,
                    }}
                  >
                    {result.optimizedResume.fullName && (
                      <div style={{ fontWeight: 700, fontSize: '13px', color: '#0f172a' }}>
                        {result.optimizedResume.fullName}
                      </div>
                    )}
                    {result.optimizedResume.targetRole && (
                      <div style={{ fontWeight: 600, color: '#0284c7', marginBottom: '4px' }}>
                        {result.optimizedResume.targetRole}
                      </div>
                    )}
                    {result.optimizedResume.contactInfo && (
                      <div style={{ color: '#475569', marginBottom: '8px' }}>
                        {result.optimizedResume.contactInfo}
                      </div>
                    )}
                    {result.optimizedResume.professionalSummary && (
                      <div style={{ marginBottom: '8px' }}>
                        <strong>Resumo:</strong> {result.optimizedResume.professionalSummary}
                      </div>
                    )}
                    {Array.isArray(result.optimizedResume.coreSkills) && result.optimizedResume.coreSkills.length > 0 && (
                      <div style={{ marginBottom: '8px' }}>
                        <strong>Competências:</strong> {result.optimizedResume.coreSkills.join(' • ')}
                      </div>
                    )}
                    {Array.isArray(result.optimizedResume.experiences) && result.optimizedResume.experiences.length > 0 && (
                      <div style={{ marginBottom: '8px' }}>
                        <strong>Experiências:</strong>
                        {result.optimizedResume.experiences.map((exp, i) => (
                          <div key={i} style={{ marginTop: '4px' }}>
                            <div>
                              <strong>{exp.role}</strong> — {exp.company} ({exp.period})
                            </div>
                            {Array.isArray(exp.highlights) && exp.highlights.length > 0 && (
                              <ul style={{ margin: '2px 0 0 16px', padding: 0 }}>
                                {exp.highlights.map((h, j) => (
                                  <li key={j}>{h}</li>
                                ))}
                              </ul>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                    {Array.isArray(result.optimizedResume.education) && result.optimizedResume.education.length > 0 && (
                      <div style={{ marginBottom: '6px' }}>
                        <strong>Formação:</strong> {result.optimizedResume.education.join(' | ')}
                      </div>
                    )}
                    {Array.isArray(result.optimizedResume.certifications) && result.optimizedResume.certifications.length > 0 && (
                      <div>
                        <strong>Certificações:</strong> {result.optimizedResume.certifications.join(' | ')}
                      </div>
                    )}
                  </div>

                  {result.coverLetter && (
                    <div style={{ marginTop: '10px', backgroundColor: '#f8fafc', border: '1px solid #e2e8f0', borderRadius: '6px', padding: '10px' }}>
                      <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '6px' }}>
                        <strong style={{ fontSize: '12px' }}>Carta de apresentação</strong>
                        <button
                          onClick={copyCoverLetter}
                          style={{
                            border: 'none',
                            backgroundColor: '#e0f2fe',
                            color: '#0369a1',
                            borderRadius: '6px',
                            padding: '5px 8px',
                            fontSize: '11px',
                            fontWeight: 600,
                            cursor: 'pointer',
                            display: 'flex',
                            alignItems: 'center',
                            gap: '4px',
                          }}
                        >
                          {copiedCover ? <Check size={12} /> : <Copy size={12} />}
                          {copiedCover ? 'Copiada' : 'Copiar'}
                        </button>
                      </div>
                      <div style={{ whiteSpace: 'pre-wrap', fontSize: '11.5px', lineHeight: 1.45, color: '#334155' }}>
                        {result.coverLetter}
                      </div>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}

        {/* ABA 5: CONFIGURAÇÕES */}
        {activeTab === 'settings' && (
          <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px', display: 'flex', flexDirection: 'column', gap: '10px' }}>
            <div>
              <label style={{ display: 'block', fontSize: '12px', fontWeight: 700, marginBottom: '4px' }}>
                Chave da API Gemini
              </label>
              <input
                type="password"
                value={apiKey}
                onChange={(e) => setApiKey(e.target.value)}
                placeholder="AIza..."
                style={{ width: '100%', padding: '8px', fontSize: '12px', border: '1px solid #cbd5e1', borderRadius: '6px', boxSizing: 'border-box' }}
              />
            </div>

            <button
              onClick={saveSettingsAndResume}
              style={{
                width: '100%',
                padding: '10px',
                backgroundColor: '#0f172a',
                color: '#fff',
                border: 'none',
                borderRadius: '8px',
                fontWeight: 600,
                fontSize: '12.5px',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
                gap: '6px',
              }}
            >
              <Save size={15} /> Salvar Configurações
            </button>
          </div>
        )}
      </main>
    </div>
  );
}





