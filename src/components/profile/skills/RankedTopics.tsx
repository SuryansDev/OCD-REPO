import type { TopicCount } from '@/lib/profileAnalytics';

interface RankedTopicsProps {
  title: string;
  topics: TopicCount[];
  /** Fill of the bars, in the platform's colour. */
  barClassName: string;
}

/** Topics from most to least solved. The line under each name is its bar, measured against the strongest topic. */
export default function RankedTopics({ title, topics, barClassName }: RankedTopicsProps) {
  const most = Math.max(1, ...topics.map((t) => t.count));

  return (
    <div>
      <h3 className="text-[13px] font-semibold leading-5 text-surface-900 dark:text-surface-100 mb-1">{title}</h3>
      <ol
        className="grid grid-cols-1 sm:grid-cols-2 sm:grid-flow-col sm:[grid-template-rows:repeat(var(--rows),auto)] gap-x-8"
        style={{ ['--rows' as string]: Math.ceil(topics.length / 2) }}
      >
        {topics.map((topic, i) => (
          <li key={topic.tag} className="group min-w-0">
            <div className="flex items-center justify-between gap-3 h-[30px] text-[13px]">
              <span
                className="truncate text-surface-700 dark:text-surface-300 group-hover:text-surface-900 dark:group-hover:text-white transition-colors"
                title={topic.tag}
              >
                {topic.tag}
              </span>
              <span className="font-medium tabular-nums text-surface-900 dark:text-white">{topic.count.toLocaleString()}</span>
            </div>
            <div className="h-0.5 rounded-full bg-surface-200/70 dark:bg-surface-800">
              <div
                className={`grow-x h-full rounded-full ${barClassName}`}
                style={{ width: `${Math.max(2, (topic.count / most) * 100)}%`, ['--i' as string]: i * 0.6 }}
              />
            </div>
          </li>
        ))}
      </ol>
    </div>
  );
}
