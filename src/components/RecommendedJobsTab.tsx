import React, { useState } from 'react';
import { CheckCircle2, ExternalLink, Mail, RefreshCw } from 'lucide-react';
import {
  fetchRecommendedJobsFromGmail,
  getGmailAuthToken,
  markJobAsDismissed,
  type RecommendedJob,
} from '../utils/gmailChecker';

interface RecommendedJobsTabProps {
  apiKey: string;
  masterResume: string;
  jobPreferences: string;
}

export const RecommendedJobsTab: React.FC<RecommendedJobsTabProps> = ({
  masterResume,
  jobPreferences,
}) => {
  const [jobs, setJobs] = useState<RecommendedJob[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [dismissingJobId, setDismissingJobId] = useState<string | null>(null);

  const loadRecommendedJobs = async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getGmailAuthToken(true);
      const profileContext = `${jobPreferences}\n${masterResume}`.trim();
      const opportunities = await fetchRecommendedJobsFromGmail(token, profileContext);

      setJobs(opportunities.slice(0, 12));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível buscar vagas no Gmail.');
    } finally {
      setLoading(false);
    }
  };

  const handleMarkApplied = async (job: RecommendedJob) => {
    setDismissingJobId(job.id);
    setError('');
    try {
      await markJobAsDismissed(job, 'applied');
      setJobs((currentJobs) => currentJobs.filter((currentJob) => currentJob.id !== job.id));
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível marcar a vaga como aplicada.');
    } finally {
      setDismissingJobId(null);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div>
            <strong style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Mail size={15} color="#0284c7" /> Vagas remotas encontradas no Gmail
            </strong>
            <div style={{ marginTop: '4px', fontSize: '11px', color: '#64748b' }}>
              Alertas individuais das últimas 24h filtrados e ranqueados pelo seu perfil.
            </div>
          </div>
          <button
            type="button"
            onClick={loadRecommendedJobs}
            disabled={loading}
            style={{
              border: 'none',
              borderRadius: '7px',
              backgroundColor: '#0284c7',
              color: '#fff',
              padding: '8px 10px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: loading ? 'default' : 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '5px',
            }}
          >
            <RefreshCw size={13} />
            {loading ? 'Buscando...' : 'Buscar vagas'}
          </button>
        </div>
      </div>

      {error && (
        <div style={{ padding: '10px', borderRadius: '8px', backgroundColor: '#fef2f2', color: '#991b1b', fontSize: '12px' }}>
          {error}
        </div>
      )}

      {!loading && !error && jobs.length === 0 && (
        <div style={{ padding: '16px', border: '1px solid #e2e8f0', borderRadius: '8px', backgroundColor: '#fff', color: '#64748b', textAlign: 'center', fontSize: '12px' }}>
          Clique em “Buscar vagas” para consultar seu Gmail.
        </div>
      )}

      {jobs.map((job) => {
        const isDirectLink = Boolean(job.url && job.url !== job.emailUrl);
        const targetUrl = isDirectLink ? job.url : job.emailUrl;
        return (
          <article
            key={job.id}
            style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}
          >
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ minWidth: 0 }}>
                <strong style={{ display: 'block', fontSize: '13px', color: '#0f172a' }}>{job.title}</strong>
                {job.matchedKeywords.length > 0 && (
                  <div style={{ fontSize: 11, color: '#64748b', marginTop: 4 }}>
                    Compatível com: {job.matchedKeywords.join(', ')}
                  </div>
                )}
                <div style={{ marginTop: '3px', fontSize: '11px', color: '#64748b' }}>
                  {job.company} · {job.source} {job.date ? `· ${job.date}` : ''}
                </div>
                <span
                  style={{
                    display: 'inline-block',
                    marginTop: '6px',
                    padding: '2px 8px',
                    borderRadius: 999,
                    fontSize: 12,
                    fontWeight: 700,
                    background: job.matchScore >= 70 ? '#dcfce7' : job.matchScore >= 40 ? '#fef3c7' : '#f1f5f9',
                    color: job.matchScore >= 70 ? '#166534' : job.matchScore >= 40 ? '#92400e' : '#334155',
                  }}
                >
                  {job.matchScore}% match
                </span>
              </div>
              {targetUrl && (
                <a
                  href={targetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  style={{ color: isDirectLink ? '#0284c7' : '#64748b', flexShrink: 0 }}
                  title={isDirectLink ? 'Abrir vaga direta' : 'Link de vaga indisponível; abrir e-mail no Gmail'}
                  aria-label={isDirectLink ? 'Abrir vaga direta' : 'Abrir e-mail original no Gmail'}
                >
                  {isDirectLink ? <ExternalLink size={16} /> : <Mail size={16} />}
                </a>
              )}
            </div>
            {job.snippet && (
              <p style={{ margin: '8px 0 0', fontSize: '11px', lineHeight: 1.45, color: '#475569' }}>
                {job.snippet}
              </p>
            )}
            <div style={{ marginTop: '10px', display: 'flex', justifyContent: 'flex-end' }}>
              <button
                type="button"
                onClick={() => handleMarkApplied(job)}
                disabled={dismissingJobId === job.id}
                style={{
                  border: '1px solid #bbf7d0',
                  borderRadius: '6px',
                  backgroundColor: '#f0fdf4',
                  color: '#166534',
                  padding: '5px 9px',
                  fontSize: '11px',
                  fontWeight: 600,
                  cursor: dismissingJobId === job.id ? 'default' : 'pointer',
                  display: 'flex',
                  alignItems: 'center',
                  gap: '5px',
                }}
                title="Marcar como vista e já candidatada para não aparecer novamente"
              >
                <CheckCircle2 size={13} />
                {dismissingJobId === job.id ? 'Salvando...' : 'Já me candidatei / Ocultar'}
              </button>
            </div>
          </article>
        );
      })}
    </div>
  );
};