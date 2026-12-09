import type { SampleQuestion } from '../types';

// 動作確認用のサンプル問題（古文単語5問 / 古文文法5問）。
// dictId は public/data/kobun_master_dict.json の各項目を参照する。
export const SAMPLE_QUESTIONS: SampleQuestion[] = [
  {
    id: 'q_v1',
    mode: 'vocab',
    dictId: 'v_aware',
    correctMeaning: 'しみじみと感じる',
    acceptKeywords: ['しみじみ', '趣', '情感', '感動']
  },
  {
    id: 'q_v2',
    mode: 'vocab',
    dictId: 'v_ito',
    correctMeaning: 'とても',
    acceptKeywords: ['とても', 'たいそう', '非常に', 'すごく']
  },
  {
    id: 'q_v3',
    mode: 'vocab',
    dictId: 'v_utsukushi',
    correctMeaning: 'かわいい',
    acceptKeywords: ['かわいい', '可愛い', 'いとしい', '愛しい']
  },
  {
    id: 'q_v4',
    mode: 'vocab',
    dictId: 'v_okashi',
    correctMeaning: '趣がある',
    acceptKeywords: ['趣', 'おもしろ', '面白', '風流']
  },
  {
    id: 'q_v5',
    mode: 'vocab',
    dictId: 'v_ayashi',
    correctMeaning: '不思議だ',
    acceptKeywords: ['不思議', '怪し', 'ふしぎ']
  },
  {
    id: 'q_g1',
    mode: 'grammar',
    dictId: 'g_ru',
    correctMeaning: '受身',
    acceptKeywords: ['受身', '受け身', 'うけみ']
  },
  {
    id: 'q_g2',
    mode: 'grammar',
    dictId: 'g_kemu',
    correctMeaning: '過去推量',
    acceptKeywords: ['過去推量', '過去の推量', '昔の推量']
  },
  {
    id: 'q_g3',
    mode: 'grammar',
    dictId: 'g_nari',
    correctMeaning: '伝聞',
    acceptKeywords: ['伝聞', 'でんぶん', '聞いた']
  },
  {
    id: 'q_g4',
    mode: 'grammar',
    dictId: 'g_mu',
    correctMeaning: '意志',
    acceptKeywords: ['意志', 'いし', '意思', '〜う', 'よう']
  },
  {
    id: 'q_g5',
    mode: 'grammar',
    dictId: 'g_beshi',
    correctMeaning: '当然',
    acceptKeywords: ['当然', 'とうぜん', 'べき', 'はず']
  }
];
