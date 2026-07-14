import { useEffect, useMemo, useRef, useState } from 'react';
import type { Dispatch, ReactNode, SetStateAction } from 'react';
import {
  ActivityIndicator,
  Linking,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { useAuth } from '../src/hooks/useAuth';
import { useVolunteerFlow } from '../src/hooks/useVolunteerFlow';
import {
  roleLabels,
  teamStatusMeta,
  teamStatusOrder,
  urgencyMeta,
  volunteerQuickStatuses,
  volunteerStatusMeta,
} from '../src/constants/status';
import type {
  HelpRequest,
  HelpRequestUrgency,
  Team,
  UserRole,
  Volunteer,
  VolunteerStatus,
} from '../src/types/domain';

type TabId =
  | 'home'
  | 'requests'
  | 'teams'
  | 'lead'
  | 'coordinator'
  | 'setup'
  | 'announcements';

const roles: UserRole[] = ['volunteer', 'lead', 'coordinator'];
const urgencyOptions: HelpRequestUrgency[] = ['normal', 'high', 'emergency'];

export default function VolunteerFlowScreen() {
  const authState = useAuth();
  const flow = useVolunteerFlow(authState.user.uid);
  const {
    actions,
    analytics,
    announcements,
    currentVolunteer,
    error,
    event,
    helpRequests,
    loading,
    teams,
    volunteers,
  } = flow;
  const [activeTab, setActiveTab] = useState<TabId>('home');
  const [eventName, setEventName] = useState('Volunteer Flow Event');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimCode, setClaimCode] = useState('');
  const [newTeamName, setNewTeamName] = useState('');
  const [inviteName, setInviteName] = useState('');
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState<UserRole>('volunteer');
  const [inviteTeamIds, setInviteTeamIds] = useState<string[]>([]);
  const [leadTeamId, setLeadTeamId] = useState<string>('');
  const [teamNeedCount, setTeamNeedCount] = useState('2');
  const [requestNeedCount, setRequestNeedCount] = useState('2');
  const [requestUrgency, setRequestUrgency] =
    useState<HelpRequestUrgency>('normal');
  const [requestMessage, setRequestMessage] = useState(
    'Need help serving guests.',
  );
  const [announcementMessage, setAnnouncementMessage] = useState('');
  const [moveVolunteerId, setMoveVolunteerId] = useState('');
  const [moveTeamId, setMoveTeamId] = useState('');
  const [toast, setToast] = useState<string | null>(null);
  const [showClaimAccess, setShowClaimAccess] = useState(false);
  const initializedRequestRef = useRef(false);
  const initializedAnnouncementRef = useRef(false);
  const lastRequestIdRef = useRef<string | null>(null);
  const lastAnnouncementIdRef = useRef<string | null>(null);

  const teamById = useMemo(
    () => new Map(teams.map((team) => [team.id, team])),
    [teams],
  );
  const openRequests = helpRequests.filter(
    (request) => request.status === 'open',
  );
  const leadTeam = teams.find((team) => team.id === leadTeamId) ?? teams[0];
  const currentTeam = currentVolunteer?.teamIds[0]
    ? teamById.get(currentVolunteer.teamIds[0])
    : undefined;
  const currentRole = currentVolunteer?.role;
  const canLead = currentRole === 'lead' || currentRole === 'coordinator';
  const canCoordinate = currentRole === 'coordinator';
  const surfacedError = authState.error ?? error;

  useEffect(() => {
    if (leadTeamId || teams.length === 0) {
      return;
    }

    setLeadTeamId(currentVolunteer?.teamIds[0] ?? teams[0].id);
  }, [currentVolunteer?.teamIds, leadTeamId, teams]);

  useEffect(() => {
    if (!moveVolunteerId && volunteers.length > 0) {
      setMoveVolunteerId(volunteers[0].id);
    }
    if (!moveTeamId && teams.length > 0) {
      setMoveTeamId(teams[0].id);
    }
  }, [moveTeamId, moveVolunteerId, teams, volunteers]);

  useEffect(() => {
    if (!canLead && activeTab === 'lead') {
      setActiveTab('home');
    }
    if (!canCoordinate && (activeTab === 'coordinator' || activeTab === 'setup')) {
      setActiveTab('home');
    }
  }, [activeTab, canCoordinate, canLead]);

  useEffect(() => {
    const newestRequest = openRequests[0];

    if (!initializedRequestRef.current) {
      lastRequestIdRef.current = newestRequest?.id ?? null;
      initializedRequestRef.current = true;
      return;
    }

    if (newestRequest && newestRequest.id !== lastRequestIdRef.current) {
      lastRequestIdRef.current = newestRequest.id;
      setToast(
        `${newestRequest.teamName} needs ${newestRequest.neededCount} volunteers.`,
      );
    }
  }, [openRequests]);

  useEffect(() => {
    const newestAnnouncement = announcements[0];

    if (!initializedAnnouncementRef.current) {
      lastAnnouncementIdRef.current = newestAnnouncement?.id ?? null;
      initializedAnnouncementRef.current = true;
      return;
    }

    if (
      newestAnnouncement &&
      newestAnnouncement.id !== lastAnnouncementIdRef.current
    ) {
      lastAnnouncementIdRef.current = newestAnnouncement.id;
      setToast(`New announcement: ${newestAnnouncement.message}`);
    }
  }, [announcements]);

  useEffect(() => {
    if (!toast) {
      return;
    }

    const timeout = setTimeout(() => setToast(null), 4500);
    return () => clearTimeout(timeout);
  }, [toast]);

  const menuItems = useMemo(
    () =>
      [
        { id: 'home' as const, label: 'Home' },
        { id: 'requests' as const, label: 'Requests', badge: openRequests.length },
        { id: 'teams' as const, label: 'Teams' },
        ...(canLead ? [{ id: 'lead' as const, label: 'Lead' }] : []),
        ...(canCoordinate
          ? [
              { id: 'coordinator' as const, label: 'Dash' },
              { id: 'setup' as const, label: 'Setup' },
            ]
          : []),
        {
          id: 'announcements' as const,
          label: 'News',
          badge: announcements.length,
        },
      ],
    [announcements.length, canCoordinate, canLead, openRequests.length],
  );

  const sendInviteEmail = async (volunteer: Volunteer) => {
    const assignedTeams = volunteer.teamIds
      .map((teamId) => teamById.get(teamId)?.name)
      .filter(Boolean)
      .join(', ');
    const subject = encodeURIComponent(
      `You're invited to ${event?.name ?? 'Volunteer Flow'}`,
    );
    const body = encodeURIComponent(
      [
        `Hi ${volunteer.displayName},`,
        '',
        `You have been invited to ${event?.name ?? 'Volunteer Flow'}.`,
        `Role: ${roleLabels[volunteer.role]}`,
        `Teams: ${assignedTeams || 'Unassigned'}`,
        `Invite code: ${volunteer.inviteCode}`,
        '',
        'Open Volunteer Flow and claim access with this email address and invite code.',
      ].join('\n'),
    );

    await Linking.openURL(
      `mailto:${volunteer.email}?subject=${subject}&body=${body}`,
    );
  };

  const createInviteAndEmail = async () => {
    const volunteer = await actions.inviteVolunteer({
      displayName: inviteName,
      email: inviteEmail,
      role: inviteRole,
      teamIds: inviteTeamIds,
    });

    if (!volunteer) {
      return;
    }

    setInviteName('');
    setInviteEmail('');
    setInviteRole('volunteer');
    setInviteTeamIds([]);
    setToast(`Invite created for ${volunteer.displayName}. Opening email.`);
    await sendInviteEmail(volunteer);
  };

  const claimInviteAccess = async () => {
    const didClaim = await actions.claimInvite(claimEmail, claimCode);

    if (didClaim) {
      setClaimEmail('');
      setClaimCode('');
      setShowClaimAccess(false);
      setToast('Invite accepted. Your volunteer portal is ready.');
      return;
    }

    setToast('Invite not found. Check the email address and invite code.');
  };

  if (authState.loading) {
    return (
      <SafeAreaView style={styles.centered}>
        <ActivityIndicator size="large" color="#0F766E" />
        <Text style={styles.muted}>Signing you in...</Text>
      </SafeAreaView>
    );
  }

  if (!event || !currentVolunteer || showClaimAccess) {
    return (
      <SafeAreaView style={styles.safeArea}>
        <ScrollView
          contentContainerStyle={styles.accessContainer}
          keyboardShouldPersistTaps="handled"
        >
          <Hero isDemoMode={flow.isDemoMode} />
          {toast ? <NotificationToast message={toast} /> : null}
          {surfacedError ? <ErrorBox message={surfacedError} /> : null}
          {!event || !currentVolunteer ? (
            <Section
              title="Coordinator Starts The Event"
              trailing="First access only"
            >
              <Text style={styles.sectionHelp}>
                The coordinator creates the event, adds team names, signs up each
                person, assigns roles and teams, then sends the invite email.
              </Text>
              <TextInput
                value={eventName}
                onChangeText={setEventName}
                placeholder="Event name"
                style={styles.input}
              />
              <PrimaryButton
                label="Create Event As Coordinator"
                onPress={() => actions.createBlankEvent(eventName)}
              />
              <PrimaryButton
                label="Open Demo As Coordinator"
                variant="secondary"
                onPress={actions.createDemoEvent}
              />
            </Section>
          ) : (
            <Section title="Claim A Different Invite">
              <Text style={styles.sectionHelp}>
                Use this screen to test an invite code or switch from the
                coordinator portal to an invited volunteer or lead.
              </Text>
              <PrimaryButton
                label="Back To Current Portal"
                variant="ghost"
                onPress={() => setShowClaimAccess(false)}
              />
            </Section>
          )}

          <Section title="I Received An Invite">
            <Text style={styles.sectionHelp}>
              Invited volunteers and leads get access only after the coordinator
              adds them and sends their invite code by email.
            </Text>
            <TextInput
              value={claimEmail}
              onChangeText={setClaimEmail}
              autoCapitalize="none"
              keyboardType="email-address"
              placeholder="Email address"
              style={styles.input}
            />
            <TextInput
              value={claimCode}
              onChangeText={setClaimCode}
              autoCapitalize="characters"
              placeholder="Invite code"
              style={styles.input}
            />
            <PrimaryButton
              label="Claim Access"
              variant="ghost"
              onPress={claimInviteAccess}
            />
          </Section>
        </ScrollView>
      </SafeAreaView>
    );
  }

  return (
    <SafeAreaView style={styles.safeArea}>
      <View style={styles.shell}>
        <ScrollView
          style={styles.scrollPane}
          contentContainerStyle={styles.mainPane}
          keyboardShouldPersistTaps="handled"
        >
          <Hero isDemoMode={flow.isDemoMode} />
          {toast ? <NotificationToast message={toast} /> : null}
          {surfacedError ? <ErrorBox message={surfacedError} /> : null}
          <Section
            title={event.name}
            trailing={`${roleLabels[currentVolunteer.role]} access`}
          >
            <Text style={styles.sectionHelp}>
              Signed in as {currentVolunteer.displayName}. Event code{' '}
              {event.code} is for coordinators; access is granted by invite.
            </Text>
            <PrimaryButton
              label="Use Invite Code"
              variant="ghost"
              onPress={() => setShowClaimAccess(true)}
            />
          </Section>
          {activeTab === 'home' ? (
            <VolunteerHome
              currentTeam={currentTeam}
              currentVolunteer={currentVolunteer}
              leadTeam={leadTeam}
              onStatusChange={actions.updateStatus}
            />
          ) : null}
          {activeTab === 'requests' ? (
            <RequestsTab
              canLead={canLead}
              currentVolunteer={currentVolunteer}
              openRequests={openRequests}
              onAccept={actions.acceptHelpRequest}
              onCancel={actions.cancelHelpRequest}
            />
          ) : null}
          {activeTab === 'teams' ? (
            <TeamsTab
              onSelectTeam={setLeadTeamId}
              teams={teams}
              volunteers={volunteers}
            />
          ) : null}
          {activeTab === 'lead' && canLead && leadTeam ? (
            <LeadToolsTab
              announcementMessage={announcementMessage}
              leadTeam={leadTeam}
              requestMessage={requestMessage}
              requestNeedCount={requestNeedCount}
              requestUrgency={requestUrgency}
              setAnnouncementMessage={setAnnouncementMessage}
              setLeadTeamId={setLeadTeamId}
              setRequestMessage={setRequestMessage}
              setRequestNeedCount={setRequestNeedCount}
              setRequestUrgency={setRequestUrgency}
              setTeamNeedCount={setTeamNeedCount}
              teamNeedCount={teamNeedCount}
              teams={teams}
              onCreateAnnouncement={actions.createAnnouncement}
              onCreateHelpRequest={actions.createHelpRequest}
              onUpdateTeamStatus={actions.updateTeamStatus}
            />
          ) : null}
          {activeTab === 'coordinator' && canCoordinate ? (
            <CoordinatorDashboardTab
              analytics={analytics}
              announcementMessage={announcementMessage}
              moveTeamId={moveTeamId}
              moveVolunteerId={moveVolunteerId}
              setAnnouncementMessage={setAnnouncementMessage}
              setMoveTeamId={setMoveTeamId}
              setMoveVolunteerId={setMoveVolunteerId}
              teams={teams}
              volunteers={volunteers}
              onCreateAnnouncement={actions.createAnnouncement}
              onMoveVolunteer={actions.moveVolunteerToTeam}
            />
          ) : null}
          {activeTab === 'setup' && canCoordinate ? (
            <CoordinatorSetupTab
              inviteEmail={inviteEmail}
              inviteName={inviteName}
              inviteRole={inviteRole}
              inviteTeamIds={inviteTeamIds}
              newTeamName={newTeamName}
              setInviteEmail={setInviteEmail}
              setInviteName={setInviteName}
              setInviteRole={setInviteRole}
              setInviteTeamIds={setInviteTeamIds}
              setNewTeamName={setNewTeamName}
              teams={teams}
              volunteers={volunteers}
              onCreateInvite={createInviteAndEmail}
              onCreateTeam={async () => {
                await actions.createTeam(newTeamName);
                setNewTeamName('');
              }}
              onSendInviteEmail={sendInviteEmail}
            />
          ) : null}
          {activeTab === 'announcements' ? (
            <AnnouncementsTab announcements={announcements} teamById={teamById} />
          ) : null}
          {loading ? (
            <View style={styles.loadingOverlay}>
              <ActivityIndicator color="#0F766E" />
              <Text style={styles.muted}>Syncing live updates...</Text>
            </View>
          ) : null}
        </ScrollView>
        <RightMenu
          activeTab={activeTab}
          items={menuItems}
          onSelectTab={setActiveTab}
        />
      </View>
    </SafeAreaView>
  );
}

function Hero({ isDemoMode }: { isDemoMode: boolean }) {
  return (
    <View style={styles.hero}>
      <View style={styles.heroCopy}>
        <Text style={styles.eyebrow}>Volunteer Flow</Text>
        <Text style={styles.title}>Real-time event coordination</Text>
        <Text style={styles.subtitle}>
          Coordinator-controlled access, live workload signals, and fast
          volunteer movement across teams.
        </Text>
      </View>
      <Badge
        label={isDemoMode ? 'Demo Mode' : 'Firebase Live'}
        color={isDemoMode ? '#B45309' : '#137A3A'}
        backgroundColor={isDemoMode ? '#FFEDD5' : '#E7F8ED'}
      />
    </View>
  );
}

function VolunteerHome({
  currentTeam,
  currentVolunteer,
  leadTeam,
  onStatusChange,
}: {
  currentTeam?: Team;
  currentVolunteer: Volunteer;
  leadTeam?: Team;
  onStatusChange: (
    status: VolunteerStatus,
    helpingTeamId?: string,
  ) => Promise<void>;
}) {
  return (
    <Section
      title="Volunteer Home"
      trailing={currentTeam ? `Assigned ${currentTeam.name}` : 'No team yet'}
    >
      <Text style={styles.label}>My Status</Text>
      <View style={styles.quickGrid}>
        {volunteerQuickStatuses.map((status) => (
          <StatusButton
            key={status}
            label={volunteerStatusMeta[status].label}
            selected={currentVolunteer.status === status}
            color={volunteerStatusMeta[status].color}
            backgroundColor={volunteerStatusMeta[status].backgroundColor}
            onPress={() =>
              onStatusChange(status, leadTeam?.id ?? currentTeam?.id)
            }
          />
        ))}
      </View>
      {currentTeam ? (
        <View style={styles.currentTeamBox}>
          <Text style={styles.cardTitle}>{currentTeam.name}</Text>
          <Badge
            label={teamStatusMeta[currentTeam.status].label}
            color={teamStatusMeta[currentTeam.status].color}
            backgroundColor={teamStatusMeta[currentTeam.status].backgroundColor}
          />
          <Text style={styles.muted}>
            {teamStatusMeta[currentTeam.status].description}
          </Text>
        </View>
      ) : (
        <Text style={styles.emptyText}>
          The coordinator has not assigned you to a team yet.
        </Text>
      )}
    </Section>
  );
}

function RequestsTab({
  canLead,
  currentVolunteer,
  onAccept,
  onCancel,
  openRequests,
}: {
  canLead: boolean;
  currentVolunteer: Volunteer;
  onAccept: (request: HelpRequest) => Promise<void>;
  onCancel: (requestId: string) => Promise<void>;
  openRequests: HelpRequest[];
}) {
  return (
    <Section
      title="Available Help Requests"
      trailing={`${openRequests.length} open`}
    >
      {openRequests.length === 0 ? (
        <Text style={styles.emptyText}>No open requests right now.</Text>
      ) : (
        openRequests.map((request) => (
          <HelpRequestCard
            key={request.id}
            request={request}
            currentVolunteer={currentVolunteer}
            onAccept={() => onAccept(request)}
            onCancel={canLead ? () => onCancel(request.id) : undefined}
          />
        ))
      )}
    </Section>
  );
}

function TeamsTab({
  onSelectTeam,
  teams,
  volunteers,
}: {
  onSelectTeam: (teamId: string) => void;
  teams: Team[];
  volunteers: Volunteer[];
}) {
  return (
    <Section title="Live Team Dashboard" trailing={`${teams.length} teams`}>
      <View style={styles.teamGrid}>
        {teams.map((team) => (
          <TeamCard
            key={team.id}
            team={team}
            volunteers={volunteers}
            onSelect={() => onSelectTeam(team.id)}
          />
        ))}
      </View>
    </Section>
  );
}

function LeadToolsTab({
  announcementMessage,
  leadTeam,
  onCreateAnnouncement,
  onCreateHelpRequest,
  onUpdateTeamStatus,
  requestMessage,
  requestNeedCount,
  requestUrgency,
  setAnnouncementMessage,
  setLeadTeamId,
  setRequestMessage,
  setRequestNeedCount,
  setRequestUrgency,
  setTeamNeedCount,
  teamNeedCount,
  teams,
}: {
  announcementMessage: string;
  leadTeam: Team;
  onCreateAnnouncement: (input: {
    message: string;
    teamId?: string;
  }) => Promise<void>;
  onCreateHelpRequest: (input: {
    team: Team;
    neededCount: number;
    urgency: HelpRequestUrgency;
    message: string;
  }) => Promise<void>;
  onUpdateTeamStatus: (
    teamId: string,
    status: Team['status'],
    neededVolunteers: number,
  ) => Promise<void>;
  requestMessage: string;
  requestNeedCount: string;
  requestUrgency: HelpRequestUrgency;
  setAnnouncementMessage: (value: string) => void;
  setLeadTeamId: (teamId: string) => void;
  setRequestMessage: (value: string) => void;
  setRequestNeedCount: (value: string) => void;
  setRequestUrgency: (urgency: HelpRequestUrgency) => void;
  setTeamNeedCount: (value: string) => void;
  teamNeedCount: string;
  teams: Team[];
}) {
  return (
    <Section title="Team Lead Tools" trailing={leadTeam.name}>
      <Text style={styles.label}>Lead Team</Text>
      <View style={styles.chipRow}>
        {teams.map((team) => (
          <ChoiceChip
            key={team.id}
            label={team.name}
            selected={leadTeam.id === team.id}
            onPress={() => setLeadTeamId(team.id)}
          />
        ))}
      </View>
      <Text style={styles.label}>Update Workload</Text>
      <View style={styles.chipRow}>
        {teamStatusOrder.map((status) => (
          <ChoiceChip
            key={status}
            label={teamStatusMeta[status].label}
            selected={leadTeam.status === status}
            onPress={() =>
              onUpdateTeamStatus(leadTeam.id, status, Number(teamNeedCount) || 0)
            }
          />
        ))}
      </View>
      <TextInput
        value={teamNeedCount}
        onChangeText={setTeamNeedCount}
        keyboardType="number-pad"
        placeholder="Volunteers needed"
        style={styles.input}
      />
      <Text style={styles.label}>Request More Volunteers</Text>
      <TextInput
        value={requestNeedCount}
        onChangeText={setRequestNeedCount}
        keyboardType="number-pad"
        placeholder="How many?"
        style={styles.input}
      />
      <View style={styles.chipRow}>
        {urgencyOptions.map((urgency) => (
          <ChoiceChip
            key={urgency}
            label={urgencyMeta[urgency].label}
            selected={requestUrgency === urgency}
            onPress={() => setRequestUrgency(urgency)}
          />
        ))}
      </View>
      <TextInput
        value={requestMessage}
        onChangeText={setRequestMessage}
        placeholder="Optional message"
        style={[styles.input, styles.textArea]}
        multiline
      />
      <PrimaryButton
        label="Need Help"
        onPress={() =>
          onCreateHelpRequest({
            team: leadTeam,
            neededCount: Number(requestNeedCount) || 1,
            urgency: requestUrgency,
            message: requestMessage,
          })
        }
      />
      <TextInput
        value={announcementMessage}
        onChangeText={setAnnouncementMessage}
        placeholder="Team announcement"
        style={styles.input}
      />
      <PrimaryButton
        label="Broadcast To Team"
        variant="secondary"
        onPress={() => {
          onCreateAnnouncement({
            message: announcementMessage,
            teamId: leadTeam.id,
          });
          setAnnouncementMessage('');
        }}
      />
    </Section>
  );
}

function CoordinatorDashboardTab({
  analytics,
  announcementMessage,
  moveTeamId,
  moveVolunteerId,
  onCreateAnnouncement,
  onMoveVolunteer,
  setAnnouncementMessage,
  setMoveTeamId,
  setMoveVolunteerId,
  teams,
  volunteers,
}: {
  analytics: {
    activeHelpRequests: number;
    availableVolunteers: number;
    overloadedTeams: number;
    averageVolunteersPerTeam: number;
  };
  announcementMessage: string;
  moveTeamId: string;
  moveVolunteerId: string;
  onCreateAnnouncement: (input: { message: string }) => Promise<void>;
  onMoveVolunteer: (volunteerId: string, teamIds: string[]) => Promise<void>;
  setAnnouncementMessage: (value: string) => void;
  setMoveTeamId: (teamId: string) => void;
  setMoveVolunteerId: (volunteerId: string) => void;
  teams: Team[];
  volunteers: Volunteer[];
}) {
  return (
    <Section title="Coordinator Dashboard" trailing="Air traffic view">
      <View style={styles.metricGrid}>
        <Metric label="Available" value={analytics.availableVolunteers} />
        <Metric label="Open Alerts" value={analytics.activeHelpRequests} />
        <Metric label="Overloaded" value={analytics.overloadedTeams} />
        <Metric
          label="Avg / Team"
          value={analytics.averageVolunteersPerTeam.toFixed(1)}
        />
      </View>
      <Text style={styles.label}>Volunteer Distribution</Text>
      {teams.map((team) => (
        <DistributionRow key={team.id} team={team} volunteers={volunteers} />
      ))}
      <Text style={styles.label}>Move Volunteer</Text>
      <View style={styles.chipRow}>
        {volunteers.map((volunteer) => (
          <ChoiceChip
            key={volunteer.id}
            label={volunteer.displayName}
            selected={moveVolunteerId === volunteer.id}
            onPress={() => setMoveVolunteerId(volunteer.id)}
          />
        ))}
      </View>
      <View style={styles.chipRow}>
        {teams.map((team) => (
          <ChoiceChip
            key={team.id}
            label={team.name}
            selected={moveTeamId === team.id}
            onPress={() => setMoveTeamId(team.id)}
          />
        ))}
      </View>
      <PrimaryButton
        label="Move To Selected Team"
        onPress={() => onMoveVolunteer(moveVolunteerId, [moveTeamId])}
      />
      <TextInput
        value={announcementMessage}
        onChangeText={setAnnouncementMessage}
        placeholder="Event-wide announcement"
        style={styles.input}
      />
      <PrimaryButton
        label="Send Event Announcement"
        variant="secondary"
        onPress={() => {
          onCreateAnnouncement({ message: announcementMessage });
          setAnnouncementMessage('');
        }}
      />
    </Section>
  );
}

function CoordinatorSetupTab({
  inviteEmail,
  inviteName,
  inviteRole,
  inviteTeamIds,
  newTeamName,
  onCreateInvite,
  onCreateTeam,
  onSendInviteEmail,
  setInviteEmail,
  setInviteName,
  setInviteRole,
  setInviteTeamIds,
  setNewTeamName,
  teams,
  volunteers,
}: {
  inviteEmail: string;
  inviteName: string;
  inviteRole: UserRole;
  inviteTeamIds: string[];
  newTeamName: string;
  onCreateInvite: () => Promise<void>;
  onCreateTeam: () => Promise<void>;
  onSendInviteEmail: (volunteer: Volunteer) => Promise<void>;
  setInviteEmail: (value: string) => void;
  setInviteName: (value: string) => void;
  setInviteRole: (role: UserRole) => void;
  setInviteTeamIds: Dispatch<SetStateAction<string[]>>;
  setNewTeamName: (value: string) => void;
  teams: Team[];
  volunteers: Volunteer[];
}) {
  return (
    <Section title="Coordinator Setup" trailing="Invite-only access">
      <Text style={styles.sectionHelp}>
        Add teams first, then enter each person&apos;s name and email, assign a
        role and team, and send their invite email.
      </Text>
      <Text style={styles.label}>Create Team</Text>
      <TextInput
        value={newTeamName}
        onChangeText={setNewTeamName}
        placeholder="Team name"
        style={styles.input}
      />
      <PrimaryButton label="Add Team" onPress={onCreateTeam} />

      <Text style={styles.label}>Sign Up New Person</Text>
      <TextInput
        value={inviteName}
        onChangeText={setInviteName}
        placeholder="Full name"
        style={styles.input}
      />
      <TextInput
        value={inviteEmail}
        onChangeText={setInviteEmail}
        autoCapitalize="none"
        keyboardType="email-address"
        placeholder="Email address"
        style={styles.input}
      />
      <Text style={styles.label}>Role</Text>
      <View style={styles.chipRow}>
        {roles.map((role) => (
          <ChoiceChip
            key={role}
            label={roleLabels[role]}
            selected={inviteRole === role}
            onPress={() => setInviteRole(role)}
          />
        ))}
      </View>
      <Text style={styles.label}>Assigned Teams</Text>
      <View style={styles.chipRow}>
        {teams.map((team) => (
          <ChoiceChip
            key={team.id}
            label={team.name}
            selected={inviteTeamIds.includes(team.id)}
            onPress={() =>
              setInviteTeamIds((current) =>
                current.includes(team.id)
                  ? current.filter((teamId) => teamId !== team.id)
                  : [...current, team.id],
              )
            }
          />
        ))}
      </View>
      <PrimaryButton label="Create User And Send Email" onPress={onCreateInvite} />

      <Text style={styles.label}>Roster</Text>
      {volunteers.map((volunteer) => (
        <RosterRow
          key={volunteer.id}
          volunteer={volunteer}
          teams={teams}
          onSendInviteEmail={() => onSendInviteEmail(volunteer)}
        />
      ))}
    </Section>
  );
}

function AnnouncementsTab({
  announcements,
  teamById,
}: {
  announcements: Array<{
    id: string;
    scope: 'event' | 'team';
    teamId?: string;
    message: string;
  }>;
  teamById: Map<string, Team>;
}) {
  return (
    <Section title="Announcements" trailing={`${announcements.length} updates`}>
      {announcements.length === 0 ? (
        <Text style={styles.emptyText}>No announcements yet.</Text>
      ) : (
        announcements.slice(0, 12).map((announcement) => (
          <View key={announcement.id} style={styles.announcement}>
            <Text style={styles.cardTitle}>
              {announcement.scope === 'event'
                ? 'Event-wide'
                : teamById.get(announcement.teamId ?? '')?.name ?? 'Team'}
            </Text>
            <Text style={styles.bodyText}>{announcement.message}</Text>
          </View>
        ))
      )}
    </Section>
  );
}

function RightMenu({
  activeTab,
  items,
  onSelectTab,
}: {
  activeTab: TabId;
  items: Array<{ id: TabId; label: string; badge?: number }>;
  onSelectTab: (tabId: TabId) => void;
}) {
  return (
    <View style={styles.rightMenu}>
      {items.map((item) => (
        <Pressable
          accessibilityRole="button"
          key={item.id}
          onPress={() => onSelectTab(item.id)}
          style={[
            styles.menuButton,
            activeTab === item.id && styles.menuButtonActive,
          ]}
        >
          <Text
            style={[
              styles.menuButtonText,
              activeTab === item.id && styles.menuButtonTextActive,
            ]}
          >
            {item.label}
          </Text>
          {item.badge ? (
            <View style={styles.menuBadge}>
              <Text style={styles.menuBadgeText}>{item.badge}</Text>
            </View>
          ) : null}
        </Pressable>
      ))}
    </View>
  );
}

function Section({
  children,
  title,
  trailing,
}: {
  children: ReactNode;
  title: string;
  trailing?: string;
}) {
  return (
    <View style={styles.section}>
      <View style={styles.sectionHeader}>
        <Text style={styles.sectionTitle}>{title}</Text>
        {trailing ? <Text style={styles.sectionTrailing}>{trailing}</Text> : null}
      </View>
      {children}
    </View>
  );
}

function PrimaryButton({
  label,
  onPress,
  variant = 'primary',
}: {
  label: string;
  onPress: () => void;
  variant?: 'primary' | 'secondary' | 'ghost';
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.primaryButton,
        variant === 'secondary' && styles.secondaryButton,
        variant === 'ghost' && styles.ghostButton,
      ]}
    >
      <Text
        style={[
          styles.primaryButtonText,
          variant === 'secondary' && styles.secondaryButtonText,
          variant === 'ghost' && styles.ghostButtonText,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function ChoiceChip({
  label,
  onPress,
  selected,
}: {
  label: string;
  onPress: () => void;
  selected: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[styles.choiceChip, selected && styles.choiceChipSelected]}
    >
      <Text
        style={[
          styles.choiceChipText,
          selected && styles.choiceChipTextSelected,
        ]}
      >
        {label}
      </Text>
    </Pressable>
  );
}

function StatusButton({
  backgroundColor,
  color,
  label,
  onPress,
  selected,
}: {
  backgroundColor: string;
  color: string;
  label: string;
  onPress: () => void;
  selected: boolean;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      onPress={onPress}
      style={[
        styles.statusButton,
        { backgroundColor, borderColor: selected ? color : backgroundColor },
      ]}
    >
      <Text style={[styles.statusButtonText, { color }]}>{label}</Text>
    </Pressable>
  );
}

function Badge({
  backgroundColor,
  color,
  label,
}: {
  backgroundColor: string;
  color: string;
  label: string;
}) {
  return (
    <View style={[styles.badge, { backgroundColor }]}>
      <Text style={[styles.badgeText, { color }]}>{label}</Text>
    </View>
  );
}

function TeamCard({
  onSelect,
  team,
  volunteers,
}: {
  onSelect: () => void;
  team: Team;
  volunteers: Volunteer[];
}) {
  const assigned = volunteers.filter((volunteer) =>
    volunteer.teamIds.includes(team.id),
  );
  const available = assigned.filter(
    (volunteer) => volunteer.status === 'available',
  ).length;
  const meta = teamStatusMeta[team.status];

  return (
    <Pressable onPress={onSelect} style={styles.teamCard}>
      <View style={styles.cardTopRow}>
        <Text style={styles.cardTitle}>{team.name}</Text>
        <Badge
          label={meta.label}
          color={meta.color}
          backgroundColor={meta.backgroundColor}
        />
      </View>
      <Text style={styles.bodyText}>{meta.description}</Text>
      <Text style={styles.muted}>
        {assigned.length} assigned, {available} available
      </Text>
      {team.neededVolunteers > 0 ? (
        <Text style={styles.needText}>Needs {team.neededVolunteers} volunteers</Text>
      ) : null}
    </Pressable>
  );
}

function HelpRequestCard({
  currentVolunteer,
  onAccept,
  onCancel,
  request,
}: {
  currentVolunteer: Volunteer;
  onAccept: () => void;
  onCancel?: () => void;
  request: HelpRequest;
}) {
  const meta = urgencyMeta[request.urgency];
  const acceptedCount = request.acceptedVolunteerIds.length;
  const hasAccepted = request.acceptedVolunteerIds.includes(currentVolunteer.id);

  return (
    <View style={styles.requestCard}>
      <View style={styles.cardTopRow}>
        <Text style={styles.cardTitle}>{request.teamName}</Text>
        <Badge
          label={meta.label}
          color={meta.color}
          backgroundColor={meta.backgroundColor}
        />
      </View>
      <Text style={styles.bodyText}>
        Needs {request.neededCount} volunteers. {acceptedCount} coming.
      </Text>
      {request.message ? <Text style={styles.muted}>{request.message}</Text> : null}
      <View style={styles.buttonRow}>
        <PrimaryButton
          label={hasAccepted ? "You're Coming" : "I'll Help"}
          variant={hasAccepted ? 'secondary' : 'primary'}
          onPress={onAccept}
        />
        {onCancel ? (
          <PrimaryButton label="Cancel" variant="ghost" onPress={onCancel} />
        ) : null}
      </View>
    </View>
  );
}

function DistributionRow({
  team,
  volunteers,
}: {
  team: Team;
  volunteers: Volunteer[];
}) {
  const count = volunteers.filter((volunteer) =>
    volunteer.teamIds.includes(team.id),
  ).length;
  const available = volunteers.filter(
    (volunteer) =>
      volunteer.teamIds.includes(team.id) && volunteer.status === 'available',
  ).length;

  return (
    <View style={styles.distributionRow}>
      <Text style={styles.bodyText}>{team.name}</Text>
      <Text style={styles.muted}>
        {count} assigned, {available} available
      </Text>
    </View>
  );
}

function RosterRow({
  onSendInviteEmail,
  teams,
  volunteer,
}: {
  onSendInviteEmail: () => void;
  teams: Team[];
  volunteer: Volunteer;
}) {
  const assignedTeams = volunteer.teamIds
    .map((teamId) => teams.find((team) => team.id === teamId)?.name)
    .filter(Boolean)
    .join(', ');

  return (
    <View style={styles.rosterRow}>
      <View style={styles.rosterCopy}>
        <Text style={styles.cardTitle}>{volunteer.displayName}</Text>
        <Text style={styles.bodyText}>{volunteer.email}</Text>
        <Text style={styles.muted}>
          {roleLabels[volunteer.role]} · {assignedTeams || 'Unassigned'}
        </Text>
        <Text style={styles.muted}>
          Invite {volunteer.inviteStatus} · Code {volunteer.inviteCode || 'N/A'}
        </Text>
      </View>
      {volunteer.inviteStatus !== 'accepted' ? (
        <PrimaryButton
          label="Email"
          variant="ghost"
          onPress={onSendInviteEmail}
        />
      ) : null}
    </View>
  );
}

function Metric({ label, value }: { label: string; value: number | string }) {
  return (
    <View style={styles.metricCard}>
      <Text style={styles.metricValue}>{value}</Text>
      <Text style={styles.metricLabel}>{label}</Text>
    </View>
  );
}

function ErrorBox({ message }: { message: string }) {
  return (
    <View style={styles.errorBox}>
      <Text style={styles.errorText}>{message}</Text>
    </View>
  );
}

function NotificationToast({ message }: { message: string }) {
  return (
    <View style={styles.toast}>
      <Text style={styles.toastText}>{message}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  safeArea: {
    flex: 1,
    backgroundColor: '#F8FAFC',
  },
  centered: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 12,
    backgroundColor: '#F8FAFC',
  },
  accessContainer: {
    gap: 16,
    padding: 18,
    paddingBottom: 48,
  },
  shell: {
    flex: 1,
    flexDirection: 'row',
  },
  scrollPane: {
    flex: 1,
  },
  mainPane: {
    flexGrow: 1,
    gap: 16,
    padding: 18,
    paddingRight: 10,
    paddingBottom: 48,
  },
  rightMenu: {
    width: 88,
    gap: 8,
    paddingTop: 18,
    paddingRight: 8,
    paddingBottom: 18,
  },
  menuButton: {
    minHeight: 58,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    paddingHorizontal: 6,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    backgroundColor: '#FFFFFF',
  },
  menuButtonActive: {
    borderColor: '#0F766E',
    backgroundColor: '#CCFBF1',
  },
  menuButtonText: {
    color: '#475569',
    fontSize: 12,
    fontWeight: '900',
    textAlign: 'center',
  },
  menuButtonTextActive: {
    color: '#0F766E',
  },
  menuBadge: {
    minWidth: 22,
    alignItems: 'center',
    paddingHorizontal: 6,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: '#EF4444',
  },
  menuBadgeText: {
    color: '#FFFFFF',
    fontSize: 11,
    fontWeight: '900',
  },
  hero: {
    gap: 16,
    padding: 20,
    borderRadius: 28,
    backgroundColor: '#0F172A',
  },
  heroCopy: {
    gap: 8,
  },
  eyebrow: {
    color: '#67E8F9',
    fontWeight: '800',
    letterSpacing: 1,
    textTransform: 'uppercase',
  },
  title: {
    color: '#FFFFFF',
    fontSize: 30,
    fontWeight: '900',
    lineHeight: 36,
  },
  subtitle: {
    color: '#CBD5E1',
    fontSize: 16,
    lineHeight: 23,
  },
  section: {
    gap: 12,
    padding: 16,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 24,
    backgroundColor: '#FFFFFF',
  },
  sectionHeader: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
  },
  sectionTitle: {
    flex: 1,
    color: '#0F172A',
    fontSize: 20,
    fontWeight: '900',
  },
  sectionTrailing: {
    color: '#64748B',
    fontWeight: '700',
    textAlign: 'right',
  },
  sectionHelp: {
    color: '#475569',
    fontSize: 15,
    lineHeight: 21,
  },
  label: {
    color: '#334155',
    fontSize: 13,
    fontWeight: '900',
    textTransform: 'uppercase',
  },
  input: {
    minHeight: 50,
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 16,
    color: '#0F172A',
    backgroundColor: '#FFFFFF',
    fontSize: 16,
  },
  textArea: {
    minHeight: 86,
    paddingTop: 12,
    textAlignVertical: 'top',
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  quickGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  teamGrid: {
    gap: 12,
  },
  choiceChip: {
    minHeight: 42,
    justifyContent: 'center',
    paddingHorizontal: 14,
    borderWidth: 1,
    borderColor: '#CBD5E1',
    borderRadius: 999,
    backgroundColor: '#FFFFFF',
  },
  choiceChipSelected: {
    borderColor: '#0F766E',
    backgroundColor: '#CCFBF1',
  },
  choiceChipText: {
    color: '#334155',
    fontWeight: '800',
  },
  choiceChipTextSelected: {
    color: '#0F766E',
  },
  primaryButton: {
    minHeight: 50,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 18,
    borderRadius: 16,
    backgroundColor: '#0F766E',
  },
  secondaryButton: {
    backgroundColor: '#CCFBF1',
  },
  ghostButton: {
    borderWidth: 1,
    borderColor: '#CBD5E1',
    backgroundColor: '#FFFFFF',
  },
  primaryButtonText: {
    color: '#FFFFFF',
    fontSize: 16,
    fontWeight: '900',
  },
  secondaryButtonText: {
    color: '#0F766E',
  },
  ghostButtonText: {
    color: '#334155',
  },
  statusButton: {
    minHeight: 58,
    minWidth: '47%',
    justifyContent: 'center',
    padding: 14,
    borderWidth: 2,
    borderRadius: 18,
  },
  statusButtonText: {
    fontSize: 15,
    fontWeight: '900',
  },
  badge: {
    alignSelf: 'flex-start',
    paddingHorizontal: 10,
    paddingVertical: 6,
    borderRadius: 999,
  },
  badgeText: {
    fontSize: 12,
    fontWeight: '900',
  },
  currentTeamBox: {
    gap: 8,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
  },
  teamCard: {
    gap: 8,
    padding: 14,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
  },
  requestCard: {
    gap: 10,
    padding: 14,
    borderWidth: 1,
    borderColor: '#FCA5A5',
    borderRadius: 18,
    backgroundColor: '#FFF7ED',
  },
  announcement: {
    gap: 6,
    padding: 12,
    borderRadius: 16,
    backgroundColor: '#F1F5F9',
  },
  rosterRow: {
    gap: 12,
    padding: 12,
    borderWidth: 1,
    borderColor: '#E2E8F0',
    borderRadius: 18,
    backgroundColor: '#F8FAFC',
  },
  rosterCopy: {
    gap: 4,
  },
  cardTopRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    gap: 12,
  },
  cardTitle: {
    flex: 1,
    color: '#0F172A',
    fontSize: 17,
    fontWeight: '900',
  },
  bodyText: {
    color: '#334155',
    fontSize: 15,
    lineHeight: 21,
  },
  muted: {
    color: '#64748B',
    fontSize: 14,
    lineHeight: 20,
  },
  needText: {
    color: '#B91C1C',
    fontWeight: '900',
  },
  emptyText: {
    color: '#64748B',
    fontStyle: 'italic',
  },
  buttonRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 8,
  },
  metricGrid: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: 10,
  },
  metricCard: {
    width: '47%',
    gap: 4,
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#ECFEFF',
  },
  metricValue: {
    color: '#0E7490',
    fontSize: 28,
    fontWeight: '900',
  },
  metricLabel: {
    color: '#155E75',
    fontWeight: '800',
  },
  distributionRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    gap: 12,
    paddingVertical: 8,
    borderBottomWidth: 1,
    borderBottomColor: '#E2E8F0',
  },
  errorBox: {
    padding: 14,
    borderRadius: 16,
    backgroundColor: '#FEE2E2',
  },
  errorText: {
    color: '#991B1B',
    fontWeight: '800',
  },
  toast: {
    padding: 14,
    borderRadius: 18,
    backgroundColor: '#DCFCE7',
    borderWidth: 1,
    borderColor: '#86EFAC',
  },
  toastText: {
    color: '#166534',
    fontWeight: '900',
  },
  loadingOverlay: {
    alignItems: 'center',
    gap: 8,
    padding: 12,
  },
});
