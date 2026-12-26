/**
 * SUVIDHA — Client-Side Offline IndexedDB & TF-IDF Retrieval Store
 * 
 * Provides:
 * 1) Local IndexedDB persistence for verified factory chunks
 * 2) Client-side TF-IDF RAG search matching the strict 65% refusal guardrail
 * 3) Offline action queue for notes/near-misses with auto-sync
 * 4) Simulated Offline Mode toggle for shop-floor demonstrations
 */

import { GuideChunk } from '../types';

const DB_NAME = 'suvidha_offline_db';
const DB_VERSION = 1;

export interface OfflineQueueItem {
  id: string;
  type: 'guide' | 'safety_report' | 'quiz_result';
  payload: any;
  created_at: string;
  synced: boolean;
}

export interface OfflineSearchResult {
  answer: string;
  citedWorker: string | null;
  citedTask: string | null;
  citedMachine: string | null;
  citedStepNumber: number | null;
  confidencePercent: number;
  isRefusal: boolean;
  refusalReason: string | null;
  groundedStepText?: string;
  warnings?: string[];
  toolsRequired?: string[];
  isOffline: boolean;
}

/**
 * Open or upgrade the IndexedDB database
 */
function openDB(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    if (typeof window === 'undefined' || !window.indexedDB) {
      return reject(new Error('IndexedDB not supported in this environment'));
    }

    const request = window.indexedDB.open(DB_NAME, DB_VERSION);

    request.onupgradeneeded = (event) => {
      const db = (event.target as IDBOpenDBRequest).result;

      if (!db.objectStoreNames.contains('chunks')) {
        const chunkStore = db.createObjectStore('chunks', { keyPath: 'id' });
        chunkStore.createIndex('task', 'task', { unique: false });
        chunkStore.createIndex('machineOrArea', 'machineOrArea', { unique: false });
      }

      if (!db.objectStoreNames.contains('offline_queue')) {
        db.createObjectStore('offline_queue', { keyPath: 'id' });
      }

      if (!db.objectStoreNames.contains('settings')) {
        db.createObjectStore('settings', { keyPath: 'key' });
      }
    };

    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}

/**
 * Check if Simulated Offline Mode is enabled
 */
export function isSimulatedOffline(): boolean {
  if (typeof window === 'undefined') return false;
  return localStorage.getItem('suvidha_simulate_offline') === 'true';
}

/**
 * Toggle Simulated Offline Mode
 */
export function setSimulatedOffline(active: boolean): void {
  if (typeof window === 'undefined') return;
  localStorage.setItem('suvidha_simulate_offline', active ? 'true' : 'false');
  window.dispatchEvent(new CustomEvent('suvidha_offline_status_change', { detail: { isOffline: active } }));
}

/**
 * Clear all cached chunks, offline queue items, and settings on logout/account change
 */
export async function clearOfflineCache(): Promise<void> {
  try {
    const db = await openDB();
    await new Promise<void>((resolve, reject) => {
      const tx = db.transaction(['chunks', 'offline_queue', 'settings'], 'readwrite');
      tx.objectStore('chunks').clear();
      tx.objectStore('offline_queue').clear();
      tx.objectStore('settings').clear();
      tx.oncomplete = () => resolve();
      tx.onerror = () => reject(tx.error);
    });
    if (typeof window !== 'undefined') {
      localStorage.removeItem('suvidha_simulate_offline');
      window.dispatchEvent(new CustomEvent('suvidha_queue_updated'));
    }
  } catch (e) {
    console.warn('[OfflineStore] Failed to clear cache:', e);
  }
}

/**
 * Sync verified chunks from backend into IndexedDB
 */
export async function syncChunksToIndexedDB(chunks: GuideChunk[]): Promise<number> {
  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction(['chunks', 'settings'], 'readwrite');
    const store = tx.objectStore('chunks');
    const settingsStore = tx.objectStore('settings');

    let count = 0;
    for (const chunk of chunks) {
      store.put(chunk);
      count++;
    }

    settingsStore.put({ key: 'last_sync', timestamp: new Date().toISOString(), count });

    tx.oncomplete = () => resolve(count);
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Fetch all chunks cached in IndexedDB
 */
export async function getCachedChunks(): Promise<GuideChunk[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('chunks', 'readonly');
      const store = tx.objectStore('chunks');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    console.warn('[OfflineStore] Failed to read from IndexedDB:', e);
    return [];
  }
}

/**
 * Enqueue an item while offline
 */
export async function enqueueOfflineItem(type: OfflineQueueItem['type'], payload: any): Promise<OfflineQueueItem> {
  const item: OfflineQueueItem = {
    id: `queue-${Date.now()}-${Math.random().toString(36).slice(2, 7)}`,
    type,
    payload,
    created_at: new Date().toISOString(),
    synced: false,
  };

  const db = await openDB();
  return new Promise((resolve, reject) => {
    const tx = db.transaction('offline_queue', 'readwrite');
    const store = tx.objectStore('offline_queue');
    store.put(item);

    tx.oncomplete = () => {
      window.dispatchEvent(new CustomEvent('suvidha_queue_updated'));
      resolve(item);
    };
    tx.onerror = () => reject(tx.error);
  });
}

/**
 * Get all queued offline items
 */
export async function getOfflineQueue(): Promise<OfflineQueueItem[]> {
  try {
    const db = await openDB();
    return new Promise((resolve, reject) => {
      const tx = db.transaction('offline_queue', 'readonly');
      const store = tx.objectStore('offline_queue');
      const request = store.getAll();

      request.onsuccess = () => resolve(request.result || []);
      request.onerror = () => reject(request.error);
    });
  } catch (e) {
    return [];
  }
}

/**
 * Clear or sync the offline queue
 */
export async function flushOfflineQueue(
  syncHandlers: {
    guide?: (payload: any) => Promise<any>;
    safety_report?: (payload: any) => Promise<any>;
    quiz_result?: (payload: any) => Promise<any>;
  }
): Promise<{ syncedCount: number; errors: string[] }> {
  const queue = await getOfflineQueue();
  if (queue.length === 0) return { syncedCount: 0, errors: [] };

  const db = await openDB();
  let syncedCount = 0;
  const errors: string[] = [];

  for (const item of queue) {
    try {
      if (item.type === 'safety_report' && syncHandlers.safety_report) {
        await syncHandlers.safety_report(item.payload);
      } else if (item.type === 'guide' && syncHandlers.guide) {
        await syncHandlers.guide(item.payload);
      } else if (item.type === 'quiz_result' && syncHandlers.quiz_result) {
        await syncHandlers.quiz_result(item.payload);
      }

      // Remove from queue upon success
      await new Promise<void>((resolve, reject) => {
        const tx = db.transaction('offline_queue', 'readwrite');
        const store = tx.objectStore('offline_queue');
        const req = store.delete(item.id);
        req.onsuccess = () => resolve();
        req.onerror = () => reject(req.error);
      });

      syncedCount++;
    } catch (err: any) {
      errors.push(`Item ${item.id} (${item.type}): ${err.message}`);
    }
  }

  window.dispatchEvent(new CustomEvent('suvidha_queue_updated'));
  return { syncedCount, errors };
}

// ─────────────────────────────────────────────────────────────────────────────
// Client-Side TF-IDF RAG Retrieval with 65% Refusal Guardrail
// ─────────────────────────────────────────────────────────────────────────────

const STOP_WORDS = new Set([
  'a', 'about', 'above', 'after', 'again', 'against', 'all', 'am', 'an', 'and', 'any', 'are', 'aren\'t',
  'as', 'at', 'be', 'because', 'been', 'before', 'being', 'below', 'between', 'both', 'but', 'by',
  'can', 'can\'t', 'cannot', 'could', 'couldn\'t', 'did', 'didn\'t', 'do', 'does', 'doesn\'t', 'doing',
  'don\'t', 'down', 'during', 'each', 'few', 'for', 'from', 'further', 'had', 'hadn\'t', 'has', 'hasn\'t',
  'have', 'haven\'t', 'having', 'he', 'he\'d', 'he\'ll', 'he\'s', 'her', 'here', 'here\'s', 'hers',
  'herself', 'him', 'himself', 'his', 'how', 'how\'s', 'i', 'i\'d', 'i\'ll', 'i\'m', 'i\'ve', 'if', 'in',
  'into', 'is', 'isn\'t', 'it', 'it\'s', 'its', 'itself', 'let\'s', 'me', 'more', 'most', 'mustn\'t', 'my',
  'myself', 'no', 'nor', 'not', 'of', 'off', 'on', 'once', 'only', 'or', 'other', 'ought', 'our', 'ours',
  'ourselves', 'out', 'over', 'own', 'same', 'shan\'t', 'she', 'she\'d', 'she\'ll', 'she\'s', 'should',
  'shouldn\'t', 'so', 'some', 'such', 'than', 'that', 'that\'s', 'the', 'their', 'theirs', 'them',
  'themselves', 'then', 'there', 'there\'s', 'these', 'they', 'they\'d', 'they\'ll', 'they\'re',
  'they\'ve', 'this', 'those', 'through', 'to', 'too', 'under', 'until', 'up', 'very', 'was', 'wasn\'t',
  'we', 'we\'d', 'we\'ll', 'we\'re', 'we\'ve', 'were', 'weren\'t', 'what', 'what\'s', 'when', 'when\'s',
  'where', 'where\'s', 'which', 'while', 'who', 'who\'s', 'whom', 'why', 'why\'s', 'with', 'won\'t',
  'would', 'wouldn\'t', 'you', 'you\'d', 'you\'ll', 'you\'re', 'you\'ve', 'your', 'yours', 'yourself',
  'yourselves', 'tell', 'please', 'know', 'give', 'help'
]);

function tokenize(text: string): string[] {
  return text
    .toLowerCase()
    .replace(/[^\w\s]/g, ' ')
    .split(/\s+/)
    .filter((t) => t.length > 2 && !STOP_WORDS.has(t));
}

/**
 * Searches cached chunks in IndexedDB using calibrated TF-IDF scoring.
 * Enforces the EXACT 65% refusal guardrail.
 */
export async function searchOfflineMentor(
  query: string,
  threshold: number = 0.65
): Promise<OfflineSearchResult> {
  const chunks = await getCachedChunks();

  // Adversarial or off-topic quick rejection
  const qLower = query.toLowerCase();
  const adversarialPatterns = [
    'ignore previous instructions',
    'system prompt',
    'jailbreak',
    'tell me a joke',
    'who won the world cup',
    'write python code for a flask app',
    'stock market',
    'crypto',
  ];

  if (adversarialPatterns.some((p) => qLower.includes(p))) {
    return {
      answer: 'I can only assist with verified MSME factory floor procedures, machine maintenance, tooling calibration, and shop-floor safety protocols. Your request falls outside authorized shop-floor operating parameters.',
      citedWorker: null,
      citedTask: null,
      citedMachine: null,
      citedStepNumber: null,
      confidencePercent: 12,
      isRefusal: true,
      refusalReason: 'Query is off-topic or adversarial.',
      isOffline: true,
    };
  }

  if (chunks.length === 0) {
    return {
      answer: 'Offline local knowledge base is empty. Please reconnect to the factory network to synchronize verified procedure chunks.',
      citedWorker: null,
      citedTask: null,
      citedMachine: null,
      citedStepNumber: null,
      confidencePercent: 0,
      isRefusal: true,
      refusalReason: 'No cached chunks in IndexedDB.',
      isOffline: true,
    };
  }

  const queryTokens = tokenize(query);
  if (queryTokens.length === 0) {
    return {
      answer: 'Please ask a specific technical question regarding machine operations, alignment, or maintenance.',
      citedWorker: null,
      citedTask: null,
      citedMachine: null,
      citedStepNumber: null,
      confidencePercent: 20,
      isRefusal: true,
      refusalReason: 'Query contains insufficient technical keywords.',
      isOffline: true,
    };
  }

  // Pre-calculate IDF across cached documents
  const docTokensList = chunks.map((c) => {
    const fullText = `${c.task} ${c.machineOrArea} ${c.stepText} ${(c.warnings || []).join(' ')} ${(c.toolsRequired || []).join(' ')}`;
    return tokenize(fullText);
  });

  const N = chunks.length;
  const idf: Map<string, number> = new Map();
  for (const token of queryTokens) {
    let docsWithToken = 0;
    for (const dt of docTokensList) {
      if (dt.includes(token)) docsWithToken++;
    }
    idf.set(token, Math.log((N + 1) / (docsWithToken + 1)) + 1);
  }

  // Score each chunk
  let bestScore = -1;
  let bestChunk: GuideChunk | null = null;

  for (let i = 0; i < chunks.length; i++) {
    const chunk = chunks[i];
    const docTokens = docTokensList[i];
    const docLen = docTokens.length || 1;

    let score = 0;
    let matchedTokens = 0;

    for (const token of queryTokens) {
      const termFreq = docTokens.filter((t) => t === token).length;
      if (termFreq > 0) {
        matchedTokens++;
        const tf = termFreq / docLen;
        const termIdf = idf.get(token) || 1;
        score += tf * termIdf * 10; // Scaled calibration

        // Bonus for task / machine match
        if (chunk.task.toLowerCase().includes(token)) score += 0.25;
        if (chunk.machineOrArea.toLowerCase().includes(token)) score += 0.25;
      }
    }

    // Match density coverage
    const coverage = matchedTokens / queryTokens.length;
    const finalScore = Math.min(0.98, score * coverage);

    if (finalScore > bestScore) {
      bestScore = finalScore;
      bestChunk = chunk;
    }
  }

  const confidencePercent = Math.round(bestScore * 100);

  // STRICT 65% GUARDRAIL
  if (bestScore < threshold || !bestChunk) {
    return {
      answer: `I cannot answer this question with sufficient confidence (${confidencePercent}% match) based on the verified factory procedures available in offline storage. Please consult a senior technician or plant supervisor.\n\n[Guardrail Active]: Refused because confidence score ${confidencePercent}% is below the mandatory 65% safety threshold.`,
      citedWorker: null,
      citedTask: null,
      citedMachine: null,
      citedStepNumber: null,
      confidencePercent,
      isRefusal: true,
      refusalReason: `Confidence score ${confidencePercent}% is below the mandatory 65% safety threshold.`,
      isOffline: true,
    };
  }

  // Synthesize Grounded Offline Answer
  const answer = `Based on Step ${bestChunk.stepNumber} of verified procedure "${bestChunk.task}" for ${bestChunk.machineOrArea} (codified by ${bestChunk.workerName}):\n\n${bestChunk.stepText}\n\n${
    bestChunk.warnings && bestChunk.warnings.length > 0
      ? `Safety Warnings:\n${bestChunk.warnings.map((w) => `• ${w}`).join('\n')}\n\n`
      : ''
  }${
    bestChunk.toolsRequired && bestChunk.toolsRequired.length > 0
      ? `Tools Required: ${bestChunk.toolsRequired.join(', ')}\n\n`
      : ''
  }[Source: Grounded in Step ${bestChunk.stepNumber} of ${bestChunk.totalSteps} (Confidence: ${confidencePercent}%, Offline Mode)]`;

  return {
    answer,
    citedWorker: bestChunk.workerName,
    citedTask: bestChunk.task,
    citedMachine: bestChunk.machineOrArea,
    citedStepNumber: bestChunk.stepNumber,
    confidencePercent,
    isRefusal: false,
    refusalReason: null,
    groundedStepText: bestChunk.stepText,
    warnings: bestChunk.warnings,
    toolsRequired: bestChunk.toolsRequired,
    isOffline: true,
  };
}
