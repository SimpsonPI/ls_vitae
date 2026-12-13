import React, { useEffect, useState } from 'react';
import {
  FolderCheck,
  Save,
  RotateCcw,
  FolderOpen,
  Plus,
  Search,
  Trash2,
  ExternalLink,
  CheckCircle2,
  Building2,
} from 'lucide-react';
import {
  getFolderSyncStatus,
  saveApplicationsToFolder,
  chooseFolderAndSave,
  restoreApplicationsFromFolder,
  addOrUpdateApplication,
  deleteApplication,
} from '../utils/applicationTracker';
import type {
  TrackedApplication,
  ApplicationStatus,
  FolderSyncState,
} from '../utils/applicationTracker';

interface SentApplicationsTabProps {
  applications: TrackedApplication[];
  onApplicationsChange: (updated: TrackedApplication[]) => void;
}

export const SentApplicationsTab: React.FC<SentApplicationsTabProps> = ({
  applications,
  onApplicationsChange,
}) => {
  const [folderState, setFolderState] = useState<FolderSyncState>('not_configured');
  const [folderName, setFolderName] = useState<string>('');
  const [syncMessage, setSyncMessage] = useState<string>('');
  const [syncError, setSyncError] = useState<string>('');
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Formulário de nova candidatura manual
  const [showNewForm, setShowNewForm] = useState<boolean>(false);
  const [newTitle, setNewTitle] = useState<string>('');
  const [newCompany, setNewCompany] = useState<string>('');
  const [newPortal, setNewPortal] = useState<string>('');
  const [newUrl, setNewUrl] = useState<string>('');
  const [newNotes, setNewNotes] = useState<string>('');

  const refreshFolderStatus = async () => {
    const status = await getFolderSyncStatus();
    setFolderState(status.state);
    setFolderName(status.folderName);
  };

  useEffect(() => {
    refreshFolderStatus();
  }, []);

  const handleSaveAllToFolder = async (customList?: TrackedApplication[], label?: string) => {
    setIsSaving(true);
    setSyncError('');
    try {
      const targetList = customList ?? applications;
      const res = await saveApplicationsToFolder(targetList, true);
      if (res.saved) {
        const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
        setSyncMessage(
          label
            ? `${label} salvo na pasta "${res.folderName}" às ${hora}!`
            : `${targetList.length} candidatura(s) salva(s) na pasta "${res.folderName}" às ${hora}!`
        );
        await refreshFolderStatus();
      } else if (res.error) {
        setSyncError(res.error);
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setSyncError(err?.message || 'Não foi possível salvar na pasta.');
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleRestoreFromFolder = async () => {
    setSyncError('');
    try {
      const res = await restoreApplicationsFromFolder();
      if (res.restored) {
        onApplicationsChange(res.applications);
        setSyncMessage(
          `${res.applications.length} candidatura(s) restaurada(s) da pasta "${res.folderName}".`
        );
        await refreshFolderStatus();
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setSyncError(err?.message || 'Arquivo ls-vitae-candidaturas.json não encontrado na pasta.');
      }
    }
  };

  const handleChangeFolder = async () => {
    setSyncError('');
    try {
      const res = await chooseFolderAndSave(applications);
      if (res.saved) {
        setSyncMessage(`Pasta alterada para "${res.folderName}" e candidaturas salvas!`);
        await refreshFolderStatus();
      }
    } catch (err: any) {
      if (err?.name !== 'AbortError') {
        setSyncError(err?.message || 'Erro ao selecionar nova pasta.');
      }
    }
  };

  const handleCreateManualApplication = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newCompany.trim()) return;

    const newApp: TrackedApplication = {
      id: `app_${Date.now()}`,
      jobTitle: newTitle.trim(),
      company: newCompany.trim(),
      portal: newPortal.trim() || 'Cadastro Manual',
      jobUrl: newUrl.trim(),
      status: 'Aguardando retorno',
      appliedAt: new Date().toLocaleDateString('pt-BR'),
      notes: newNotes.trim(),
    };

    const { list } = await addOrUpdateApplication(newApp);
    onApplicationsChange(list);

    setNewTitle('');
    setNewCompany('');
    setNewPortal('');
    setNewUrl('');
    setNewNotes('');
    setShowNewForm(false);

    // Tenta gravar imediatamente na pasta também
    await handleSaveAllToFolder(list, `"${newApp.jobTitle}"`);
  };

  const handleUpdateField = async (
    app: TrackedApplication,
    patch: Partial<TrackedApplication>
  ) => {
    const updatedApp = { ...app, ...patch };
    const { list, folderResult } = await addOrUpdateApplication(updatedApp);
    onApplicationsChange(list);
    if (folderResult.saved) {
      const hora = new Date().toLocaleTimeString('pt-BR', { hour: '2-digit', minute: '2-digit' });
      setSyncMessage(`Atualizado e gravado na pasta "${folderResult.folderName}" às ${hora}.`);
    }
  };

  const handleDelete = async (id: string) => {
    const { list } = await deleteApplication(id);
    onApplicationsChange(list);
    setSyncMessage('Candidatura removida. Clique em "Salvar na Pasta" para atualizar o arquivo.');
  };

  const openGmailSearch = (company: string, jobTitle: string) => {
    const cleanCompany =
      company && !company.toLowerCase().includes('não identificada') ? company.trim() : '';
    const cleanTitle = jobTitle.split('-')[0].trim();
    const query = cleanCompany ? `${cleanCompany}` : cleanTitle;
    const url = `https://mail.google.com/mail/u/0/#search/${encodeURIComponent(query)}`;
    window.open(url, '_blank', 'noopener,noreferrer');
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: '12px' }}>
      {/* PAINEL PRINCIPAL DA PASTA LOCAL */}
      <div
        style={{
          background: '#f8fafc',
          border: folderState === 'connected' ? '1px solid #86efac' : '1px solid #fcd34d',
          borderRadius: '10px',
          padding: '12px',
        }}
      >
        <div
          style={{
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            marginBottom: '8px',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '6px', fontSize: '12px' }}>
            {folderState === 'connected' ? (
              <>
                <FolderCheck size={16} color="#16a34a" />
                <span style={{ fontWeight: 600, color: '#15803d' }}>
                  Pasta ativa: {folderName}
                </span>
              </>
            ) : (
              <>
                <FolderOpen size={16} color="#d97706" />
                <span style={{ fontWeight: 600, color: '#b45309' }}>
                  {folderState === 'needs_permission'
                    ? `Pasta "${folderName}" aguardando autorização`
                    : 'Nenhuma pasta vinculada ainda'}
                </span>
              </>
            )}
          </div>

          <button
            type="button"
            onClick={handleChangeFolder}
            title="Escolher outra pasta no computador"
            style={{
              background: 'transparent',
              border: 'none',
              color: '#64748b',
              fontSize: '11px',
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
              textDecoration: 'underline',
            }}
          >
            <FolderOpen size={12} />
            Trocar pasta
          </button>
        </div>

        {/* BOTÕES PRINCIPAIS: SALVAR NA PASTA + RESTAURAR + NOVA VAGA */}
        <div style={{ display: 'flex', gap: '6px', flexWrap: 'wrap' }}>
          <button
            type="button"
            disabled={isSaving}
            onClick={() => handleSaveAllToFolder()}
            style={{
              flex: 2,
              minWidth: '145px',
              background: '#16a34a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 10px',
              fontSize: '12px',
              fontWeight: 700,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '6px',
            }}
          >
            <Save size={15} />
            {isSaving ? 'Salvando...' : 'Salvar na Pasta'}
          </button>

          <button
            type="button"
            onClick={handleRestoreFromFolder}
            style={{
              flex: 1,
              minWidth: '105px',
              background: '#ffffff',
              color: '#334155',
              border: '1px solid #cbd5e1',
              borderRadius: '8px',
              padding: '8px 8px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              justifyContent: 'center',
              gap: '4px',
            }}
          >
            <RotateCcw size={13} />
            Restaurar
          </button>

          <button
            type="button"
            onClick={() => setShowNewForm((prev) => !prev)}
            style={{
              background: '#0f172a',
              color: '#ffffff',
              border: 'none',
              borderRadius: '8px',
              padding: '8px 10px',
              fontSize: '11px',
              fontWeight: 600,
              cursor: 'pointer',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <Plus size={14} />
            Nova Vaga
          </button>
        </div>

        {syncMessage && (
          <div
            style={{
              marginTop: '8px',
              fontSize: '11px',
              color: '#15803d',
              display: 'flex',
              alignItems: 'center',
              gap: '4px',
            }}
          >
            <CheckCircle2 size={13} />
            <span>{syncMessage}</span>
          </div>
        )}

        {syncError && (
          <div style={{ marginTop: '8px', fontSize: '11px', color: '#dc2626' }}>{syncError}</div>
        )}
      </div>

      {/* FORMULÁRIO PARA REGISTRAR CANDIDATURA MANUALMENTE */}
      {showNewForm && (
        <form
          onSubmit={handleCreateManualApplication}
          style={{
            background: '#ffffff',
            border: '1px solid #cbd5e1',
            borderRadius: '10px',
            padding: '12px',
            display: 'flex',
            flexDirection: 'column',
            gap: '8px',
          }}
        >
          <div style={{ fontSize: '12px', fontWeight: 700, color: '#0f172a' }}>
            Registrar e Salvar Candidatura
          </div>
          <input
            type="text"
            required
            placeholder="Cargo / Título da Vaga *"
            value={newTitle}
            onChange={(e) => setNewTitle(e.target.value)}
            style={{
              padding: '7px 9px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '12px',
            }}
          />
          <input
            type="text"
            required
            placeholder="Nome da Empresa *"
            value={newCompany}
            onChange={(e) => setNewCompany(e.target.value)}
            style={{
              padding: '7px 9px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '12px',
            }}
          />
          <div style={{ display: 'flex', gap: '6px' }}>
            <input
              type="text"
              placeholder="Portal (ex: Gupy, LinkedIn)"
              value={newPortal}
              onChange={(e) => setNewPortal(e.target.value)}
              style={{
                flex: 1,
                padding: '7px 9px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
              }}
            />
            <input
              type="url"
              placeholder="Link da vaga (opcional)"
              value={newUrl}
              onChange={(e) => setNewUrl(e.target.value)}
              style={{
                flex: 1,
                padding: '7px 9px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                fontSize: '12px',
              }}
            />
          </div>
          <input
            type="text"
            placeholder="Observação inicial (opcional)"
            value={newNotes}
            onChange={(e) => setNewNotes(e.target.value)}
            style={{
              padding: '7px 9px',
              borderRadius: '6px',
              border: '1px solid #cbd5e1',
              fontSize: '12px',
            }}
          />
          <div style={{ display: 'flex', gap: '6px', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={() => setShowNewForm(false)}
              style={{
                padding: '6px 10px',
                borderRadius: '6px',
                border: '1px solid #cbd5e1',
                background: '#fff',
                fontSize: '11px',
                cursor: 'pointer',
              }}
            >
              Cancelar
            </button>
            <button
              type="submit"
              style={{
                padding: '6px 12px',
                borderRadius: '6px',
                border: 'none',
                background: '#16a34a',
                color: '#fff',
                fontSize: '11px',
                fontWeight: 700,
                cursor: 'pointer',
              }}
            >
              Salvar Candidatura na Pasta
            </button>
          </div>
        </form>
      )}

      {/* LISTA DE CANDIDATURAS */}
      {applications.length === 0 ? (
        <div
          style={{
            textAlign: 'center',
            padding: '24px 12px',
            color: '#64748b',
            fontSize: '12px',
            background: '#f8fafc',
            borderRadius: '10px',
            border: '1px dashed #cbd5e1',
          }}
        >
          Nenhuma candidatura salva no momento. Clique em <strong>Restaurar</strong> para carregar o
          arquivo da sua pasta ou em <strong>+ Nova Vaga</strong> para registrar uma candidatura.
        </div>
      ) : (
        applications.map((app) => (
          <div
            key={app.id}
            style={{
              background: '#ffffff',
              border: '1px solid #e2e8f0',
              borderRadius: '10px',
              padding: '12px',
              display: 'flex',
              flexDirection: 'column',
              gap: '8px',
            }}
          >
            {/* Cabeçalho da Vaga */}
            <div style={{ display: 'flex', justifyContent: 'space-between', gap: '8px' }}>
              <div style={{ flex: 1 }}>
                <div style={{ fontWeight: 700, fontSize: '13px', color: '#0f172a' }}>
                  {app.jobTitle}
                </div>
                <div
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '6px',
                    marginTop: '4px',
                  }}
                >
                  <Building2 size={13} color="#64748b" />
                  <input
                    type="text"
                    value={app.company}
                    onChange={(e) => handleUpdateField(app, { company: e.target.value })}
                    placeholder="Nome da empresa"
                    style={{
                      fontSize: '12px',
                      fontWeight: 600,
                      color: '#334155',
                      border: '1px solid #e2e8f0',
                      borderRadius: '5px',
                      padding: '2px 6px',
                      width: '100%',
                    }}
                  />
                </div>
              </div>

              {typeof app.compatibilityScore === 'number' && (
                <span
                  style={{
                    alignSelf: 'flex-start',
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    fontWeight: 700,
                    fontSize: '11px',
                    padding: '3px 7px',
                    borderRadius: '6px',
                  }}
                >
                  {app.compatibilityScore}% Match
                </span>
              )}
            </div>

            {/* Data, Portal e Status */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                fontSize: '11px',
                color: '#64748b',
              }}
            >
              <span>
                Enviada em {app.appliedAt} {app.portal ? `• ${app.portal}` : ''}
              </span>

              <select
                value={app.status}
                onChange={(e) =>
                  handleUpdateField(app, { status: e.target.value as ApplicationStatus })
                }
                style={{
                  fontSize: '11px',
                  fontWeight: 600,
                  padding: '3px 6px',
                  borderRadius: '6px',
                  border: '1px solid #cbd5e1',
                  background: '#f8fafc',
                  color: '#0f172a',
                }}
              >
                <option value="Aguardando retorno">Aguardando retorno</option>
                <option value="Em processo">Em processo</option>
                <option value="Entrevista">Entrevista</option>
                <option value="Finalizado">Finalizado</option>
              </select>
            </div>

            {/* Anotações manuais da candidatura */}
            <input
              type="text"
              value={app.notes || ''}
              onChange={(e) => handleUpdateField(app, { notes: e.target.value })}
              placeholder="Anotações (ex: entrevista agendada dia 15, contato RH...)"
              style={{
                fontSize: '11px',
                padding: '5px 8px',
                borderRadius: '6px',
                border: '1px solid #e2e8f0',
                background: '#f8fafc',
                color: '#334155',
              }}
            />

            {/* Ações Individuais do Cartão */}
            <div
              style={{
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
                gap: '6px',
                marginTop: '2px',
              }}
            >
              <div style={{ display: 'flex', gap: '6px' }}>
                <button
                  type="button"
                  onClick={() => handleSaveAllToFolder(applications, `"${app.jobTitle}"`)}
                  style={{
                    background: '#dcfce7',
                    color: '#15803d',
                    border: '1px solid #86efac',
                    borderRadius: '6px',
                    padding: '5px 8px',
                    fontSize: '11px',
                    fontWeight: 700,
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    gap: '4px',
                  }}
                >
                  <Save size={12} />
                  Salvar na Pasta
                </button>

                <button
                  type="button"
                  onClick={() => openGmailSearch(app.company, app.jobTitle)}
                  style={{
                    background: '#eff6ff',
                    color: '#1d4ed8',
                    border: '1px solid #bfdbfe',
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
                  <Search size={12} />
                  Buscar no Gmail
                </button>
              </div>

              <div style={{ display: 'flex', alignItems: 'center', gap: '6px' }}>
                {app.jobUrl && (
                  <a
                    href={app.jobUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    title="Abrir link da vaga"
                    style={{ color: '#475569', display: 'flex', alignItems: 'center' }}
                  >
                    <ExternalLink size={14} />
                  </a>
                )}

                <button
                  type="button"
                  onClick={() => handleDelete(app.id)}
                  title="Excluir candidatura"
                  style={{
                    background: 'transparent',
                    border: 'none',
                    color: '#ef4444',
                    cursor: 'pointer',
                    padding: '2px',
                    display: 'flex',
                    alignItems: 'center',
                  }}
                >
                  <Trash2 size={14} />
                </button>
              </div>
            </div>
          </div>
        ))
      )}
    </div>
  );
};