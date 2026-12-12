import type { ChatSource } from '@/services/socraticService';
import type { AIAction } from '@/services/courseAgentExecutor';

export interface AIPanelContext {
  projectName: string;
  partTitle: string;
  chapterTitle: string;
  paraName: string;
  notionName: string;
  notion?: any;
  type?: string;
}

export interface SocraticData {
  feedback: any[];
  bloomScore: any;
  isAnalyzing: boolean;
  analyzeContent: (content: string, context?: any) => Promise<void>;
  onDismissFeedback: (id: string) => void;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant' | 'system';
  content: string;
  actions?: AIAction[];
  plan?: string;
  isActionExecuted?: boolean;
  sources?: ChatSource[];
  refused?: boolean;
  /** Le sujet de la question n'est pas encore dans le cours (réponse non tirée du cours). */
  notInCourse?: boolean;
}

export type AIPanelTab = 'chat' | 'audit';
