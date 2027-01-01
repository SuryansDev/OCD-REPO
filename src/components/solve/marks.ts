import type { ReportState } from './useSubmissions';
import { isSameJudgeProblem, judgeProblemId, type JudgeProblem } from '@/lib/judge';

export const isAccepted = (verdict: string) => verdict === 'AC';
/**
 * Accepted, and the server found it on the judge as well, or is still waiting for that. What the extension says alone
 * is not enough: it can be about an older submission.
 */
export const isSolve = ({ verdict, report }: { verdict: string; report: ReportState }) =>
  isAccepted(verdict) && (report === 'confirmed' || report === 'waiting' || report === 'later');
export const isSubmissionTo = (problem: JudgeProblem, problemId: string) => isSameJudgeProblem(problem.platform, judgeProblemId(problem), problemId);
