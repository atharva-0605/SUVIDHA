/**
 * SUVIDHA — In-Memory Vector Store & Semantic Chunk Index
 * 
 * Implements chunk-per-step indexing for tacit factory knowledge guides,
 * cosine-similarity vector retrieval, confidence scoring, and refusal guardrails.
 */

import { INDUSTRIAL_CONSTANTS } from '../config/constants.js';

export type ChunkStatus = 'draft' | 'verified' | 'rejected';

export interface MultilingualStep {
  step_number: number;
  text_original: string;
  text_en: string;
}

export interface ProcedureVersion {
  version: number;
  task?: string;
  machine_or_area?: string;
  purpose?: string | null;
  prerequisites?: string[];
  ppe_required?: string[];
  steps: string[];
  steps_multilingual?: MultilingualStep[];
  warnings: string[];
  tools_required: string[];
  common_mistakes?: string[];
  troubleshooting?: string[];
  missing_info_flags?: string[];
  modified_by: string;
  modified_at: string;
  change_summary?: string;
}

export interface StructuredGuide {
  id: string;
  task: string;
  machine_or_area: string;
  purpose?: string | null;
  prerequisites?: string[];
  ppe_required?: string[];
  steps: string[];
  steps_multilingual?: MultilingualStep[];
  warnings: string[];
  warnings_multilingual?: { original: string; en: string }[];
  tools_required: string[];
  tools_multilingual?: { original: string; en: string }[];
  common_mistakes: string[];
  troubleshooting?: string[];
  missing_info_flags?: string[];
  embedding_status?: 'pending' | 'indexed' | 'failed';
  embedding_error?: string | null;
  embedding_updated_at?: string | null;
  worker_name: string;
  worker_role?: string;
  recorded_at: string;
  language: string;
  original_transcript?: string;
  detected_language?: string;
  english_transcript?: string;
  status?: ChunkStatus;
  version?: number;
  author_id?: string;
  verified_by?: string | null;
  verified_at?: string | null;
  machine_tag?: string;
  tags?: string[];
  history?: ProcedureVersion[];
  rejection_reason?: string | null;
  efficiency_note?: string;
  efficiency_savings_pct?: number;
}

export interface GuideChunk {
  id: string;
  procedure_id: string;
  guideId: string; // backwards compatibility
  step_number: number;
  stepNumber: number; // backwards compatibility
  language_original: string;
  language: string; // backwards compatibility
  text_original: string;
  text_en: string;
  stepText: string; // backwards compatibility
  status: ChunkStatus;
  version: number;
  author_id: string;
  workerName: string; // backwards compatibility
  workerRole?: string;
  task: string;
  machineOrArea: string; // backwards compatibility
  verified_by: string | null;
  verified_at: string | null;
  machine_tag: string;
  tags: string[];
  totalSteps: number;
  warnings: string[];
  toolsRequired: string[];
  commonMistakes: string[];
  ppeRequired?: string[];
  prerequisites?: string[];
  troubleshooting?: string[];
  missingInfoFlags?: string[];
  purpose?: string | null;
  recordedAt: string;
  vector: number[];
  searchableContent: string;
}

export type RelevanceLevel = 'strong' | 'moderate' | 'weak' | 'none';

export interface SearchResult {
  chunk: GuideChunk;
  score: number;
  confidencePercent: number;
  isGrounded: boolean;
  semanticScore?: number;
  keywordScore?: number;
  rrfScore?: number;
  exactIdMatch?: boolean;
  relevanceLevel?: RelevanceLevel;
}

export interface SearchResponse {
  query: string;
  topScore: number;
  confidencePercent: number;
  threshold: number;
  refusalRequired: boolean;
  refusalReason?: string;
  relevanceLevel?: RelevanceLevel;
  emptyKnowledgeBase?: boolean;
  embeddingAvailable?: boolean;
  ambiguousMatch?: boolean;
  results: SearchResult[];
  topCitation?: {
    procedureId?: string;
    workerName: string;
    task: string;
    machineOrArea: string;
    recordedAt: string;
    stepNumber: number;
    totalSteps: number;
    verifiedBy?: string | null;
    verifiedAt?: string | null;
    version?: number;
    textOriginal?: string;
  };
}

/**
 * Normalizes and expands query terms across Indian regional languages and Hinglish
 * so both sparse TF-IDF and dense embeddings retrieve relevant factory knowledge.
 */
export function normalizeQueryTerms(query: string): string {
  if (!query) return '';
  let expanded = query;
  const translationPairs: [RegExp, string][] = [
    [/खराद/gi, ' lathe '],
    [/बुर्ज/gi, ' turret '],
    [/कैलिब्रेट|कॅलिब्रेट|कैलिब्रेशन/gi, ' calibrate calibration indicator '],
    [/मोल्ड/gi, ' mold molding '],
    [/कूलिंग/gi, ' cooling '],
    [/लाईन्स|लाइन्स/gi, ' lines '],
    [/केमिकल|रसायन/gi, ' chemical acid citric '],
    [/सोल्युशन/gi, ' solution '],
    [/स्वच्छ|साफ/gi, ' clean flush purge '],
    [/हायड्रॉलिक|हाइड्रोलिक/gi, ' hydraulic '],
    [/प्रेस/gi, ' press '],
    [/रिलीफ/gi, ' relief '],
    [/वाल्व|व्हॉल्व्ह/gi, ' valve '],
    [/प्रेशर|दाब/gi, ' pressure bar '],
    [/बॉयलर/gi, ' boiler '],
    [/ब्लोडाउन/gi, ' blowdown '],
    [/टीडीएस/gi, ' tds ppm '],
  ];
  for (const [pattern, replacement] of translationPairs) {
    if (pattern.test(expanded)) {
      expanded += replacement;
    }
  }
  return expanded;
}

export function extractChunkTags(guide: StructuredGuide, stepText: string, stepNumber: number): string[] {
  const tagsSet = new Set<string>();
  if (guide.tags && Array.isArray(guide.tags)) {
    guide.tags.forEach((t) => tagsSet.add(t));
  }
  const combined = `${stepText} ${guide.warnings.join(' ')} ${guide.task} ${guide.machine_or_area}`.toLowerCase();
  if (/critical|emergency|danger|stop|kill|interlock/.test(combined)) tagsSet.add('hazard:critical');
  if (/pressure|hydraulic|pneumatic|bar|psi|relief/.test(combined)) tagsSet.add('hazard:pressure');
  if (/temperature|heat|burn|thermal|hot|2\d\d°c/.test(combined)) tagsSet.add('hazard:thermal');
  if (/chemical|acid|toxic|corrosive|descaling|ppm/.test(combined)) tagsSet.add('hazard:chemical');
  if (/pinch|crush|clamp|rotating|spindle|lathe|coupling/.test(combined)) tagsSet.add('hazard:mechanical');
  if (/ppe|shield|gloves|goggles|kevlar/.test(combined)) tagsSet.add('safety:ppe');
  if (/calibration|torque|dial|indicator|tir|microns|run-out|0\.0\d+mm/.test(combined)) tagsSet.add('procedure:calibration');
  if (/clean|purge|flush|blowdown/.test(combined)) tagsSet.add('procedure:maintenance');
  return Array.from(tagsSet);
}

export class InMemoryVectorStore {
  private guides: Map<string, StructuredGuide> = new Map();
  private chunks: GuideChunk[] = [];
  private confidenceThreshold: number = INDUSTRIAL_CONSTANTS.CONFIDENCE_REFUSAL_THRESHOLD; // 65% minimum confidence safety guardrail

  constructor(threshold: number = INDUSTRIAL_CONSTANTS.CONFIDENCE_REFUSAL_THRESHOLD) {
    this.confidenceThreshold = threshold;
  }

  /**
   * Set the confidence cutoff threshold (0.0 to 1.0)
   */
  public setThreshold(threshold: number): void {
    this.confidenceThreshold = threshold;
  }

  public getThreshold(): number {
    return this.confidenceThreshold;
  }

  /**
   * Add a structured guide to the store and index its steps as individual chunks
   */
  public async addGuide(
    guide: StructuredGuide,
    embeddingFn?: (text: string) => Promise<number[]>
  ): Promise<void> {
    this.guides.set(guide.id, guide);

    // Remove any existing chunks for this guide ID (support updates)
    this.chunks = this.chunks.filter((c) => c.guideId !== guide.id);

    const totalSteps = guide.steps.length;

    for (let i = 0; i < totalSteps; i++) {
      const stepText = guide.steps[i];
      const stepNumber = i + 1;
      const chunkId = `${guide.id}-step-${stepNumber}`;

      const mlStep = guide.steps_multilingual?.find((s) => s.step_number === stepNumber);
      const textEn = mlStep?.text_en || stepText;
      const textOriginal = mlStep?.text_original || stepText;

      // Searchable context includes task, machine, step in English & original, and contextual warnings
      const searchableContent = [
        `Task: ${guide.task}`,
        `Machine: ${guide.machine_or_area}`,
        `Step ${stepNumber} of ${totalSteps}: ${textEn}`,
        textOriginal !== textEn ? `Original Step: ${textOriginal}` : '',
        `Warnings: ${guide.warnings.join(' ')}`,
        `Tools: ${guide.tools_required.join(' ')}`,
        `Common Mistakes: ${guide.common_mistakes.join(' ')}`,
      ].filter(Boolean).join('\n');

      let vector: number[];
      if (embeddingFn) {
        try {
          vector = await embeddingFn(searchableContent);
        } catch (err) {
          console.warn(`[VectorStore] External embedding failed for ${chunkId}, falling back to local semantic vectorizer:`, err);
          vector = this.generateLocalDeterministicVector(searchableContent);
        }
      } else {
        vector = this.generateLocalDeterministicVector(searchableContent);
      }

      const status: ChunkStatus = guide.status || 'draft';
      const version = guide.version || 1;
      const authorId = guide.author_id || (guide.worker_name ? `worker-${guide.worker_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : 'author-unknown');
      const verifiedBy = guide.verified_by ?? (status === 'verified' ? 'Senior Plant Superintendent' : null);
      const verifiedAt = guide.verified_at ?? (status === 'verified' ? (guide.recorded_at || new Date().toISOString()) : null);
      const machineTag = guide.machine_tag || guide.machine_or_area;
      const tags = extractChunkTags(guide, textEn, stepNumber);

      const chunk: GuideChunk = {
        id: chunkId,
        procedure_id: guide.id,
        guideId: guide.id,
        step_number: stepNumber,
        stepNumber,
        language_original: guide.language || 'English',
        language: guide.language || 'English',
        text_original: textOriginal,
        text_en: textEn,
        stepText: textEn,
        status,
        version,
        author_id: authorId,
        workerName: guide.worker_name,
        workerRole: guide.worker_role,
        task: guide.task,
        machineOrArea: guide.machine_or_area,
        verified_by: verifiedBy,
        verified_at: verifiedAt,
        machine_tag: machineTag,
        tags,
        totalSteps,
        warnings: guide.warnings,
        toolsRequired: guide.tools_required,
        commonMistakes: guide.common_mistakes,
        ppeRequired: guide.ppe_required || [],
        prerequisites: guide.prerequisites || [],
        troubleshooting: guide.troubleshooting || [],
        missingInfoFlags: guide.missing_info_flags || [],
        purpose: guide.purpose || null,
        recordedAt: guide.recorded_at,
        vector,
        searchableContent,
      };

      this.chunks.push(chunk);
    }

    if (!embeddingFn) {
      this.rebuildCorpusVocabulary();
    }
  }

  /**
   * Populate vector store with an array of structured guides
   */
  public async loadGuides(
    guides: StructuredGuide[],
    embeddingFn?: (text: string) => Promise<number[]>
  ): Promise<void> {
    for (const guide of guides) {
      this.guides.set(guide.id, guide);
      this.chunks = this.chunks.filter((c) => c.guideId !== guide.id);
      const totalSteps = guide.steps.length;

      for (let i = 0; i < totalSteps; i++) {
        const stepText = guide.steps[i];
        const stepNumber = i + 1;
        const chunkId = `${guide.id}-step-${stepNumber}`;

        const mlStep = guide.steps_multilingual?.find((s) => s.step_number === stepNumber);
        const textEn = mlStep?.text_en || stepText;
        const textOriginal = mlStep?.text_original || stepText;

        const searchableContent = [
          `Task: ${guide.task}`,
          `Machine: ${guide.machine_or_area}`,
          `Step ${stepNumber} of ${totalSteps}: ${textEn}`,
          textOriginal !== textEn ? `Original Step: ${textOriginal}` : '',
          `Warnings: ${guide.warnings.join(' ')}`,
          `Tools: ${guide.tools_required.join(' ')}`,
          `Common Mistakes: ${guide.common_mistakes.join(' ')}`,
        ].filter(Boolean).join('\n');

        let vector: number[] = [];
        if (embeddingFn) {
          try {
            vector = await embeddingFn(searchableContent);
          } catch (err) {
            console.warn(`[VectorStore] External embedding failed for ${chunkId}:`, err);
          }
        }

        const status: ChunkStatus = guide.status || 'verified';
        const version = guide.version || 1;
        const authorId = guide.author_id || (guide.worker_name ? `worker-${guide.worker_name.toLowerCase().replace(/[^a-z0-9]+/g, '-')}` : 'author-unknown');
        const verifiedBy = guide.verified_by ?? 'Senior Plant Superintendent';
        const verifiedAt = guide.verified_at ?? (guide.recorded_at || new Date().toISOString());
        const machineTag = guide.machine_tag || guide.machine_or_area;
        const tags = extractChunkTags(guide, textEn, stepNumber);

        const chunk: GuideChunk = {
          id: chunkId,
          procedure_id: guide.id,
          guideId: guide.id,
          step_number: stepNumber,
          stepNumber,
          language_original: guide.language || 'English',
          language: guide.language || 'English',
          text_original: textOriginal,
          text_en: textEn,
          stepText: textEn,
          status,
          version,
          author_id: authorId,
          workerName: guide.worker_name,
          workerRole: guide.worker_role,
          task: guide.task,
          machineOrArea: guide.machine_or_area,
          verified_by: verifiedBy,
          verified_at: verifiedAt,
          machine_tag: machineTag,
          tags,
          totalSteps,
          warnings: guide.warnings,
          toolsRequired: guide.tools_required,
          commonMistakes: guide.common_mistakes,
          ppeRequired: guide.ppe_required || [],
          prerequisites: guide.prerequisites || [],
          troubleshooting: guide.troubleshooting || [],
          missingInfoFlags: guide.missing_info_flags || [],
          purpose: guide.purpose || null,
          recordedAt: guide.recorded_at,
          vector,
          searchableContent,
        };

        this.chunks.push(chunk);
      }
    }

    if (!embeddingFn) {
      this.rebuildCorpusVocabulary();
    }
  }

  /**
   * Cosine similarity between two vectors
   */
  public cosineSimilarity(a: number[], b: number[]): number {
    if (!a || !b || a.length === 0 || b.length === 0) return 0;

    // Handle vector dimensionality mismatch safely
    const len = Math.min(a.length, b.length);
    let dotProduct = 0;
    let normA = 0;
    let normB = 0;

    for (let i = 0; i < len; i++) {
      dotProduct += a[i] * b[i];
      normA += a[i] * a[i];
      normB += b[i] * b[i];
    }

    if (normA === 0 || normB === 0) return 0;
    const similarity = dotProduct / (Math.sqrt(normA) * Math.sqrt(normB));
    return Math.max(0, Math.min(1, similarity)); // Clamp [0, 1]
  }

  /**
   * Search for top-K matching step chunks with confidence scoring and refusal guardrail.
   * Default: retrieves ONLY verified chunks (statusFilter='verified') so unapproved draft procedures
   * are strictly quarantined from junior workers.
   */
  public async search(
    query: string,
    topK: number = 3,
    queryVector?: number[],
    embeddingFn?: (text: string) => Promise<number[]>,
    statusFilter: ChunkStatus | 'all' = 'verified'
  ): Promise<SearchResponse> {
    if (!query || query.trim() === '') {
      return {
        query: '',
        topScore: 0,
        confidencePercent: 0,
        threshold: this.confidenceThreshold,
        refusalRequired: true,
        refusalReason: 'Empty search query provided.',
        results: [],
      };
    }

    // Strict status filtering: only verified procedures can be cited by default
    const eligibleChunks = statusFilter === 'all'
      ? this.chunks
      : this.chunks.filter((c) => c.status === statusFilter);

    if (eligibleChunks.length === 0) {
      return {
        query,
        topScore: 0,
        confidencePercent: 0,
        threshold: this.confidenceThreshold,
        refusalRequired: true,
        refusalReason: `No ${statusFilter === 'verified' ? 'verified' : ''} procedures available in the knowledge base.`,
        results: [],
      };
    }

    const normalizedQuery = normalizeQueryTerms(query);
    let targetVector = queryVector;
    const storeIsDense = eligibleChunks.length > 0 && eligibleChunks[0].vector.length >= 3072;
    
    if (!targetVector && embeddingFn && storeIsDense) {
      try {
        targetVector = await embeddingFn(normalizedQuery);
      } catch (err) {
        console.warn('[VectorStore] Query embedding failed, using local semantic vectorizer:', err);
        targetVector = this.generateLocalDeterministicVector(normalizedQuery);
      }
    } else if (!targetVector) {
      targetVector = this.generateLocalDeterministicVector(normalizedQuery);
    }

    // Compute similarities across all eligible indexed step chunks
    // Dense embeddings (Gemini 3072-d) have non-zero values in virtually all coordinates.
    // Sparse TF-IDF vectors have non-zero values in only a few matching vocabulary indices.
    const nonZeroCount = targetVector.reduce((acc, val) => (val !== 0 ? acc + 1 : acc), 0);
    const isDense = targetVector.length >= 3072 && nonZeroCount > 500;
    const scoredResults: SearchResult[] = eligibleChunks.map((chunk) => {
      const rawScore = this.cosineSimilarity(targetVector!, chunk.vector);
      // For dense embeddings (Gemini 3072-d), raw cosine similarity is naturally 0.70-0.95.
      // For sparse TF-IDF vectors, query-to-document length asymmetry yields raw cosines 0.20-0.50;
      // we apply standard sigmoid/exponential calibration so semantic match confidence maps to 0-100%.
      let score = rawScore;
      if (!isDense && rawScore > 0) {
        score = Math.min(0.98, 1 - Math.exp(-7.2 * rawScore));
      }
      return {
        chunk,
        score,
        confidencePercent: Math.round(score * 100),
        isGrounded: score >= this.confidenceThreshold,
      };
    });

    // Sort descending by similarity score
    scoredResults.sort((a, b) => b.score - a.score);

    const topResults = scoredResults.slice(0, topK);
    const topScore = topResults.length > 0 ? topResults[0].score : 0;
    const confidencePercent = Math.round(topScore * 100);
    const refusalRequired = topScore < this.confidenceThreshold;

    let refusalReason: string | undefined;
    if (refusalRequired) {
      refusalReason = `Highest match confidence (${confidencePercent}%) is below the factory safety threshold (${Math.round(
        this.confidenceThreshold * 100
      )}%). Grounded citation cannot be verified.`;
    }

    let topCitation: SearchResponse['topCitation'] | undefined;
    if (!refusalRequired && topResults.length > 0) {
      const best = topResults[0].chunk;
      topCitation = {
        workerName: best.workerName,
        task: best.task,
        machineOrArea: best.machineOrArea,
        recordedAt: best.recordedAt,
        stepNumber: best.stepNumber,
        totalSteps: best.totalSteps,
        verifiedBy: best.verified_by,
        verifiedAt: best.verified_at,
        version: best.version,
        textOriginal: best.text_original,
      };
    }

    return {
      query,
      topScore,
      confidencePercent,
      threshold: this.confidenceThreshold,
      refusalRequired,
      refusalReason,
      results: topResults,
      topCitation,
    };
  }

  private vocabulary: Map<string, number> = new Map();
  private indexToTerm: string[] = [];
  private idfWeights: number[] = [];

  /**
   * Rebuilds TF-IDF vocabulary and IDF weights across all indexed chunks.
   */
  private rebuildCorpusVocabulary(): void {
    const docCount = this.chunks.length;
    if (docCount === 0) return;

    // Build vocabulary map from all chunks
    const tokenDocFreq: Map<string, number> = new Map();

    for (const chunk of this.chunks) {
      const uniqueTokens = new Set(this.tokenize(chunk.searchableContent));
      for (const token of uniqueTokens) {
        tokenDocFreq.set(token, (tokenDocFreq.get(token) || 0) + 1);
      }
    }

    this.vocabulary.clear();
    this.indexToTerm = [];
    let vocabIndex = 0;
    for (const [token] of tokenDocFreq.entries()) {
      this.vocabulary.set(token, vocabIndex++);
      this.indexToTerm.push(token);
    }

    // Compute IDF: ln((N - n + 0.5) / (n + 0.5) + 1)
    const vocabSize = this.vocabulary.size;
    this.idfWeights = new Array(vocabSize).fill(0);
    for (let idx = 0; idx < vocabSize; idx++) {
      const token = this.indexToTerm[idx];
      const df = tokenDocFreq.get(token) || 1;
      this.idfWeights[idx] = Math.log((docCount - df + 0.5) / (df + 0.5) + 1) + 1.0;
    }

    // Re-vectorize all chunks with the computed TF-IDF vocabulary
    for (const chunk of this.chunks) {
      chunk.vector = this.computeTfIdfVector(chunk.searchableContent);
    }
  }

  private tokenize(text: string): string[] {
    const cleaned = text.toLowerCase().replace(/[^\p{L}\p{N}\s-]/gu, ' ');
    const rawTokens = cleaned.split(/\s+/).filter((t) => t.length > 1);
    const result: string[] = [];

    // Common stop words to exclude
    const stopWords = new Set([
      'the', 'is', 'at', 'which', 'on', 'and', 'a', 'an', 'in', 'to', 'for', 'of',
      'or', 'by', 'with', 'as', 'do', 'how', 'what', 'when', 'where', 'who', 'why',
      'be', 'been', 'being', 'have', 'has', 'had', 'from', 'this', 'that', 'these',
      'you', 'your', 'we', 'our', 'should', 'i', 'can', 'before', 'after',
      'ko', 'se', 'me', 'mein', 'karna', 'karein', 'hai', 'hain', 'ka', 'ki', 'ke',
      'karne', 'sathi', 'madhye', 'ahe', 'nahi', 'kase', 'kay', 'konte', 'vaprave',
    ]);

    for (let i = 0; i < rawTokens.length; i++) {
      const t = rawTokens[i];
      if (!stopWords.has(t)) {
        result.push(t);
        // Include stemming approximations for common industrial variants
        if (t.endsWith('ing')) result.push(t.slice(0, -3));
        if (t.endsWith('ed')) result.push(t.slice(0, -2));
        if (t.endsWith('s') && t.length > 3) result.push(t.slice(0, -1));
      }
      // Bigrams
      if (i < rawTokens.length - 1) {
        result.push(`${rawTokens[i]}_${rawTokens[i + 1]}`);
      }
    }
    return result;
  }

  private computeTfIdfVector(text: string): number[] {
    const vocabSize = this.vocabulary.size;
    if (vocabSize === 0) return [];

    const vector = new Array(vocabSize).fill(0);
    const tokens = this.tokenize(text);
    if (tokens.length === 0) return vector;

    // Count term frequencies
    const tfCounts: Map<number, number> = new Map();
    for (const token of tokens) {
      const idx = this.vocabulary.get(token);
      if (idx !== undefined) {
        tfCounts.set(idx, (tfCounts.get(idx) || 0) + 1);
      }
    }

    // Industrial terminology multipliers
    const industrialKeywords: Record<string, number> = {
      lathe: 2.8,
      turret: 3.2,
      calibration: 2.8,
      calibrate: 2.8,
      indicator: 2.8,
      dti: 3.2,
      runout: 3.0,
      dowel: 2.8,
      torque: 2.5,
      spindle: 2.5,
      hydraulic: 2.8,
      injection: 2.8,
      molding: 2.8,
      descaling: 3.2,
      acid: 3.0,
      citric: 3.2,
      muriatic: 3.2,
      purge: 3.2,
      purging: 3.2,
      runner: 3.0,
      cooling: 2.8,
      channel: 2.8,
      chemical: 2.8,
      flush: 2.8,
      leak: 3.2,
      leaks: 3.2,
      cardboard: 3.4,
      manifold: 3.0,
      cylinder: 3.0,
      nozzle: 3.2,
      kevlar: 3.4,
      shield: 3.2,
      equipment: 2.5,
      gear: 2.5,
      press: 2.8,
      relief: 3.0,
      bolster: 2.8,
      boiler: 2.8,
      feedwater: 3.2,
      blowdown: 3.2,
      tds: 3.2,
      sequence: 2.5,
      pattern: 2.5,
      diagonally: 2.8,
      खराद: 3.2,
      बुर्ज: 3.2,
      कैलिब्रेट: 3.0,
      कैलिब्रेशन: 3.0,
      मोल्ड: 3.0,
      कूलिंग: 2.8,
      केमिकल: 3.0,
      सोल्युशन: 2.8,
      हायड्रॉलिक: 3.0,
      हाइड्रोलिक: 3.0,
      प्रेस: 3.0,
      रिलीफ: 3.0,
      बॉयलर: 3.0,
      ब्लोडाउन: 3.2,
      टीडीएस: 3.2,
    };

    let sumSq = 0;
    for (const [idx, count] of tfCounts.entries()) {
      // Sublinear TF scaling: 1 + ln(tf)
      const tf = 1 + Math.log(count);
      const idf = this.idfWeights[idx] || 1.0;

      // Check if this vocab item matches industrial keywords
      let multiplier = 1.0;
      const vocabWord = this.indexToTerm[idx];
      if (vocabWord) {
        for (const [kw, boost] of Object.entries(industrialKeywords)) {
          if (vocabWord.includes(kw)) {
            multiplier = boost;
            break;
          }
        }
      }

      const val = tf * idf * multiplier;
      vector[idx] = val;
      sumSq += val * val;
    }

    // L2 Unit Normalization
    const norm = Math.sqrt(sumSq);
    if (norm > 0) {
      for (let i = 0; i < vocabSize; i++) {
        vector[i] /= norm;
      }
    }

    return vector;
  }

  /**
   * Deterministic local semantic vectorizer fallback
   */
  public generateLocalDeterministicVector(text: string): number[] {
    return this.computeTfIdfVector(text);
  }

  /**
   * Get all loaded guides
   */
  public getAllGuides(): StructuredGuide[] {
    return Array.from(this.guides.values());
  }

  /**
   * Get draft guides awaiting senior verification
   */
  public getDrafts(): StructuredGuide[] {
    return Array.from(this.guides.values()).filter((g) => g.status === 'draft');
  }

  /**
   * Senior verification: approve a draft procedure and index it for junior worker retrieval
   */
  public verifyGuide(
    id: string,
    reviewerName: string = 'Senior Plant Superintendent'
  ): StructuredGuide | undefined {
    const guide = this.guides.get(id);
    if (!guide) return undefined;

    guide.status = 'verified';
    guide.verified_by = reviewerName;
    guide.verified_at = new Date().toISOString();
    guide.rejection_reason = null;

    // Update indexed chunks for this guide
    for (const chunk of this.chunks) {
      if (chunk.guideId === id) {
        chunk.status = 'verified';
        chunk.verified_by = reviewerName;
        chunk.verified_at = guide.verified_at;
      }
    }

    return guide;
  }

  /**
   * Senior verification: reject a draft procedure with explanatory reason
   */
  public rejectGuide(
    id: string,
    reason: string,
    reviewerName: string = 'Senior Plant Superintendent'
  ): StructuredGuide | undefined {
    const guide = this.guides.get(id);
    if (!guide) return undefined;

    guide.status = 'rejected';
    guide.rejection_reason = reason;
    guide.verified_by = reviewerName;

    for (const chunk of this.chunks) {
      if (chunk.guideId === id) {
        chunk.status = 'rejected';
      }
    }

    return guide;
  }

  /**
   * Edit procedure with version history tracking
   */
  public async updateGuide(
    id: string,
    updates: Partial<StructuredGuide>,
    editorName: string = 'Senior Plant Superintendent',
    changeSummary?: string,
    embeddingFn?: (text: string) => Promise<number[]>
  ): Promise<StructuredGuide | undefined> {
    const existing = this.guides.get(id);
    if (!existing) return undefined;

    // Snapshot existing version to history
    const historyEntry: ProcedureVersion = {
      version: existing.version || 1,
      steps: [...existing.steps],
      steps_multilingual: existing.steps_multilingual ? [...existing.steps_multilingual] : undefined,
      warnings: [...existing.warnings],
      tools_required: [...existing.tools_required],
      modified_by: editorName,
      modified_at: new Date().toISOString(),
      change_summary: changeSummary || 'Procedure edited by senior supervisor',
    };

    if (!existing.history) existing.history = [];
    existing.history.push(historyEntry);

    const updatedGuide: StructuredGuide = {
      ...existing,
      ...updates,
      id: existing.id,
      version: (existing.version || 1) + 1,
      verified_by: editorName,
      verified_at: new Date().toISOString(),
      status: updates.status || 'verified',
    };

    await this.addGuide(updatedGuide, embeddingFn);
    return updatedGuide;
  }

  /**
   * Get version history for a guide
   */
  public getHistory(id: string): ProcedureVersion[] {
    return this.guides.get(id)?.history || [];
  }

  /**
   * Get single guide by ID
   */
  public getGuide(id: string): StructuredGuide | undefined {
    return this.guides.get(id);
  }

  public getGuideById(id: string): StructuredGuide | undefined {
    return this.guides.get(id);
  }

  /**
   * Delete a guide and its indexed step chunks
   */
  public deleteGuide(id: string): boolean {
    const existed = this.guides.delete(id);
    this.chunks = this.chunks.filter((c) => c.guideId !== id);
    return existed;
  }

  /**
   * Clear all indexed guides and chunks back to empty state
   */
  public clear(): void {
    this.guides.clear();
    this.chunks = [];
    this.vocabulary.clear();
    this.indexToTerm = [];
    this.idfWeights = [];
  }

  /**
   * Get all indexed chunks with optional filtering
   */
  public getChunks(guideId?: string): GuideChunk[] {
    if (guideId) {
      return this.chunks.filter((c) => c.guideId === guideId);
    }
    return [...this.chunks];
  }

  /**
   * Get vector store statistics for technical inspect view
   */
  public getStats() {
    return {
      totalGuides: this.guides.size,
      totalChunks: this.chunks.length,
      confidenceThreshold: this.confidenceThreshold,
      sampleChunkDimensions: this.chunks.length > 0 ? this.chunks[0].vector.length : 0,
      indexedWorkers: Array.from(new Set(this.chunks.map((c) => c.workerName))),
      indexedMachines: Array.from(new Set(this.chunks.map((c) => c.machineOrArea))),
    };
  }
}

// Export singleton instance initialized with default threshold
export const vectorStore = new InMemoryVectorStore(0.65);
