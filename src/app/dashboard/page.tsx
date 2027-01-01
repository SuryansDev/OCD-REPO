'use client';

import { useMemo, useState } from 'react';
import Confetti from '@/components/Confetti';
import Navbar from '@/components/Navbar';
import AlumniView from '@/components/dashboard/AlumniView';
import AssignCard from '@/components/dashboard/AssignCard';
import AssignmentsCard from '@/components/dashboard/AssignmentsCard';
import CohortCard from '@/components/dashboard/CohortCard';
import DashboardSkeleton from '@/components/dashboard/DashboardSkeleton';
import IncomingRequests from '@/components/dashboard/IncomingRequests';
import LeaderboardCard from '@/components/dashboard/LeaderboardCard';
import MenteeModal from '@/components/dashboard/MenteeModal';
import OverviewStrip from '@/components/dashboard/OverviewStrip';
import PromotionModal from '@/components/dashboard/PromotionModal';
import RequestMentorCard from '@/components/dashboard/RequestMentorCard';
import TaskGroupModal from '@/components/dashboard/TaskGroupModal';
import { useEntrance } from '@/components/motion/useEntrance';
import { getMenteeStats, groupTasks, pickNextTask, type TaskGroup } from '@/components/dashboard/taskGroups';
import { useDashboard } from '@/components/dashboard/useDashboard';
import { computeStreak } from '@/lib/streaks';
import type { UserProfile } from '@/lib/types';
import { RefreshCw, UserPlus } from 'lucide-react';

export default function Dashboard() {
  const d = useDashboard();
  const { profile, myTasks, myMentees, myMentors, assignedTasks, menteeAllTasks } = d;
  const [openGroup, setOpenGroup] = useState<TaskGroup | null>(null);
  const [openMentee, setOpenMentee] = useState<UserProfile | null>(null);
  const loading = d.loading || !profile;
  const entrance = useEntrance(!loading);

  // Everything I assigned, plus everything anyone assigned to my mentees
  const cohortTasks = useMemo(
    () => Array.from(new Map([...assignedTasks, ...menteeAllTasks].map((t) => [t.id, t])).values()),
    [assignedTasks, menteeAllTasks]
  );
  const menteeIds = useMemo(() => new Set(myMentees.map((mentee) => mentee.id)), [myMentees]);
  const taskGroups = useMemo(() => groupTasks(cohortTasks), [cohortTasks]);
  const menteeStats = useMemo(() => getMenteeStats(myMentees, menteeAllTasks), [myMentees, menteeAllTasks]);

  const myStreak = useMemo(() => computeStreak(myTasks), [myTasks]);
  const nextTask = useMemo(() => pickNextTask(myTasks), [myTasks]);

  if (d.loadFailed && !profile) {
    return (
      <div className="min-h-screen flex items-center justify-center p-6">
        <div className="card p-8 max-w-md text-center animate-scale-in">
          <h1 className="text-xl font-black text-surface-900 dark:text-surface-100">Your dashboard didn&apos;t load</h1>
          <p className="text-sm text-surface-500 dark:text-surface-400 mt-2 mb-5">The server didn&apos;t answer. Your tasks and streak are safe.</p>
          <button onClick={d.refresh} className="btn-primary">
            <RefreshCw className="w-4 h-4" /> Try again
          </button>
        </div>
      </div>
    );
  }
  if (loading) {
    return (
      <div className="min-h-screen bg-surface-50 dark:bg-surface-950 transition-colors duration-150">
        <Navbar key="nav" />
        <DashboardSkeleton />
      </div>
    );
  }
  if (profile.year === 'Alumni') {
    return <AlumniView profile={profile} menteeCount={myMentees.length} assignedCount={assignedTasks.length} />;
  }

  const isStaff = profile.role === 'common_mentor' || profile.role === 'admin';
  const completedCount = myTasks.filter((t) => t.status === 'Completed').length;
  const pendingCount = myTasks.length - completedCount;

  return (
    <div className="min-h-screen bg-surface-50 dark:bg-surface-950 relative transition-colors duration-150">
      {(d.showConfetti || profile.just_promoted) && <Confetti />}
      <Navbar key="nav" fullName={profile.full_name} role={profile.role as any} />

      {profile.just_promoted && <PromotionModal year={profile.year} onContinue={d.acknowledgePromotion} />}
      {openGroup && <TaskGroupModal group={openGroup} onClose={() => setOpenGroup(null)} />}
      {openMentee && (
        <MenteeModal
          mentee={openMentee}
          stats={menteeStats[openMentee.id]}
          viewerId={profile.id}
          onClose={() => setOpenMentee(null)}
        />
      )}

      <main key="page" className={`max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-8 ${entrance}`}>
        <OverviewStrip
          profile={profile}
          taskCount={myTasks.length}
          completedCount={completedCount}
          pendingCount={pendingCount}
          nextTask={nextTask}
          streak={d.leaderboardData.find((entry) => entry.user_id === profile.id) || null}
          menteeCount={myMentees.length}
          mentorCount={myMentors.length}
          syncing={d.syncing}
          onSync={d.verify}
        />

        <section className="grid grid-cols-1 lg:grid-cols-2 gap-8 items-start">
          <AssignmentsCard
            tasks={myTasks}
            streak={myStreak}
            completedCount={completedCount}
            pendingCount={pendingCount}
            syncing={d.syncing}
            togglingTaskId={d.togglingTaskId}
            onSync={d.verify}
            onToggleSelfCheck={d.toggleSelfCheck}
          />
          <div className="space-y-6 min-w-0">
            <LeaderboardCard entries={d.leaderboardData} latestContests={d.latestContests} week={d.week} profile={profile} />
            <CohortCard
              mentees={myMentees}
              menteeStats={menteeStats}
              requestCount={d.incomingRequests.length}
              accepting={profile.accepting_mentees}
              onAcceptingChange={d.setAccepting}
              onSelect={setOpenMentee}
              onRemove={d.removeMentee}
            />
          </div>
        </section>

        <section className="pt-8 border-t border-surface-200 dark:border-surface-800">
          <div className="flex items-center gap-3 mb-6">
            <div className="p-2 bg-purple-100 dark:bg-purple-950/80 rounded-lg text-purple-600 dark:text-purple-300">
              <UserPlus className="w-5 h-5" />
            </div>
            <h2 className="text-2xl font-bold text-surface-900 dark:text-surface-100">Mentorship Management</h2>
          </div>

          {d.incomingRequests.length > 0 && (
            <IncomingRequests
              requests={d.incomingRequests}
              busyIds={d.busyRequestIds}
              onAccept={d.acceptRequest}
              onDecline={d.declineRequest}
            />
          )}

          <div className="grid grid-cols-1 gap-8 items-start md:grid-cols-2">
            <RequestMentorCard
              users={d.allUsers}
              leaderboard={d.leaderboardData}
              mentors={myMentors}
              pendingRequests={d.pendingRequests}
              busyIds={d.busyRequestIds}
              onRequest={d.requestMentor}
              onCancel={d.cancelMyRequest}
            />
            <AssignCard
              viewerId={profile.id}
              viewerYear={profile.year}
              isStaff={isStaff}
              isAdmin={profile.role === 'admin'}
              menteeCount={myMentees.length}
              menteeIds={menteeIds}
              users={d.allUsers}
              scheduledTasks={d.scheduledTasks}
              cohortTasks={cohortTasks}
              taskGroups={taskGroups}
              sheets={d.sheets}
              deletingScheduledIds={d.deletingScheduledIds}
              busySheetIds={d.busySheetIds}
              onAssign={d.assignQuestion}
              onStartSheets={d.startSheets}
              onChangeSheet={d.changeSheet}
              onDeleteScheduled={d.deleteScheduledTask}
              onSelectGroup={setOpenGroup}
            />
          </div>
        </section>
      </main>
    </div>
  );
}
