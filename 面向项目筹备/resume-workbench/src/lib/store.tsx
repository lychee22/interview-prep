import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react';
import type {
  AISettings,
  ComposerDraft,
  EvidenceRecap,
  JDTarget,
  KnowledgeCard,
  PageId,
  ResumeData,
  ResumeVersion,
  ReviewResult,
  Variant,
  WorkbenchState,
} from '../types';
import { defaultExperiences, seedState } from '../data/seed';
import { clone, nowIso, uid } from '../lib/utils';

const STORAGE_KEY = 'career-workbench:v1';
const SESSION_KEY = 'career-workbench:ai-key';

type Toast = { id: string; tone: 'ok' | 'error' | 'info'; text: string } | null;

interface StoreValue {
  state: WorkbenchState;
  page: PageId;
  toast: Toast;
  settingsOpen: boolean;
  setPage: (page: PageId) => void;
  setSettingsOpen: (open: boolean) => void;
  showToast: (text: string, tone?: 'ok' | 'error' | 'info') => void;
  updateResume: (updater: (resume: ResumeData) => ResumeData) => void;
  setPhoto: (photoDataUrl?: string) => void;
  saveVersion: (note?: string) => void;
  restoreVersion: (versionId: string) => void;
  setReview: (review: ReviewResult) => void;
  addTarget: (target: JDTarget) => void;
  setCards: (cards: KnowledgeCard[]) => void;
  updateCard: (id: string, patch: Partial<KnowledgeCard>) => void;
  setRecaps: (recaps: EvidenceRecap[]) => void;
  addRecap: (recap: EvidenceRecap) => void;
  updateRecap: (id: string, patch: Partial<EvidenceRecap>) => void;
  removeRecap: (id: string) => void;
  addVariant: (variant: Variant) => void;
  updateVariant: (id: string, patch: Partial<Variant>) => void;
  setActiveVariant: (id: string) => void;
  setSettings: (settings: AISettings) => void;
  setComposer: (draft: ComposerDraft) => void;
  markExported: () => void;
  resetAll: () => void;
  importState: (incoming: WorkbenchState) => void;
}

const StoreContext = createContext<StoreValue | null>(null);

function hydrate(): WorkbenchState {
  try {
    const stored = localStorage.getItem(STORAGE_KEY);
    if (!stored) return clone(seedState);
    const parsed = JSON.parse(stored) as WorkbenchState;
    if (!parsed.resume || parsed.schemaVersion !== 1) return clone(seedState);
    // 旧备份迁移：工作经历字段加入前的数据补默认值，避免 undefined 崩溃。
    if (!Array.isArray(parsed.resume.experiences)) parsed.resume.experiences = defaultExperiences();
    // 旧备份迁移：证据复盘字段加入前的数据补默认值，避免 undefined 崩溃。
    if (!Array.isArray(parsed.recaps)) parsed.recaps = [];
    if (typeof parsed.recapsSourceAt !== 'string') parsed.recapsSourceAt = null;
    // 素材库候选池字段加入前的旧数据：视为未挑选（全量参与组合）。
    if (!Array.isArray(parsed.composer?.selectedProjectIds)) parsed.composer = { ...parsed.composer, selectedProjectIds: [] };
    const sessionKey = sessionStorage.getItem(SESSION_KEY);
    if (!parsed.settings.rememberKey && sessionKey) parsed.settings.apiKey = sessionKey;
    return parsed;
  } catch {
    return clone(seedState);
  }
}

function persist(state: WorkbenchState) {
  const copy = clone(state);
  if (!copy.settings.rememberKey) copy.settings.apiKey = '';
  localStorage.setItem(STORAGE_KEY, JSON.stringify(copy));
}

const validPages: PageId[] = ['dashboard', 'resume', 'jd', 'interview', 'evidence', 'library', 'composer', 'export'];

function pageFromHash(): PageId {
  const value = window.location.hash.replace('#/', '') as PageId;
  return validPages.includes(value) ? value : 'dashboard';
}

export function StoreProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<WorkbenchState>(hydrate);
  const [page, setPageState] = useState<PageId>(pageFromHash);
  const [toast, setToast] = useState<Toast>(null);
  const [settingsOpen, setSettingsOpen] = useState(false);

  useEffect(() => {
    persist(state);
  }, [state]);

  useEffect(() => {
    const onHash = () => setPageState(pageFromHash());
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(null), 3600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  const setPage = useCallback((next: PageId) => {
    setPageState(next);
    if (window.location.hash !== `#/${next}`) window.location.hash = `/${next}`;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  const showToast = useCallback((text: string, tone: 'ok' | 'error' | 'info' = 'ok') => {
    setToast({ id: uid('toast'), text, tone });
  }, []);

  const updateResume = useCallback((updater: (resume: ResumeData) => ResumeData) => {
    setState((current) => {
      const next = updater(clone(current.resume));
      next.updatedAt = nowIso();
      return { ...current, resume: next };
    });
  }, []);

  // A photo is presentation data, not resume content. Updating it must not
  // invalidate the review, JD match, interview cards, or tailored variants.
  const setPhoto = useCallback((photoDataUrl?: string) => {
    setState((current) => ({
      ...current,
      resume: {
        ...current.resume,
        profile: { ...current.resume.profile, photoDataUrl },
      },
    }));
  }, []);

  const saveVersion = useCallback((note = '手动保存版本') => {
    setState((current) => {
      const date = new Intl.DateTimeFormat('zh-CN', { timeZone: 'Asia/Shanghai', year: 'numeric', month: '2-digit', day: '2-digit' })
        .format(new Date())
        .replaceAll('/', '.');
      const version: ResumeVersion = {
        id: uid('ver'),
        label: `V${date} · 版本 ${current.versions.length + 1}`,
        createdAt: nowIso(),
        note,
        resume: clone(current.resume),
      };
      return { ...current, versions: [version, ...current.versions].slice(0, 30) };
    });
    showToast('已保存新版本快照');
  }, [showToast]);

  const restoreVersion = useCallback((versionId: string) => {
    setState((current) => {
      const version = current.versions.find((item) => item.id === versionId);
      if (!version) return current;
      return { ...current, resume: { ...clone(version.resume), updatedAt: nowIso() } };
    });
    showToast('已恢复历史版本；下游考点、证据链与组合需重新生成', 'info');
  }, [showToast]);

  const setReview = useCallback((review: ReviewResult) => {
    setState((current) => ({ ...current, review }));
  }, []);

  const addTarget = useCallback((target: JDTarget) => {
    setState((current) => ({ ...current, targets: [target, ...current.targets].slice(0, 20) }));
  }, []);

  const setCards = useCallback((cards: KnowledgeCard[]) => {
    setState((current) => ({
      ...current,
      cards,
      cardsGeneratedAt: nowIso(),
      cardsSourceAt: current.resume.updatedAt,
    }));
  }, []);

  const updateCard = useCallback((id: string, patch: Partial<KnowledgeCard>) => {
    setState((current) => ({
      ...current,
      cards: current.cards.map((card) => (card.id === id ? { ...card, ...patch, updatedAt: nowIso() } : card)),
    }));
  }, []);

  // 证据复盘：整表替换会重置 sourceAt（用于「按当前简历重新复盘」）。
  const setRecaps = useCallback((recaps: EvidenceRecap[]) => {
    setState((current) => ({
      ...current,
      recaps,
      recapsSourceAt: recaps.length ? current.resume.updatedAt : null,
    }));
  }, []);

  const addRecap = useCallback((recap: EvidenceRecap) => {
    setState((current) => ({
      ...current,
      recaps: [recap, ...current.recaps],
      recapsSourceAt: current.resume.updatedAt,
    }));
  }, []);

  const updateRecap = useCallback((id: string, patch: Partial<EvidenceRecap>) => {
    setState((current) => ({
      ...current,
      recaps: current.recaps.map((recap) => (recap.id === id ? { ...recap, ...patch } : recap)),
    }));
  }, []);

  const removeRecap = useCallback((id: string) => {
    setState((current) => ({
      ...current,
      recaps: current.recaps.filter((recap) => recap.id !== id),
    }));
  }, []);

  const addVariant = useCallback((variant: Variant) => {
    setState((current) => ({
      ...current,
      variants: [variant, ...current.variants].slice(0, 20),
      activeVariantId: variant.id,
    }));
  }, []);

  const updateVariant = useCallback((id: string, patch: Partial<Variant>) => {
    setState((current) => ({
      ...current,
      variants: current.variants.map((variant) => (variant.id === id ? { ...variant, ...patch } : variant)),
    }));
  }, []);

  const setActiveVariant = useCallback((id: string) => {
    setState((current) => ({ ...current, activeVariantId: id }));
  }, []);

  const setSettings = useCallback((settings: AISettings) => {
    setState((current) => ({ ...current, settings }));
    if (settings.rememberKey) {
      sessionStorage.removeItem(SESSION_KEY);
    } else {
      sessionStorage.setItem(SESSION_KEY, settings.apiKey);
    }
  }, []);

  const setComposer = useCallback((draft: ComposerDraft) => {
    setState((current) => ({ ...current, composer: draft }));
  }, []);

  const markExported = useCallback(() => {
    setState((current) => ({ ...current, exportedAt: nowIso() }));
  }, []);

  const resetAll = useCallback(() => {
    localStorage.removeItem(STORAGE_KEY);
    sessionStorage.removeItem(SESSION_KEY);
    setState(clone(seedState));
    showToast('已恢复为内置样本数据', 'info');
  }, [showToast]);

  const importState = useCallback((incoming: WorkbenchState) => {
    if (!incoming.resume || incoming.schemaVersion !== 1) throw new Error('数据格式不兼容。');
    // 与 hydrate 相同的旧备份迁移：工作经历字段缺失时补默认值。
    if (!Array.isArray(incoming.resume.experiences)) incoming.resume.experiences = defaultExperiences();
    // 与 hydrate 相同的旧备份迁移：导入的证据复盘与候选池字段缺失时补默认值。
    if (!Array.isArray(incoming.recaps)) incoming.recaps = [];
    if (typeof incoming.recapsSourceAt !== 'string') incoming.recapsSourceAt = null;
    if (!Array.isArray(incoming.composer?.selectedProjectIds)) incoming.composer = { ...incoming.composer, selectedProjectIds: [] };
    setState(incoming);
    showToast('数据已导入');
  }, [showToast]);

  const value = useMemo<StoreValue>(
    () => ({
      state,
      page,
      toast,
      settingsOpen,
      setPage,
      setSettingsOpen,
      showToast,
      updateResume,
      setPhoto,
      saveVersion,
      restoreVersion,
      setReview,
      addTarget,
      setCards,
      updateCard,
      setRecaps,
      addRecap,
      updateRecap,
      removeRecap,
      addVariant,
      updateVariant,
      setActiveVariant,
      setSettings,
      setComposer,
      markExported,
      resetAll,
      importState,
    }),
    [
      state,
      page,
      toast,
      settingsOpen,
      setPage,
      showToast,
      updateResume,
      setPhoto,
      saveVersion,
      restoreVersion,
      setReview,
      addTarget,
      setCards,
      updateCard,
      setRecaps,
      addRecap,
      updateRecap,
      removeRecap,
      addVariant,
      updateVariant,
      setActiveVariant,
      setSettings,
      setComposer,
      markExported,
      resetAll,
      importState,
    ],
  );

  return <StoreContext.Provider value={value}>{children}</StoreContext.Provider>;
}

export function useStore() {
  const value = useContext(StoreContext);
  if (!value) throw new Error('useStore must be used inside StoreProvider');
  return value;
}
