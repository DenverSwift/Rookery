import { Check, Lock, X } from 'lucide-react';
import { COACHES, getCoachSpriteUrl } from '../../data/coaches';
import { useAppStore } from '../../store/useAppStore';

export function CoachPickerModal() {
  const { coachPickerOpen, setCoachPickerOpen, coachId, setCoachId, lang } = useAppStore();

  if (!coachPickerOpen) return null;

  const title = lang === 'ru' ? 'Выбери тренера' : lang === 'uk' ? 'Обери тренера' : 'Choose Coach';
  const soonLabel = lang === 'ru' ? 'Скоро' : lang === 'uk' ? 'Скоро' : 'Soon';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/70 p-4"
      onClick={() => setCoachPickerOpen(false)}
      role="dialog"
      aria-modal="true"
      aria-label={title}
    >
      <div
        className="w-full max-w-xl rounded-2xl bg-[#242934] p-5 shadow-[0_20px_50px_rgba(0,0,0,0.55)]"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="mb-4 flex items-center justify-between gap-2">
          <h2 className="text-xl font-black text-white">{title}</h2>
          <button
            type="button"
            onClick={() => setCoachPickerOpen(false)}
            className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1b1f27] text-[#98a4b8] transition hover:bg-[#2e3442] hover:text-white"
            aria-label="Close"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
          {COACHES.map((coach) => {
            const active = coach.enabled && coach.id === coachId;
            const disabled = !coach.enabled;
            return (
              <button
                key={coach.id}
                type="button"
                disabled={disabled}
                onClick={() => {
                  if (disabled) return;
                  setCoachId(coach.id);
                  setCoachPickerOpen(false);
                }}
                className={`group flex flex-col gap-2 rounded-2xl p-2 text-left transition ${
                  disabled
                    ? 'cursor-not-allowed bg-[#1b1f27] opacity-55'
                    : active
                      ? 'bg-[#202d24] ring-inset ring-2 ring-[#81b64c]'
                      : 'bg-[#1b1f27] hover:bg-[#2a3140]'
                }`}
              >
                <div className="relative aspect-square w-full overflow-hidden rounded-xl bg-[#242934]">
                  <img
                    src={getCoachSpriteUrl(coach.id, 'neutral')}
                    alt={coach.name[lang]}
                    className={`h-full w-full scale-[1.12] object-cover object-[50%_22%] transition-transform duration-150 ${
                      disabled ? 'grayscale-[45%]' : 'group-hover:scale-[1.16]'
                    }`}
                    draggable={false}
                  />
                  {disabled ? (
                    <span className="absolute top-1.5 right-1.5 inline-flex items-center gap-1 rounded-md bg-[#181b22]/90 px-1.5 py-0.5 text-[10px] font-extrabold text-[#cbd5e1]">
                      <Lock className="h-2.5 w-2.5" />
                      <span>{soonLabel}</span>
                    </span>
                  ) : coach.is18Plus ? (
                    <span className="absolute top-1.5 right-1.5 rounded-md bg-[#d94136] px-1.5 py-0.5 text-[10px] font-black text-white">
                      18+
                    </span>
                  ) : null}
                  {active && (
                    <span className="absolute bottom-1.5 right-1.5 flex h-6 w-6 items-center justify-center rounded-full bg-[#81b64c] text-white shadow">
                      <Check className="h-3.5 w-3.5" strokeWidth={3} />
                    </span>
                  )}
                </div>
                <span className="truncate px-1 pb-0.5 text-center text-sm font-black text-white">
                  {coach.name[lang]}
                </span>
              </button>
            );
          })}
        </div>
      </div>
    </div>
  );
}
