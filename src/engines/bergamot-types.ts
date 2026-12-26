/** Shared types for the bergamot WASM runtime. */

/** Files handed to the bergamot runtime for one language pair. */
export interface BergamotModelFiles {
  model: ArrayBuffer;
  lexicalShortlist: ArrayBuffer;
  /** Single shared vocab, or [srcVocab, trgVocab] for split-vocab packs. */
  vocabs: ArrayBuffer[];
}

export interface BergamotTranslator {
  translate(text: string, options?: { html?: boolean }): Promise<string>;
  destroy?: () => void;
}

export interface BergamotRuntime {
  createTranslator(
    files: BergamotModelFiles,
    pair: { source: string; target: string },
  ): Promise<BergamotTranslator>;
}

export type BergamotRuntimeLoader = () => Promise<BergamotRuntime>;
