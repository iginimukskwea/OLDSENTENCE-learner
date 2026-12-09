export type StudioTab = 'import' | 'corpus' | 'generate' | 'transfer';

export interface PendingSentence {
  word: string;
  sentence: string;
  annotated: string;
}
