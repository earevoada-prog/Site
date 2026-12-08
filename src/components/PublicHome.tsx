import { useEffect, useRef, useState, type FormEvent } from 'react';
import {
  CheckCircle2,
  ClipboardPaste,
  Loader2,
  Send,
  Settings,
  Volume2,
  VolumeX,
  X,
} from 'lucide-react';
import { fetchPublicJob, submitPublicSticker } from '../api';
import type { PublicDashboardState, PublicWebJobStatus } from '../types';

interface PublicHomeProps {
  publicState: PublicDashboardState;
  onPublicStateUpdate: (next: PublicDashboardState) => void;
  onOpenAdmin: () => void;
}

const TRACKED_JOB_STORAGE_KEY = 'zapsticker_last_web_job_id';

function formatCompactStatus(job: PublicWebJobStatus): string {
  if (job.status === 'queued') {
    return `${Math.max(1, job.position)}º na fila — aguardando vez...`;
  }
  if (job.status === 'processing') {
    if (job.stage === 'downloading') return 'Baixando mídia...';
    if (job.stage === 'encoding') {
      return job.withAudio ? 'Gerando figurinha com áudio...' : 'Gerando figurinha sem áudio...';
    }
    if (job.stage === 'sending') return 'Enviando no grupo...';
    return 'Processando...';
  }
  if (job.status === 'done') {
    return 'Figurinha enviada no grupo!';
  }
  return job.error || 'Não foi possível criar a figurinha.';
}

export function PublicHome({
  publicState,
  onPublicStateUpdate,
  onOpenAdmin,
}: PublicHomeProps) {
  const [url, setUrl] = useState('');
  const [withAudio, setWithAudio] = useState(true);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [pasteNotice, setPasteNotice] = useState<string | null>(null);
  const [trackedJobId, setTrackedJobId] = useState<string | null>(() => {
    try {
      return localStorage.getItem(TRACKED_JOB_STORAGE_KEY);
    } catch {
      return null;
    }
  });
  const [trackedJob, setTrackedJob] = useState<PublicWebJobStatus | null>(null);
  const urlInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (!trackedJobId) {
      setTrackedJob(null);
      return;
    }
    const found = publicState.recentJobs.find((j) => j.id === trackedJobId);
    if (found) {
      setTrackedJob(found);
      return;
    }
    fetchPublicJob(trackedJobId)
      .then((job) => setTrackedJob(job))
      .catch(() => {
        setTrackedJob(null);
        setTrackedJobId(null);
        try {
          localStorage.removeItem(TRACKED_JOB_STORAGE_KEY);
        } catch {
          // Ignore
        }
      });
  }, [trackedJobId, publicState.recentJobs]);

  useEffect(() => {
    if (!trackedJobId || !trackedJob) return;
    if (trackedJob.status === 'done' || trackedJob.status === 'error') return;

    const timer = setInterval(() => {
      fetchPublicJob(trackedJobId)
        .then((job) => setTrackedJob(job))
        .catch(() => {});
    }, 1500);
    return () => clearInterval(timer);
  }, [trackedJobId, trackedJob?.status]);

  function extractCleanUrl(rawText: string): string {
    const trimmed = rawText.trim();
    const urlMatch = trimmed.match(/https?:\/\/[^\s<>"{}|\\^`[\]]+/i);
    return urlMatch ? urlMatch[0].replace(/[.,;:!?)}\]]+$/, '') : trimmed;
  }

  async function handlePasteClick() {
    setPasteNotice(null);
    setSubmitError(null);

    const isEmbeddedIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    try {
      if (navigator.clipboard?.readText) {
        const rawText = (await navigator.clipboard.readText()).trim();
        if (rawText) {
          setUrl(extractCleanUrl(rawText));
          urlInputRef.current?.focus();
          return;
        }
        setPasteNotice('Sua área de transferência está vazia. Copie um link primeiro.');
        urlInputRef.current?.focus();
        return;
      }
    } catch {
      // Fallback below when Clipboard API is blocked (e.g., iframe permissions policy)
    }

    const inputEl = urlInputRef.current;
    if (inputEl) {
      const beforeVal = inputEl.value;
      inputEl.focus();
      try {
        const ok = document.execCommand('paste');
        if (ok && inputEl.value && inputEl.value !== beforeVal) {
          setUrl(extractCleanUrl(inputEl.value));
          return;
        }
      } catch {
        // execCommand('paste') is blocked in modern browser contexts
      }
    }

    if (isEmbeddedIframe) {
      setPasteNotice(
        'Nesta janela de prévia o navegador bloqueia o botão Colar por segurança. Abra o link do site em uma aba normal para usar o Colar com 1 toque, ou cole direto no campo (toque e segure → Colar / Ctrl+V).'
      );
    } else {
      setPasteNotice(
        'O navegador bloqueou a leitura automática. Toque e segure dentro do campo e escolha "Colar" (ou use Ctrl+V).'
      );
    }
    urlInputRef.current?.focus();
  }

  async function handleSubmit(e: FormEvent) {
    e.preventDefault();
    setPasteNotice(null);
    setSubmitError(null);

    const trimmedUrl = url.trim();
    if (!trimmedUrl) {
      setSubmitError('Cole um link do TikTok, Instagram ou X.');
      urlInputRef.current?.focus();
      return;
    }

    setSubmitting(true);
    try {
      const res = await submitPublicSticker({
        url: trimmedUrl,
        withAudio,
      });
      setTrackedJobId(res.job.id);
      setTrackedJob(res.job);
      try {
        localStorage.setItem(TRACKED_JOB_STORAGE_KEY, res.job.id);
      } catch {
        // Ignore
      }
      onPublicStateUpdate(res.state);
      setUrl('');
    } catch (err) {
      setSubmitError((err as Error).message);
    } finally {
      setSubmitting(false);
    }
  }

  function handleClearTracked() {
    setTrackedJobId(null);
    setTrackedJob(null);
    setSubmitError(null);
    try {
      localStorage.removeItem(TRACKED_JOB_STORAGE_KEY);
    } catch {
      // Ignore
    }
    urlInputRef.current?.focus();
  }

  return (
    <div className="min-h-[100dvh] bg-[#09090B] text-zinc-100 flex flex-col bg-[radial-gradient(ellipse_75%_45%_at_50%_0%,rgba(37,99,235,0.14),transparent)]">
      {/* Minimal Top Bar: Brand + ADM Gear only */}
      <header className="h-14 sm:h-16 px-5 sm:px-8 flex items-center justify-between max-w-5xl w-full mx-auto shrink-0">
        <span className="font-display text-base font-bold tracking-tight text-white whitespace-nowrap shrink-0">
          {publicState.botName || 'Neitan Studio'}
        </span>

        <button
          type="button"
          onClick={onOpenAdmin}
          aria-label="Abrir ADM"
          title="Painel ADM"
          className="inline-flex items-center justify-center w-10 h-10 text-zinc-400 hover:text-white hover:bg-zinc-900 border border-transparent hover:border-zinc-800 rounded-xl transition-colors shrink-0"
        >
          <Settings className="w-[18px] h-[18px]" />
        </button>
      </header>

      {/* Centered Single-Focus Dark Creator */}
      <main className="flex-1 flex items-center justify-center px-4 py-3 sm:py-6">
        <div className="w-full max-w-lg space-y-6">
          <div className="text-center space-y-2">
            <h1 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white text-balance">
              {publicState.siteTitle || 'Criar figurinha'}
            </h1>
            <p className="text-xs text-zinc-400">
              TikTok · Instagram · X (Twitter)
            </p>
          </div>

          <form
            onSubmit={handleSubmit}
            className="bg-[#121318] border border-zinc-800/90 rounded-2xl p-5 sm:p-6 space-y-4 shadow-[0_20px_50px_rgba(0,0,0,0.45)]"
          >
            {/* Link Bar */}
            <div>
              <div className="flex items-center gap-1.5 bg-[#09090B] border border-zinc-800 rounded-xl pl-4 pr-2 py-1.5 focus-within:ring-2 focus-within:ring-blue-500/30 focus-within:border-blue-500 transition-colors">
                <input
                  ref={urlInputRef}
                  id="sticker-url"
                  type="text"
                  inputMode="url"
                  autoCapitalize="none"
                  autoCorrect="off"
                  spellCheck={false}
                  aria-label="Link do vídeo"
                  value={url}
                  onChange={(e) => {
                    setUrl(e.target.value);
                    if (submitError) setSubmitError(null);
                    if (pasteNotice) setPasteNotice(null);
                  }}
                  onPaste={(e) => {
                    const pasted = e.clipboardData?.getData('text');
                    if (pasted) {
                      const cleaned = extractCleanUrl(pasted);
                      if (cleaned && cleaned !== pasted.trim()) {
                        e.preventDefault();
                        setUrl(cleaned);
                        if (submitError) setSubmitError(null);
                        if (pasteNotice) setPasteNotice(null);
                      }
                    }
                  }}
                  placeholder="Cole o link aqui..."
                  className="flex-1 min-w-0 py-2 text-base sm:text-sm bg-transparent text-zinc-100 placeholder:text-zinc-500 focus:outline-none"
                />
                <div className="flex items-center gap-1 shrink-0">
                  {url && (
                    <button
                      type="button"
                      aria-label="Limpar link"
                      onClick={() => {
                        setUrl('');
                        urlInputRef.current?.focus();
                      }}
                      className="p-1.5 text-zinc-500 hover:text-zinc-200 rounded-lg transition-colors cursor-pointer"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={handlePasteClick}
                    className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold text-blue-300 bg-blue-500/15 hover:bg-blue-500/25 border border-blue-500/30 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                  >
                    <ClipboardPaste className="w-3.5 h-3.5 shrink-0" />
                    Colar
                  </button>
                </div>
              </div>
              {pasteNotice && (
                <p className="mt-2.5 px-3 py-2 rounded-lg bg-amber-950/50 border border-amber-800/70 text-xs text-amber-200 leading-relaxed">
                  {pasteNotice}
                </p>
              )}
            </div>

            {/* Type Selector: With Audio vs Without Audio */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setWithAudio(true)}
                className={`py-3 px-4 rounded-xl border text-xs sm:text-sm font-semibold transition-all duration-150 inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                  withAudio
                    ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                    : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                }`}
              >
                <Volume2 className="w-4 h-4 shrink-0" />
                Com áudio
              </button>

              <button
                type="button"
                onClick={() => setWithAudio(false)}
                className={`py-3 px-4 rounded-xl border text-xs sm:text-sm font-semibold transition-all duration-150 inline-flex items-center justify-center gap-2 whitespace-nowrap ${
                  !withAudio
                    ? 'bg-blue-600 border-blue-500 text-white shadow-sm'
                    : 'bg-[#09090B] border-zinc-800 text-zinc-400 hover:text-zinc-200 hover:border-zinc-700'
                }`}
              >
                <VolumeX className="w-4 h-4 shrink-0" />
                Sem áudio
              </button>
            </div>

            {submitError && (
              <div className="p-3 rounded-xl bg-red-950/60 border border-red-900/70 text-xs text-red-300">
                {submitError}
              </div>
            )}

            {/* Submit Button */}
            <button
              type="submit"
              disabled={submitting}
              className="w-full py-3.5 px-6 bg-blue-600 hover:bg-blue-500 active:scale-[0.99] disabled:opacity-60 text-white text-sm font-semibold rounded-xl shadow-sm transition-all duration-150 inline-flex items-center justify-center gap-2 whitespace-nowrap"
            >
              {submitting ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Send className="w-4 h-4" />
              )}
              {submitting ? 'Enviando...' : 'Fazer figurinha'}
            </button>

            {/* Compact inline feedback only while/after submitting */}
            {trackedJob && (
              <div className="pt-2 border-t border-zinc-800/80 flex items-center justify-between gap-3 text-xs">
                <div className="flex items-center gap-2 min-w-0">
                  {trackedJob.status === 'done' ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
                  ) : trackedJob.status === 'error' ? (
                    <X className="w-4 h-4 text-red-400 shrink-0" />
                  ) : (
                    <Loader2 className="w-4 h-4 text-blue-400 animate-spin shrink-0" />
                  )}
                  <span
                    className={`truncate font-medium ${
                      trackedJob.status === 'done'
                        ? 'text-emerald-300'
                        : trackedJob.status === 'error'
                          ? 'text-red-300'
                          : 'text-zinc-200'
                    }`}
                  >
                    {formatCompactStatus(trackedJob)}
                  </span>
                </div>
                <button
                  type="button"
                  onClick={handleClearTracked}
                  className="text-zinc-500 hover:text-zinc-200 shrink-0"
                >
                  Fechar
                </button>
              </div>
            )}
          </form>
        </div>
      </main>

      <footer className="py-3 px-4 pb-[max(0.75rem,env(safe-area-inset-bottom))] text-center shrink-0">
        <p className="text-[11px] text-zinc-500 tracking-wide">
          © {new Date().getFullYear()} {publicState.botName || 'Neitan Studio'} · Todos os direitos reservados
        </p>
      </footer>
    </div>
  );
}
