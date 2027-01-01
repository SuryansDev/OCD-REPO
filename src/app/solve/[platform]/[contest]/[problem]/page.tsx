import type { Metadata } from 'next';
import { notFound } from 'next/navigation';
import SolvePage from '@/components/solve/SolvePage';
import { judgeProblemFromPath, judgeProblemId } from '@/lib/judge';
import { formatProblemTitle } from '@/lib/taskParser';

interface Props {
  params: { platform: string; contest: string; problem: string };
}

const read = ({ params }: Props) => judgeProblemFromPath(params.platform, params.contest, params.problem);

export function generateMetadata(props: Props): Metadata {
  const problem = read(props);
  return { title: problem ? `${formatProblemTitle(judgeProblemId(problem), problem.platform)} · OCD` : 'Problem not found · OCD' };
}

/** Solves one problem with the CF Side Editor extension beside the statement. */
export default function Page(props: Props) {
  const problem = read(props);
  if (!problem) notFound();
  return <SolvePage problem={problem} />;
}
