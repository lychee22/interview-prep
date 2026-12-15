import { useEffect } from 'react';
import { Layout } from './components/Layout';
import { AISettingsModal } from './components/AISettingsModal';
import { Toast } from './components/ui';
import { useStore } from './lib/store';
import { Dashboard } from './pages/Dashboard';
import { ResumeWorkshop } from './pages/ResumeWorkshop';
import { JDAnalysis } from './pages/JDAnalysis';
import { InterviewWorkshop } from './pages/InterviewWorkshop';
import { EvidenceRecapPage } from './pages/EvidenceRecapPage';
import { AssetLibrary } from './pages/AssetLibrary';
import { ResumeComposer } from './pages/ResumeComposer';
import { ExportCenter } from './pages/ExportCenter';

export function App() {
  const { page, toast, settingsOpen, setSettingsOpen } = useStore();

  useEffect(() => {
    document.body.dataset.page = page;
  }, [page]);

  return (
    <>
      <Layout>
        {page === 'dashboard' && <Dashboard />}
        {page === 'resume' && <ResumeWorkshop />}
        {page === 'jd' && <JDAnalysis />}
        {page === 'interview' && <InterviewWorkshop />}
        {page === 'evidence' && <EvidenceRecapPage />}
        {page === 'library' && <AssetLibrary />}
        {page === 'composer' && <ResumeComposer />}
        {page === 'export' && <ExportCenter />}
      </Layout>
      <AISettingsModal open={settingsOpen} onClose={() => setSettingsOpen(false)} />
      <Toast toast={toast} />
    </>
  );
}
