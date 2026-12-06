import { useState } from 'react';
import { Check, Copy, KeyRound, MessageSquareShare, Sparkles, Star, X } from 'lucide-react';
import { useAppStore, type ByokProvider } from '../../store/useAppStore';
import { useT } from '../../i18n/useT';
import type { CoachMode } from '../../types/chess';

const PROVIDERS: { id: ByokProvider; label: string }[] = [
  { id: 'gemini', label: 'Gemini' },
  { id: 'openai', label: 'OpenAI' },
  { id: 'claude', label: 'Claude' },
  { id: 'ollama', label: 'Ollama' },
];

export function AiCoachModal() {
  const t = useT();
  const {
    coachModalOpen,
    setCoachModalOpen,
    coachMode,
    setCoachMode,
    byokProvider,
    setByokProvider,
    byokKey,
    setByokKey,
    promptContext,
    lang,
  } = useAppStore();
  const [copied, setCopied] = useState(false);

  if (!coachModalOpen) return null;

  const modes: { id: CoachMode; title: string; sub: string; bg: string; icon: React.ReactNode }[] = [
    {
      id: 'builtin',
      title: t.coachModal.builtinTitle,
      sub: t.coachModal.builtinSub,
      bg: '#81b64c',
      icon: <Star className="h-5 w-5 fill-white text-white" />,
    },
    {
      id: 'byok',
      title: t.coachModal.byokTitle,
      sub: t.coachModal.byokSub,
      bg: '#26c2a3',
      icon: <KeyRound className="h-5 w-5 text-white" />,
    },
    {
      id: 'chat',
      title: t.coachModal.chatTitle,
      sub: t.coachModal.chatSub,
      bg: '#4aa3ff',
      icon: <MessageSquareShare className="h-5 w-5 text-white" />,
    },
  ];

  async function handleCopyPrompt() {
    if (!promptContext) return;
    const langInstruction =
      lang === 'ru'
        ? 'Ответь на русском языке простым языком (2-3 коротких предложения).'
        : lang === 'uk'
          ? 'Відповідай українською мовою просто і стисло (2-3 короткі речення).'
          : 'Answer concisely in plain English (2-3 short sentences).';

    const prompt = [
      `Opening: ${promptContext.openingName}`,
      `Moves: ${promptContext.pgn || 'Start position'}`,
      `FEN: ${promptContext.fen}`,
      promptContext.bestSan ? `Engine best move: ${promptContext.bestSan}` : '',
      promptContext.evalText ? `Evaluation: ${promptContext.evalText}` : '',
      '',
      `Explain the key idea, threats, and typical plan in this position. ${langInstruction}`,
    ]
      .filter(Boolean)
      .join('\n');

    try {
      await navigator.clipboard.writeText(prompt);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* ignore clipboard error */
    }
  }

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4 backdrop-blur-xs"
      onClick={() => setCoachModalOpen(false)}
    >
      <div
        className="w-full max-w-lg rounded-2xl bg-[#242934] p-5 shadow-[0_24px_60px_rgba(0,0,0,0.65)]"
        onClick={(e) => e.stopPropagation()}
        role="dialog"
        aria-modal="true"
      >
        <div className="mb-4 flex items-center justify-between">
          <div className="flex items-center gap-2.5">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#26c2a3] shadow-[0_3px_0_#188c75]">
              <Sparkles className="h-5 w-5 text-white" />
            </span>
            <h2 className="text-lg font-black tracking-tight">{t.coachModal.title}</h2>
          </div>
          <button
            type="button"
            onClick={() => setCoachModalOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#2e3442] text-[#98a4b8] hover:bg-[#384052] hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-3 gap-2.5">
          {modes.map((m) => {
            const active = coachMode === m.id;
            return (
              <button
                key={m.id}
                type="button"
                onClick={() => setCoachMode(m.id)}
                className={`flex flex-col items-center gap-2 rounded-xl border-2 p-3.5 text-center transition ${
                  active
                    ? 'border-[#26c2a3] bg-[#26c2a3]/15'
                    : 'border-transparent bg-[#2e3442] hover:bg-[#384052]'
                }`}
              >
                <span
                  className="flex h-10 w-10 items-center justify-center rounded-full shadow-sm"
                  style={{ backgroundColor: m.bg }}
                >
                  {m.icon}
                </span>
                <span className="text-sm font-extrabold text-white">{m.title}</span>
                <span className="text-xs font-semibold text-[#98a4b8]">{m.sub}</span>
              </button>
            );
          })}
        </div>

        {coachMode === 'byok' && (
          <div className="mt-4 space-y-3 rounded-xl bg-[#1b1f27] p-3.5">
            <div className="flex flex-wrap gap-1.5">
              {PROVIDERS.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => setByokProvider(p.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-extrabold transition ${
                    byokProvider === p.id
                      ? 'bg-[#26c2a3] text-white'
                      : 'bg-[#2e3442] text-[#98a4b8] hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>
            <input
              type="password"
              value={byokKey}
              onChange={(e) => setByokKey(e.target.value)}
              placeholder={
                byokProvider === 'ollama' ? 'http://localhost:11434' : t.coachModal.apiKeyPlaceholder
              }
              className="w-full rounded-xl border-2 border-transparent bg-[#242934] px-3.5 py-2.5 text-sm font-semibold text-white placeholder:text-[#7c879b] focus:border-[#26c2a3] focus:outline-none"
            />
          </div>
        )}

        {coachMode === 'chat' && (
          <div className="mt-4 rounded-xl bg-[#1b1f27] p-3.5">
            {promptContext ? (
              <button
                type="button"
                onClick={handleCopyPrompt}
                className="btn-tactile btn-teal flex w-full items-center justify-center gap-2 rounded-xl px-4 py-3 text-sm font-extrabold"
              >
                {copied ? <Check className="h-4 w-4" /> : <Copy className="h-4 w-4" />}
                <span>{copied ? t.coachModal.copied : t.coachModal.copyPrompt}</span>
              </button>
            ) : (
              <p className="text-center text-sm font-semibold text-[#98a4b8]">
                {t.coachModal.noPositionYet}
              </p>
            )}
          </div>
        )}

        <div className="mt-5 flex justify-end">
          <button
            type="button"
            onClick={() => setCoachModalOpen(false)}
            className="btn-tactile btn-green rounded-xl px-6 py-2.5 text-sm font-extrabold"
          >
            {t.coachModal.done}
          </button>
        </div>
      </div>
    </div>
  );
}
