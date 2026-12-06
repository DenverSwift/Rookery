import { useNavigate } from 'react-router-dom';
import { ArrowLeft, History, Lock } from 'lucide-react';
import { useAppStore } from '../store/useAppStore';

export function ReviewPage() {
  const navigate = useNavigate();
  const lang = useAppStore((s) => s.lang);

  return (
    <div className="mx-auto flex min-h-[75vh] max-w-xl flex-col items-center justify-center px-5 py-12 text-center">
      <div className="flex w-full flex-col items-center gap-4 rounded-2xl bg-[#242934] p-8 shadow-[0_12px_32px_rgba(0,0,0,0.4)]">
        <div className="relative flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1b1f27]">
          <History className="h-8 w-8 text-[#c9965b]" />
          <span className="absolute -right-1.5 -bottom-1.5 flex h-7 w-7 items-center justify-center rounded-full bg-[#2e3442] ring-2 ring-[#242934]">
            <Lock className="h-3.5 w-3.5 text-[#98a4b8]" />
          </span>
        </div>

        <span className="rounded-full bg-[#1b1f27] px-3 py-1 text-xs font-extrabold tracking-wide text-[#9fd0ff] uppercase">
          {lang === 'ru' ? 'Будет сделано позже' : lang === 'uk' ? 'Буде зроблено пізніше' : 'Coming soon'}
        </span>

        <h1 className="text-2xl font-black tracking-tight text-white">
          {lang === 'ru'
            ? 'Разбор реальных партий'
            : lang === 'uk'
              ? 'Розбір реальних партій'
              : 'Real Game Review'}
        </h1>

        <p className="max-w-md text-sm font-medium leading-relaxed text-[#a9b4c7]">
          {lang === 'ru'
            ? 'Импорт и дебютный разбор партий с Chess.com и Lichess сейчас в разработке. Пока доступны все 108 дебютов, интерактивные курсы по вариациям, дерево и тактические задачки.'
            : lang === 'uk'
              ? 'Імпорт і дебютний розбір партій із Chess.com та Lichess зараз у розробці. Поки доступні всі 108 дебютів, інтерактивні курси за варіаціями, дерево та тактичні задачі.'
              : 'Chess.com and Lichess opening game review is currently in development. Meanwhile all 108 openings, interactive variation courses, opening tree, and tactics are ready to play.'}
        </p>

        <button
          type="button"
          onClick={() => navigate('/')}
          className="btn-tactile btn-green mt-2 inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-black"
        >
          <ArrowLeft className="h-4 w-4" />
          <span>
            {lang === 'ru' ? 'Вернуться к дебютам' : lang === 'uk' ? 'Повернутись до дебютів' : 'Back to Openings'}
          </span>
        </button>
      </div>
    </div>
  );
}
