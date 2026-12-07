import { db, normalizeFenKey } from '../db/database';
import { assetUrl } from '../utils/assetUrl';
import { getTurnFromFen } from '../utils/chessHelpers';
import type { EngineEval } from '../types/chess';

export class StockfishCancelledError extends Error {
  constructor() {
    super('Stockfish search superseded');
    this.name = 'StockfishCancelledError';
  }
}

interface JobSubscriber {
  resolve: (result: EngineEval) => void;
  reject: (err: Error) => void;
  onProgress?: (partial: EngineEval) => void;
}

interface MultiPvSubscriber {
  resolve: (results: EngineEval[]) => void;
  reject: (err: Error) => void;
}

interface RunningJob {
  id: number;
  fen: string;
  fenKey: string;
  depth: number;
  multiPv: number;
  subscribers: JobSubscriber[];
  multiPvSubscribers: MultiPvSubscriber[];
  latest: EngineEval;
  pvMap: Map<number, EngineEval>;
}

class StockfishClient {
  private worker: Worker | null = null;
  private ready = false;
  private readyResolvers: (() => void)[] = [];
  private awaitingBarrier = false;
  private currentMultiPv = 1;
  private activeJob: RunningJob | null = null;
  private queuedJob: RunningJob | null = null;
  private nextJobId = 1;

  private ensureWorker(): Promise<void> {
    if (this.worker && this.ready) return Promise.resolve();

    if (!this.worker) {
      this.worker = new Worker(assetUrl('stockfish/stockfish-19-lite-single.js'));
      this.worker.onmessage = (ev: MessageEvent) => {
        const line = typeof ev.data === 'string' ? ev.data : String(ev.data ?? '');
        this.handleLine(line);
      };
      this.worker.onerror = () => {
        this.failJob(this.activeJob, new Error('Stockfish worker error'));
        this.activeJob = null;
        this.failJob(this.queuedJob, new Error('Stockfish worker error'));
        this.queuedJob = null;
        this.awaitingBarrier = false;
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

  private failJob(job: RunningJob | null, err: Error) {
    if (!job) return;
    const subs = job.subscribers.splice(0);
    for (const sub of subs) sub.reject(err);
    const mpvSubs = job.multiPvSubscribers.splice(0);
    for (const sub of mpvSubs) sub.reject(err);
  }

  private startJob(job: RunningJob) {
    this.activeJob = job;
    if (this.currentMultiPv !== job.multiPv) {
      this.currentMultiPv = job.multiPv;
      this.worker?.postMessage(`setoption name MultiPV value ${job.multiPv}`);
    }
    this.worker?.postMessage(`position fen ${job.fen}`);
    this.worker?.postMessage(`go depth ${job.depth}`);
  }

  private handleLine(line: string) {
    if (line === 'uciok') {
      this.worker?.postMessage('isready');
      return;
    }

    if (line === 'readyok') {
      if (!this.ready) {
        this.ready = true;
        const waiting = this.readyResolvers.splice(0);
        waiting.forEach((fn) => fn());
      }
      if (this.awaitingBarrier) {
        this.awaitingBarrier = false;
        const next = this.queuedJob;
        this.queuedJob = null;
        if (next) {
          this.startJob(next);
        }
      }
      return;
    }

    // Ignore stale info/bestmove lines emitted by a stopped search before readyok
    if (this.awaitingBarrier) return;

    const job = this.activeJob;
    if (!job) return;

    if (line.startsWith('info ') && line.includes(' score ') && line.includes(' pv ')) {
      const depthMatch = line.match(/\bdepth\s+(\d+)/);
      const mpvMatch = line.match(/\bmultipv\s+(\d+)/);
      const cpMatch = line.match(/\bscore\s+cp\s+(-?\d+)/);
      const mateMatch = line.match(/\bscore\s+mate\s+(-?\d+)/);
      const pvMatch = line.match(/\bpv\s+(.+)$/);

      const pvRank = mpvMatch ? Number(mpvMatch[1]) : 1;
      const depth = depthMatch ? Number(depthMatch[1]) : job.latest.depth;
      const turnMultiplier = getTurnFromFen(job.fen) === 'black' ? -1 : 1;

      const prevForRank = job.pvMap.get(pvRank);
      let cp = prevForRank?.cp ?? job.latest.cp;
      let mate: number | null = null;

      if (mateMatch) {
        mate = Number(mateMatch[1]) * turnMultiplier;
        cp = mate > 0 ? 10000 : -10000;
      } else if (cpMatch) {
        cp = Number(cpMatch[1]) * turnMultiplier;
        mate = null;
      }

      const pvUci = pvMatch ? pvMatch[1].trim().split(/\s+/).slice(0, 8) : (prevForRank?.pvUci ?? []);
      const bestMoveUci = pvUci[0] || prevForRank?.bestMoveUci || '';

      const evalItem: EngineEval = {
        fen: job.fen,
        depth,
        cp,
        mate,
        bestMoveUci,
        pvUci,
      };
      job.pvMap.set(pvRank, evalItem);

      if (pvRank === 1) {
        job.latest = evalItem;
        for (const sub of job.subscribers) {
          sub.onProgress?.(job.latest);
        }
      }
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

      const orderedMultiPv = Array.from(finished.pvMap.entries())
        .sort((a, b) => a[0] - b[0])
        .map(([, ev]) => ev)
        .filter((ev) => Boolean(ev.bestMoveUci));

      const secondEv = orderedMultiPv[1];
      if (secondEv) {
        finished.latest.secondBest = {
          cp: secondEv.cp,
          mate: secondEv.mate,
          bestMoveUci: secondEv.bestMoveUci,
          pvUci: secondEv.pvUci,
        };
      }

      if (finished.latest.depth > 0 && finished.latest.bestMoveUci) {
        void db.evalCache
          .put({
            ...finished.latest,
            fenKey: finished.fenKey,
            updatedAt: Date.now(),
          })
          .catch(() => {
            /* ignore cache write failures */
          });
      }

      const subs = finished.subscribers.splice(0);
      for (const sub of subs) {
        sub.resolve(finished.latest);
      }

      const mpvSubs = finished.multiPvSubscribers.splice(0);
      for (const sub of mpvSubs) {
        sub.resolve(orderedMultiPv.length ? orderedMultiPv : [finished.latest]);
      }
    }
  }

  public stop() {
    this.failJob(this.queuedJob, new StockfishCancelledError());
    this.queuedJob = null;

    if (this.activeJob) {
      this.failJob(this.activeJob, new StockfishCancelledError());
      this.activeJob = null;
      if (!this.awaitingBarrier) {
        this.awaitingBarrier = true;
        this.worker?.postMessage('stop');
        this.worker?.postMessage('isready');
      }
    }
  }

  private enqueueJob(newJob: RunningJob) {
    if (this.queuedJob) {
      this.failJob(this.queuedJob, new StockfishCancelledError());
      this.queuedJob = null;
    }

    if (this.activeJob) {
      this.failJob(this.activeJob, new StockfishCancelledError());
      this.activeJob = null;
      this.queuedJob = newJob;
      if (!this.awaitingBarrier) {
        this.awaitingBarrier = true;
        this.worker?.postMessage('stop');
        this.worker?.postMessage('isready');
      }
      return;
    }

    if (this.awaitingBarrier) {
      this.queuedJob = newJob;
      return;
    }

    this.startJob(newJob);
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

    return new Promise<EngineEval>((resolve, reject) => {
      const subscriber: JobSubscriber = {
        resolve,
        reject,
        onProgress: options.onProgress,
      };

      // 2. Coalesce with an identical queued job
      if (this.queuedJob && this.queuedJob.fenKey === fenKey && this.queuedJob.depth >= targetDepth) {
        this.queuedJob.subscribers.push(subscriber);
        return;
      }

      // 3. Coalesce with an identical active job
      if (
        !this.awaitingBarrier &&
        !this.queuedJob &&
        this.activeJob &&
        this.activeJob.fenKey === fenKey &&
        this.activeJob.depth >= targetDepth
      ) {
        this.activeJob.subscribers.push(subscriber);
        if (this.activeJob.latest.depth > 0) {
          options.onProgress?.(this.activeJob.latest);
        }
        return;
      }

      const newJob: RunningJob = {
        id: this.nextJobId++,
        fen,
        fenKey,
        depth: targetDepth,
        multiPv: 1,
        subscribers: [subscriber],
        multiPvSubscribers: [],
        pvMap: new Map(),
        latest: {
          fen,
          depth: 0,
          cp: 0,
          mate: null,
          bestMoveUci: '',
          pvUci: [],
        },
      };

      this.enqueueJob(newJob);
    });
  }

  /**
   * Evaluates top K candidate moves using Stockfish MultiPV.
   * Powers realistic human/club opponent deviations and tactical traps in Sparring mode.
   */
  public async evaluateMultiPv(
    fen: string,
    options: { depth?: number; multiPv?: number } = {},
  ): Promise<EngineEval[]> {
    const targetDepth = options.depth ?? 10;
    const multiPv = Math.max(1, Math.min(6, options.multiPv ?? 4));
    const fenKey = normalizeFenKey(fen);

    // Check IndexedDB cache first when multiPv <= 2 so repeated/cached positions resolve in 0ms
    if (multiPv <= 2) {
      try {
        const cached = await db.evalCache.get(fenKey);
        if (cached && cached.depth >= targetDepth && cached.bestMoveUci) {
          if (multiPv === 1) return [cached];
          if (cached.secondBest) {
            return [
              cached,
              {
                fen,
                depth: cached.depth,
                cp: cached.secondBest.cp,
                mate: cached.secondBest.mate,
                bestMoveUci: cached.secondBest.bestMoveUci,
                pvUci: cached.secondBest.pvUci,
              },
            ];
          }
        }
      } catch {
        /* ignore cache read error */
      }
    }

    await this.ensureWorker();

    return new Promise<EngineEval[]>((resolve, reject) => {
      const newJob: RunningJob = {
        id: this.nextJobId++,
        fen,
        fenKey,
        depth: targetDepth,
        multiPv,
        subscribers: [],
        multiPvSubscribers: [{ resolve, reject }],
        pvMap: new Map(),
        latest: {
          fen,
          depth: 0,
          cp: 0,
          mate: null,
          bestMoveUci: '',
          pvUci: [],
        },
      };

      this.enqueueJob(newJob);
    });
  }
}

export const stockfish = new StockfishClient();
