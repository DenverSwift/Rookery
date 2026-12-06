import { db, normalizeFenKey } from '../db/database';
import { getTurnFromFen } from '../utils/chessHelpers';
import type { EngineEval } from '../types/chess';

interface PendingJob {
  id: number;
  fen: string;
  depth: number;
  resolve: (result: EngineEval) => void;
  reject: (err: Error) => void;
  onProgress?: (partial: EngineEval) => void;
  latest: EngineEval;
}

class StockfishClient {
  private worker: Worker | null = null;
  private ready = false;
  private readyResolvers: (() => void)[] = [];
  private activeJob: PendingJob | null = null;
  private nextJobId = 1;

  private ensureWorker(): Promise<void> {
    if (this.worker && this.ready) return Promise.resolve();

    if (!this.worker) {
      this.worker = new Worker('/stockfish/stockfish-19-lite-single.js');
      this.worker.onmessage = (ev: MessageEvent) => {
        const line = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
        this.handleLine(line);
      };
      this.worker.onerror = () => {
        if (this.activeJob) {
          this.activeJob.reject(new Error('Stockfish worker error'));
          this.activeJob = null;
        }
      };
      this.worker.postMessage('uci');
    }

    return new Promise<void>((resolve) => {
      if (this.ready) {
        resolve();
      } else {
        this.readyResolvers.push(resolve);
      }
    });
  }

  private handleLine(line: string) {
    if (line === 'uciok') {
      this.worker?.postMessage('isready');
      return;
    }

    if (line === 'readyok') {
      this.ready = true;
      const waiting = this.readyResolvers.splice(0);
      waiting.forEach((fn) => fn());
      return;
    }

    const job = this.activeJob;
    if (!job) return;

    if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
      const depthMatch = line.match(/\bdepth\s+(\d+)/);
      const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
      const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
      const pvMatch = line.match(/\bpv\s+(.+)$/);

      const depth = depthMatch ? Number(depthMatch[1]) : job.latest.depth;
      const turnMultiplier = getTurnFromFen(job.fen) === 'black' ? -1 : 1;

      let cp = job.latest.cp;
      let mate: number | null = null;

      if (mateMatch) {
        mate = Number(mateMatch[1]) * turnMultiplier;
        cp = mate > 0 ? 10000 : -10000;
      } else if (cpMatch) {
        cp = Number(cpMatch[1]) * turnMultiplier;
        mate = null;
      }

      const pvUci = pvMatch ? pvMatch[1].trim().split(/\s+/).slice(0, 8) : job.latest.pvUci;
      const bestMoveUci = pvUci[0] || job.latest.bestMoveUci;

      job.latest = {
        fen: job.fen,
        depth,
        cp,
        mate,
        bestMoveUci,
        pvUci,
      };
      job.onProgress?.(job.latest);
      return;
    }

    if (line.startsWith('bestmove ')) {
      const bm = line.split(/\s+/)[1] || '';
      if (bm && bm !== '(none)') {
        job.latest.bestMoveUci = bm;
        if (!job.latest.pvUci.length) {
          job.latest.pvUci = [bm];
        }
      }
      const finished = job;
      this.activeJob = null;

      // Persist evaluation to IndexedDB cache
      const fenKey = normalizeFenKey(finished.fen);
      void db.evalCache.put({
        ...finished.latest,
        fenKey,
        updatedAt: Date.now(),
      }).catch(() => { /* ignore cache write failures */ });

      finished.resolve(finished.latest);
    }
  }

  public stop() {
    if (this.activeJob) {
      this.worker?.postMessage('stop');
      const cancelled = this.activeJob;
      this.activeJob = null;
      cancelled.resolve(cancelled.latest);
    }
  }

  public async evaluate(
    fen: string,
    options: { depth?: number; onProgress?: (partial: EngineEval) => void } = {},
  ): Promise<EngineEval> {
    const targetDepth = options.depth ?? 13;
    const fenKey = normalizeFenKey(fen);

    // 1. Check IndexedDB cache first (instant 0ms!)
    try {
      const cached = await db.evalCache.get(fenKey);
      if (cached && cached.depth >= targetDepth && cached.bestMoveUci) {
        options.onProgress?.(cached);
        return cached;
      }
    } catch {
      /* ignore cache read error */
    }

    await this.ensureWorker();

    // Stop any previous search
    if (this.activeJob) {
      this.worker?.postMessage('stop');
      const prev = this.activeJob;
      this.activeJob = null;
      prev.resolve(prev.latest);
    }

    return new Promise<EngineEval>((resolve, reject) => {
      const job: PendingJob = {
        id: this.nextJobId++,
        fen,
        depth: targetDepth,
        resolve,
        reject,
        onProgress: options.onProgress,
        latest: {
          fen,
          depth: 0,
          cp: 0,
          mate: null,
          bestMoveUci: '',
          pvUci: [],
        },
      };
      this.activeJob = job;
      this.worker?.postMessage(`position fen ${fen}`);
      this.worker?.postMessage(`go depth ${targetDepth}`);
    });
  }
}

export const stockfish = new StockfishClient();
