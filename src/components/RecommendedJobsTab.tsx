import React, { useState } from 'react';
import { ExternalLink, Mail, RefreshCw } from 'lucide-react';
import {
  fetchJobAlertsFromGmail,
  getGmailAuthToken,
  type EmailJobOpportunity,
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
  const [jobs, setJobs] = useState<EmailJobOpportunity[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const loadRecommendedJobs = async () => {
    setLoading(true);
    setError('');
    try {
      const token = await getGmailAuthToken();
      const opportunities = await fetchJobAlertsFromGmail(token, 12);

      const keywords = `${jobPreferences} ${masterResume}`
        .toLowerCase()
        .split(/[^a-zA-Z0-9À-ÿ]+/)
        .filter((word) => word.length >= 4);

      const ranked = keywords.length
        ? [...opportunities].sort((a, b) => {
            const score = (job: EmailJobOpportunity) =>
              keywords.reduce(
                (total, word) =>
                  total +
                  (`${job.title} ${job.company} ${job.snippet}`.toLowerCase().includes(word)
                    ? 1
                    : 0),
                0
              );
            return score(b) - score(a);
          })
        : opportunities;

      setJobs(ranked);
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Não foi possível buscar vagas no Gmail.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      <div style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}>
        <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: '8px' }}>
          <div>
            <strong style={{ fontSize: '13px', display: 'flex', alignItems: 'center', gap: '6px' }}>
              <Mail size={15} color="#0284c7" /> Vagas encontradas no Gmail
            </strong>
            <div style={{ marginTop: '4px', fontSize: '11px', color: '#64748b' }}>
              Busca alertas de vagas individuais das últimas 24 horas.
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

      {jobs.map((job) => (
        <article
          key={job.id}
          style={{ backgroundColor: '#fff', border: '1px solid #e2e8f0', borderRadius: '8px', padding: '12px' }}
        >
          <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
            <div style={{ minWidth: 0 }}>
              <strong style={{ display: 'block', fontSize: '13px', color: '#0f172a' }}>{job.title}</strong>
              <div style={{ marginTop: '3px', fontSize: '11px', color: '#64748b' }}>
                {job.company} · {job.source} {job.date ? `· ${job.date}` : ''}
              </div>
            </div>
            {job.applyUrl && (
              <a
                href={job.applyUrl}
                target="_blank"
                rel="noopener noreferrer"
                style={{ color: '#0284c7', flexShrink: 0 }}
                title="Abrir oportunidade"
              >
                <ExternalLink size={16} />
              </a>
            )}
          </div>
          {job.snippet && (
            <p style={{ margin: '8px 0 0', fontSize: '11px', lineHeight: 1.45, color: '#475569' }}>
              {job.snippet}
            </p>
          )}
        </article>
      ))}
    </div>
  );
};
