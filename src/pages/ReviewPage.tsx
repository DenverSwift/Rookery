import { useNavigate } from 'react-router-dom';
import { BarChart3, Download, GitBranch, History, Upload } from 'lucide-react';
import { useT } from '../i18n/useT';
import { useAppStore } from '../store/useAppStore';

export function ReviewPage() {
  const t = useT();
  const navigate = useNavigate();
  const lastFamilyId = useAppStore((s) => s.lastFamilyId);

  return (
    <div className="mx-auto max-w-4xl px-4 py-8 sm:px-6">
      <div className="rounded-2xl bg-[#242934] p-6 shadow-[0_4px_0_rgba(0,0,0,0.28)] sm:p-8">
        <div className="mb-5 flex items-center gap-3">
          <span className="flex h-12 w-12 items-center justify-center rounded-2xl bg-[#c9965b] shadow-[0_4px_0_#966b38]">
            <History className="h-6 w-6 text-white" strokeWidth={2.5} />
          </span>
          <div>
            <span className="inline-block rounded-lg bg-[#ffa459]/20 px-2.5 py-0.5 text-xs font-black text-[#ffb777]">
              {t.review.phase2Tag}
            </span>
            <h1 className="text-2xl font-black tracking-tight text-white">{t.review.title}</h1>
          </div>
        </div>

        <p className="mb-6 text-base font-bold text-[#d5deed]">{t.review.headline}</p>

        <div className="mb-6 grid grid-cols-1 gap-3 sm:grid-cols-3">
          <div className="flex items-center gap-3 rounded-2xl bg-[#2e3442] p-4 opacity-80">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#81b64c]/20 text-[#81b64c]">
              <Download className="h-5 w-5" />
            </span>
            <span className="text-sm font-black">{t.review.chessCom}</span>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-[#2e3442] p-4 opacity-80">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#26c2a3]/20 text-[#26c2a3]">
              <BarChart3 className="h-5 w-5" />
            </span>
            <span className="text-sm font-black">{t.review.lichess}</span>
          </div>
          <div className="flex items-center gap-3 rounded-2xl bg-[#2e3442] p-4 opacity-80">
            <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#4aa3ff]/20 text-[#4aa3ff]">
              <Upload className="h-5 w-5" />
            </span>
            <span className="text-sm font-black">{t.review.pgn}</span>
          </div>
        </div>

        <p className="mb-6 text-sm font-semibold text-[#98a4b8]">{t.review.comingSoonNote}</p>

        <button
          type="button"
          onClick={() => navigate(`/explore/${lastFamilyId || 'kings-gambit'}`)}
          className="btn-tactile btn-green inline-flex items-center gap-2 rounded-xl px-5 py-3 text-sm font-black"
        >
          <GitBranch className="h-4.5 w-4.5" />
          <span>{t.review.goToExplorer}</span>
        </button>
      </div>
    </div>
  );
}
