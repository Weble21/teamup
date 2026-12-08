'use client';

import { useCallback, useEffect, useReducer, useRef, useState } from 'react';
import Image from 'next/image';
import { api, sports, sportCode, teamPlayers, matchView } from './api';
import ClubMembershipPanel from './ClubMembershipPanel';
import UserGuide from './UserGuide';
import RatingField from './RatingField';
import ClubOwnerProfileFields from './ClubOwnerProfileFields';
import Toast from './Toast';
import ClubInvitationPanel from './ClubInvitationPanel';
import InvitationOnboarding from './InvitationOnboarding';
import AlertModal from './AlertModal';
import AttendanceVotes from './AttendanceVotes';
import MatchHistoryCard from './MatchHistoryCard';
import RemoveMemberButton from './RemoveMemberButton';
import MatchRecordSheet from './MatchRecordSheet';
import RatingRecommendation from './RatingRecommendation';
import { mergeUpdatedMembers } from './ratingRecommendation.mjs';
import { requestedClub, clubPageUrl } from './clubNavigation.mjs';
import { disableVotePush } from './VotePushSettings';
import InstallApp from './InstallApp';
import { formatRating, isLol } from './ratings.mjs';

const guestStorageKey = 'teamup:guest:v1';
const invitationStorageKey = 'teamup:invite:v1';
const uid = () => globalThis.crypto.randomUUID();
const elapsedClock = () => performance.now();
const average = (team) => team.length ? team.reduce((sum, p) => sum + p.rating, 0) / team.length : 0;
const displayRating = (rating) => rating / 10;
const blankMember = { name: '', position: '', rating: 50, age: '', notes: '' };

function SocialIcon({ provider }) {
  if (provider === 'google') return <svg viewBox="0 0 48 48" aria-hidden="true"><path fill="#4285F4" d="M43.6 24.5c0-1.4-.1-2.8-.4-4.1H24v7.8h11c-.5 2.5-1.9 4.6-4 6v5.1h6.4c3.8-3.5 6.2-8.6 6.2-14.8z"/><path fill="#34A853" d="M24 44c5.4 0 9.9-1.8 13.2-4.8l-6.4-5.1c-1.8 1.2-4 1.9-6.8 1.9-5.2 0-9.6-3.5-11.2-8.2H6.2v5.3A20 20 0 0 0 24 44z"/><path fill="#FBBC05" d="M12.8 27.8a12 12 0 0 1 0-7.6v-5.3H6.2a20 20 0 0 0 0 18.2l6.6-5.3z"/><path fill="#EA4335" d="M24 11.9c2.9 0 5.5 1 7.5 2.9l5.7-5.7A19.1 19.1 0 0 0 24 4 20 20 0 0 0 6.2 14.9l6.6 5.3c1.6-4.7 6-8.3 11.2-8.3z"/></svg>;
  if (provider === 'kakao') return <svg viewBox="0 0 24 24" aria-hidden="true"><path fill="currentColor" d="M12 3C6.5 3 2 6.5 2 10.8c0 2.8 1.9 5.3 4.8 6.7l-1.1 4c-.1.4.3.7.6.5l4.6-3.1c.4 0 .7.1 1.1.1 5.5 0 10-3.6 10-8.2C22 6.5 17.5 3 12 3z"/></svg>;
  return <span className="social-naver-icon" aria-hidden="true">N</span>;
}

function TeamInsight({ team, insight, status }) {
  if (status === 'guest') return <div className="team-insight"><small>AI 팀 분석은 로그인 모드에서 제공됩니다.</small></div>;
  if (status === 'loading') return <div className="team-insight"><small>AI가 팀 전력을 분석하고 있습니다…</small></div>;
  if (status === 'unavailable') return <div className="team-insight"><small>AI 분석을 불러오지 못했습니다. 팀 편성은 그대로 사용할 수 있습니다.</small></div>;
  if (!insight) return null;
  const player = team.find(member => member.id === insight.keyPlayerId);
  return <div className="team-insight"><strong>AI 팀 분석</strong><p><b>핵심 선수 · {player?.name}</b> — {insight.keyPlayerReason}</p><p><b>전력</b> — {insight.strength}</p><small>입력한 능력치와 포지션을 바탕으로 한 참고용 분석입니다.</small></div>;
}

async function loadServerClubs() {
  const rows = await api('/api/clubs');
  return Promise.all(rows.map(async row => ({ ...row, sport: sports[row.sportType],
    members: (await api(`/api/clubs/${row.id}/members`)).map(member => ({ ...member, age: member.age ?? '', notes: member.notes ?? '' })), matches: [],
  })));
}

function assign(players, count) {
  const teams = Array.from({ length: count }, () => []);
  [...players].sort(() => Math.random() - .5).sort((a, b) => b.rating - a.rating).forEach((p) => {
    const minSize = Math.min(...teams.map(t => t.length));
    const candidates = teams.filter(t => t.length === minSize).sort((a, b) => a.reduce((n, v) => n + v.rating, 0) - b.reduce((n, v) => n + v.rating, 0));
    candidates[0].push(p);
  });
  return teams;
}

export default function Home() {
  const [user, setUser] = useState(null);
  const [busy, setBusy] = useState(false);
  const [historyNext, setHistoryNext] = useState(false);
  const [historyPage, setHistoryPage] = useState(0);
  const operation = useRef(false);
  const confirmationId = useRef(null);
  const analysisRequestId = useRef(0);
  const generationRequestId = useRef(0);
  const generatingRef = useRef(false);
  const choseGuest = useRef(false);
  const [clubs, setClubs] = useState([]);
  const [storageError, setStorageError] = useState('');
  const [screen, setScreen] = useState('welcome');
  const [clubId, setClubId] = useState(null);
  const [attendanceVoteId, setAttendanceVoteId] = useState(null);
  const [attendanceVoteOrigin, setAttendanceVoteOrigin] = useState('attendance');
  const [formationVoteId, setFormationVoteId] = useState(null);
  const [unavailableAttendees, setUnavailableAttendees] = useState([]);
  const [query, setQuery] = useState('');
  const [dialog, setDialog] = useState(null);
  const [pendingInvite, setPendingInvite] = useState('');
  const [navigationReady, setNavigationReady] = useState(false);
  const [form, setForm] = useState({});
  const [error, setError] = useState('');
  const [modalNotice, setModalNotice] = useState('');
  const [notification, setNotice] = useReducer(
    (previous, message) => ({ message, version: previous.version + 1 }),
    { message: '', version: 0 },
  );
  const { message: notice, version: noticeVersion } = notification;

  const [teamCount, setTeamCount] = useState(2);
  const [conditionText, setConditionText] = useState('');
  const [interpretedConditions, setInterpretedConditions] = useState([]);
  const [attendees, setAttendees] = useState([]);
  const [teams, setTeams] = useState([]);
  const [generating, setGenerating] = useState(false);
  const [generationElapsed, setGenerationElapsed] = useState(0);
  const [balanceLimited, setBalanceLimited] = useState(false);
  const [analysis, setAnalysis] = useState(null);
  const [analysisStatus, setAnalysisStatus] = useState('idle');
  const [swap, setSwap] = useState(null);
  const [historyItem, setHistoryItem] = useState(null);
  const club = clubs.find(c => c.id === clubId);
  const isManager = !user || Boolean(club?.manager);
  const myProfile = club?.members.find(member => member.mine);
  const removalTarget = dialog === 'member' && screen === 'members' && isManager && !form.ownProfile
    ? club?.members.find(member => member.id === form.id && !member.mine) : null;
  const activeMembers = club?.members.filter(m => m.active) ?? [];
  const positionExample = club?.sportType === 'BASKETBALL'
    ? '가드, 센터, 포워드를 골고루 나눠줘'
    : ['FOOTBALL', 'FUTSAL'].includes(club?.sportType)
      ? 'LWB, MF, LW, ST를 골고루 나눠줘'
      : '포지션을 골고루 나눠줘';
  const conditionExample = `예: 민수와 철수는 다른 팀\n예: ${positionExample}`;

  useEffect(() => {
    return () => { generationRequestId.current += 1; generatingRef.current = false; setGenerating(false); };
  }, [clubId, screen]);

  function enterGuest() {
    choseGuest.current = true;
    setUser(null);
    try {
      const raw = localStorage.getItem(guestStorageKey);
      const saved = raw === null ? [] : JSON.parse(raw);
      if (!Array.isArray(saved) || !saved.every(c => c && typeof c.id === 'string' && typeof c.name === 'string' && typeof c.sport === 'string' && Array.isArray(c.members) && Array.isArray(c.matches))) throw new Error('Invalid guest data');
      const target = requestedClub(location.search, saved);
      setClubs(saved); setStorageError(''); setClubId(target?.id ?? null); setScreen(target ? 'detail' : 'clubs'); setNavigationReady(true);
    } catch {
      setStorageError('게스트 데이터를 읽을 수 없습니다. 브라우저 저장 공간을 확인해 주세요. 기존 데이터는 유지됩니다.');
    }
  }
  useEffect(() => {
    let cancelled = false;
    const token = new URLSearchParams(location.hash.slice(1)).get('invite');
    if (token && /^[A-Za-z0-9_-]{43}$/.test(token)) {
      sessionStorage.setItem(invitationStorageKey, token);
      history.replaceState(null, '', location.pathname + location.search);
    } else if (token !== null) {
      sessionStorage.removeItem(invitationStorageKey);
      history.replaceState(null, '', location.pathname + location.search);
      setNotice('유효하지 않은 초대 링크입니다. 모임 관리자에게 새 링크를 요청해 주세요.');
    }
    const storedInvite = sessionStorage.getItem(invitationStorageKey);
    const query = new URLSearchParams(location.search);
    if (query.has('vote') && query.has('club')) sessionStorage.setItem('teamup:vote-link', query.toString());
    const voteQuery = new URLSearchParams(sessionStorage.getItem('teamup:vote-link') ?? '');
    async function restore() {
      if (new URLSearchParams(location.search).has('loginError')) setNotice('소셜 로그인에 실패했습니다. 설정과 동의를 확인해 주세요.');
      try {
        if (!storedInvite && new URLSearchParams(location.search).get('guest') === '1') { enterGuest(); return; }
        const response = await fetch('/api/users/me', { cache: 'no-store' });
        if (!cancelled && storedInvite) setPendingInvite(storedInvite);
        if (!response.ok) {
          if (new URLSearchParams(location.search).has('signedIn')) setNotice('로그인 세션을 확인할 수 없습니다. 다시 로그인해 주세요.');
          return;
        }
        const current = await response.json();
        const rows = await loadServerClubs();
        if (!cancelled && !choseGuest.current) {
          const target = storedInvite ? null : requestedClub(voteQuery.has('vote') ? voteQuery : location.search, rows);
          const voteId = Number(voteQuery.get('vote'));
          const openVote = target && Number.isSafeInteger(voteId) && voteId > 0;
          sessionStorage.removeItem('teamup:vote-link');
          if (openVote) { setAttendanceVoteId(voteId); setAttendanceVoteOrigin('attendance'); }
          setUser(current); setClubs(rows);
          setClubId(target?.id ?? null); setScreen(storedInvite ? 'invitation' : openVote ? 'attendanceVote' : target ? 'detail' : 'clubs');
          if (!storedInvite && new URLSearchParams(location.search).has('club') && !target) setNotice('해당 모임에 접근할 수 없어 목록으로 이동했습니다.');
        }
      } catch { if (!cancelled && storedInvite) setPendingInvite(storedInvite); if (!cancelled && new URLSearchParams(location.search).has('signedIn')) setNotice('서버 연결을 확인해 주세요.'); } finally { if (!cancelled) setNavigationReady(true); }
      if (!cancelled && new URLSearchParams(location.search).has('loginError')) setNotice('소셜 로그인에 실패했습니다. 설정과 동의를 확인해 주세요.');
    }
    restore();
    // A link opened in the same tab may only change the fragment, without remounting React.
    function openIncomingInvitation() {
      if (new URLSearchParams(location.hash.slice(1)).has('invite')) location.reload();
    }
    window.addEventListener('hashchange', openIncomingInvitation);
    return () => { cancelled = true; window.removeEventListener('hashchange', openIncomingInvitation); };
  }, []);

  useEffect(() => {
    if (!navigationReady) return;
    const targetId = ['detail', 'attendanceVote'].includes(screen) && club ? clubId : null;
    const url = new URL(location.href);
    if (screen === 'attendanceVote') url.searchParams.set('vote', String(attendanceVoteId));
    else url.searchParams.delete('vote');
    history.replaceState(null, '', clubPageUrl(url, targetId, !user));
  }, [navigationReady, screen, clubId, club, user, attendanceVoteId]);
  async function serverOperation(action) {
    if (operation.current) return;
    operation.current = true; setBusy(true); setError('');
    try { await action(); } catch (failure) { setError(failure.message); setNotice(failure.message); }
    finally { operation.current = false; setBusy(false); }
  }

  function roster() { return { memberIds: attendees, teams: teams.map(team => team.map(member => member.id)) }; }

  const completeInvitation = useCallback(async (result, signal) => {
    if (signal?.aborted) return;
    if (result.alreadyJoined) {
      sessionStorage.removeItem(invitationStorageKey); setPendingInvite('');
      setScreen('clubs'); setModalNotice('이미 가입된 모임입니다!');
      return;
    }
    const rows = await loadServerClubs();
    if (signal?.aborted) return;
    sessionStorage.removeItem(invitationStorageKey); setPendingInvite('');
    setClubs(rows); setClubId(result.clubId); setScreen('detail');
    setModalNotice('모임에 가입하고 내 선수 정보를 등록했습니다.');
  }, [setScreen, setModalNotice]);

  const invitationLoginRequired = useCallback(() => {
    setUser(null); setClubs([]); setClubId(null); setScreen('welcome');
    setModalNotice('다시 로그인해 주세요. 로그인 후 초대를 이어서 진행합니다.');
  }, [setScreen, setModalNotice]);
  function cancelInvitation() {
    sessionStorage.removeItem(invitationStorageKey); setPendingInvite('');
    if (user) setScreen('clubs');
  }

  function copiedInvitation() {

    setNotice('초대 링크를 복사했습니다.');
  }

  function openHistory() {
    if (!user) { setScreen('history'); return; }
    return serverOperation(async () => {
      const result = await api(`/api/clubs/${clubId}/matches`);
      setClubs(old => old.map(c => c.id === clubId ? { ...c, matches: result.matches.map(m => ({ ...m, date: m.playedAt, sport: sports[m.sportType] })) } : c));
      setHistoryPage(0); setHistoryNext(result.hasNext); setScreen('history');
    });
  }

  function moreHistory() {
    return serverOperation(async () => {
      const result = await api(`/api/clubs/${clubId}/matches?page=${historyPage + 1}`);
      setClubs(old => old.map(c => c.id === clubId ? { ...c, matches: [...c.matches, ...result.matches.map(m => ({ ...m, date: m.playedAt, sport: sports[m.sportType] }))] } : c));
      setHistoryPage(result.page); setHistoryNext(result.hasNext);
    });
  }

  function openMatch(match) {
    if (!user) { setHistoryItem(match); setScreen('match'); return; }
    return serverOperation(async () => { setHistoryItem(matchView(await api(`/api/clubs/${clubId}/matches/${match.id}`))); setScreen('match'); });
  }

  function logout() {
    return serverOperation(async () => {
      await disableVotePush().catch(() => {});
      await api('/api/auth/logout', { method: 'POST' });
      setUser(null); setClubs([]); setClubId(null); setScreen('welcome'); setNotice('로그아웃했습니다.');
    });
  }

  function persistClubs(next) {
    try {
      localStorage.setItem(guestStorageKey, JSON.stringify(next));
      setClubs(next); setStorageError(''); return true;
    } catch {
      setStorageError('저장에 실패했습니다. 브라우저 저장 공간과 설정을 확인한 뒤 다시 시도해 주세요.'); return false;
    }
  }
  function updateClub(fn) { return persistClubs(clubs.map(c => c.id === clubId ? fn(c) : c)); }
  function openDialog(type, value = {}) {
    const initial = type === 'club' && !value.id
      ? { ...value, ownerProfile: { ...blankMember, name: user?.name ?? '' } }
      : value;
    setForm(initial); setError(''); setDialog(type);
  }
  function openOwnClubProfile(targetClub) {
    const own = targetClub.members.find(member => member.mine);
    if (own && !own.active) { setNotice('비활성 회원은 정보를 수정할 수 없습니다. 모임장에게 문의해 주세요.'); return; }
    setClubId(targetClub.id);
    openDialog('member', { ...blankMember, ...(own ?? { name: user.name }), ownProfile: true });
  }
  function openNewMember() {
    openDialog('member', { ...blankMember, ...(!isManager && user ? { name: user.name, ownProfile: true } : {}) });
  }
  function closeDialog() { setDialog(null); setError(''); }
  function saveClub(e) {
    e.preventDefault();
    if (!form.name?.trim() || !form.sport) return setError('모임 이름과 종목을 입력해 주세요.');
    const profile = form.ownerProfile;
    if (!form.id) {
      const age = profile?.age === '' || profile?.age == null ? null : Number(profile.age);
      const rating = Number(profile?.rating);
      if (!profile?.name?.trim() || !profile?.position?.trim()) return setError('모임장의 이름과 포지션을 입력해 주세요.');
      if (!Number.isInteger(rating) || rating < 1 || rating > 100 || (age !== null && (!Number.isInteger(age) || age < 0 || age > 130))) return setError('모임장의 능력치와 나이를 확인해 주세요.');
    }
    if (user) return serverOperation(async () => {
      const payload = { name: form.name.trim(), sportType: sportCode(form.sport) };
      if (!form.id) payload.ownerProfile = { name: profile.name.trim(), position: profile.position.trim(), rating: Number(profile.rating), age: profile.age === '' || profile.age == null ? null : Number(profile.age), notes: profile.notes?.trim() || null };
      await api(form.id ? `/api/clubs/${form.id}` : '/api/clubs', { method: form.id ? 'PUT' : 'POST', body: JSON.stringify(payload) });
      closeDialog();
      try { setClubs(await loadServerClubs()); }
      catch { setNotice('저장되었지만 모임 목록을 불러오지 못했습니다. 새로고침해 주세요.'); }
    });
    const member = { ...profile, id: uid(), name: profile.name.trim(), position: profile.position.trim(), rating: Number(profile.rating), age: profile.age === '' || profile.age == null ? '' : Number(profile.age), notes: profile.notes?.trim() ?? '', active: true, mine: true };
    if (persistClubs([...clubs, { id: uid(), name: form.name.trim(), sport: form.sport, members: [member], matches: [] }])) closeDialog();
  }
  function saveMember(e) {
    e.preventDefault();
    const rating = Number(form.rating), age = form.age === '' || form.age == null ? null : Number(form.age);
    if (!form.name?.trim() || !form.position?.trim()) return setError('이름과 포지션을 입력해 주세요.');
    if (!Number.isInteger(rating) || rating < 1 || rating > 100) return setError('능력치를 확인해 주세요.');
    if (age !== null && (!Number.isInteger(age) || age < 0 || age > 130)) return setError('나이를 확인해 주세요.');
    if (user) return serverOperation(async () => {
      const payload = { name: form.name.trim(), position: form.position.trim(), rating, age, notes: form.notes?.trim() || null };
      const path = `/api/clubs/${clubId}/members`;
      if (!isManager || form.ownProfile) {
        await api(`${path}/me`, { method: 'PUT', body: JSON.stringify(payload) });
      } else if (form.id) {
        await api(`${path}/${form.id}`, { method: 'PUT', body: JSON.stringify(payload) });
        if (!form.active) await api(`${path}/${form.id}/deactivate`, { method: 'PATCH' });
      } else await api(path, { method: 'POST', body: JSON.stringify(payload) });
      setClubs(await loadServerClubs()); closeDialog();
    });
    const member = { ...form, id: form.id ?? uid(), name: form.name.trim(), position: form.position.trim(), rating, age: age ?? '', notes: form.notes?.trim() ?? '', active: form.active ?? true };
    if (updateClub(c => ({ ...c, members: form.id ? c.members.map(m => m.id === form.id ? member : m) : [...c.members, member] }))) closeDialog();
  }
  function removeMember() {
    if (!removalTarget) return;
    const withoutMember = current => {
      const members = current.members.filter(member => member.id !== removalTarget.id);
      return { ...current, members, activeMemberCount: members.filter(member => member.active).length };
    };
    const finish = () => {
      closeDialog();
      setNotice(`${removalTarget.name}님을 회원 명단에서 삭제했습니다.`);
    };
    if (user) return serverOperation(async () => {
      await api(`/api/clubs/${clubId}/members/${removalTarget.id}`, { method: 'DELETE' });
      setClubs(current => current.map(c => c.id === clubId ? withoutMember(c) : c));
      finish();
    });
    if (updateClub(withoutMember)) finish();
  }
  function setUnknownRating() {
    const rated = activeMembers.filter(m => m.id !== form.id && Number.isInteger(m.rating));
    if (!rated.length) return setError('기준이 되는 능력치가 없습니다. 직접 입력해 주세요.');
    const level = Math.max(1, Math.min(10, Math.round((rated.reduce((n, m) => n + m.rating, 0) / rated.length - 5) / 10)));
    setForm(f => ({ ...f, rating: level * 10 })); setError('');
  }
  function beginFormation(memberIds, voteId = null, unavailable = []) {
    analysisRequestId.current++; setAnalysis(null); setAnalysisStatus('idle'); setConditionText(''); setInterpretedConditions([]);
    setFormationVoteId(voteId); setUnavailableAttendees(unavailable); setAttendees(memberIds); setTeamCount(2); setScreen('formation'); setNotice('');
  }
  function startFormation() {
    beginFormation(activeMembers.map(m => m.id));
  }
  function startVoteFormation(vote) {
    if (vote.matchId != null) return openMatch({ id: vote.matchId });
    return serverOperation(async () => {
      const [setup, freshMembers] = await Promise.all([
        api(`/api/clubs/${clubId}/attendance-votes/${vote.id}/team-setup`),
        api(`/api/clubs/${clubId}/members`),
      ]);
      if (setup.matchId != null) {
        setHistoryItem(matchView(await api(`/api/clubs/${clubId}/matches/${setup.matchId}`))); setScreen('match'); return;
      }
      const membersById = new Map(freshMembers.map(member => [member.id, member]));
      const selectable = setup.memberIds.filter(id => membersById.get(id)?.active);
      const changed = setup.memberIds.filter(id => !membersById.get(id)?.active).map(id => ({
        name: membersById.get(id)?.name ?? `선수 #${id}`,
        reason: membersById.has(id) ? 'INACTIVE' : 'PROFILE_MISSING',
      }));
      setClubs(old => old.map(c => c.id === clubId ? { ...c, members: freshMembers.map(m => ({ ...m, age: m.age ?? '', notes: m.notes ?? '' })) } : c));
      setAttendanceVoteId(vote.id); beginFormation(selectable, vote.id, [...setup.unavailable, ...changed]);
    });
  }
  async function analyzeAssignment(result, memberIds) {
    const requestId = ++analysisRequestId.current;
    setAnalysis(null); setAnalysisStatus('loading');
    try {
      const response = await api(`/api/clubs/${clubId}/team-assignments/analyze`, { method: 'POST', body: JSON.stringify({ memberIds, teams: result.teams.map(team => team.members.map(member => member.memberId)) }) });
      if (analysisRequestId.current === requestId) { setAnalysis(response.teams); setAnalysisStatus('ready'); }
    } catch {
      if (analysisRequestId.current === requestId) setAnalysisStatus('unavailable');
    }
  }
  async function handleGenerate() {
    if (generatingRef.current) return;
    const players = activeMembers.filter(p => attendees.includes(p.id));
    if (players.length < teamCount) return setNotice('각 팀에 한 명 이상 배정할 수 있도록 참석자를 선택해 주세요.');
    if (user) {
      const requestId = ++generationRequestId.current;
      analysisRequestId.current++;
      generatingRef.current = true; setGenerating(true); setGenerationElapsed(0); setNotice('');
      const started = elapsedClock();
      const timer = setInterval(() => { if (generationRequestId.current === requestId) setGenerationElapsed(Math.min(5000, elapsedClock() - started)); }, 100);
      try {
        const result = await api(`/api/clubs/${clubId}/team-assignments`, { method: 'POST', body: JSON.stringify({ memberIds: attendees, teamCount, conditionText: conditionText.trim() || null }) });
        if (generationRequestId.current !== requestId) return;
        setTeams(teamPlayers(result)); setInterpretedConditions(result.interpretedConditions ?? []); setBalanceLimited(result.balanceLimited); confirmationId.current = uid(); setSwap(null); setNotice(''); setScreen('result');
        analyzeAssignment(result, attendees);
      } catch (failure) {
        if (generationRequestId.current === requestId) setNotice(failure.message);
      } finally {
        clearInterval(timer);
        if (generationRequestId.current === requestId) { generatingRef.current = false; setGenerating(false); }
      }
      return;
    }
    analysisRequestId.current++; setAnalysis(null); setAnalysisStatus('guest');
    setTeams(assign(players, teamCount)); setInterpretedConditions([]); setSwap(null); setNotice(''); setScreen('result');
  }
  function swapMember(teamIndex, memberIndex) {
    if (!swap) { setSwap({ teamIndex, memberIndex }); return; }
    if (swap.teamIndex === teamIndex) { setSwap({ teamIndex, memberIndex }); return; }
    if (user) return serverOperation(async () => {
      const result = await api(`/api/clubs/${clubId}/team-assignments/swap`, { method: 'POST', body: JSON.stringify({
        ...roster(), firstMemberId: teams[swap.teamIndex][swap.memberIndex].id, secondMemberId: teams[teamIndex][memberIndex].id, conditionText: conditionText.trim() || null,
      }) });
      setTeams(teamPlayers(result)); setInterpretedConditions(result.interpretedConditions ?? []); setBalanceLimited(false); confirmationId.current = uid(); setSwap(null);
      analyzeAssignment(result, attendees);
    });
    setTeams(old => { const next = old.map(t => [...t]); [next[swap.teamIndex][swap.memberIndex], next[teamIndex][memberIndex]] = [next[teamIndex][memberIndex], next[swap.teamIndex][swap.memberIndex]]; return next; }); setSwap(null);
  }
  function saveMatch() {
    if (user) return serverOperation(async () => {
      confirmationId.current ??= uid();
      const saved = await api(`/api/clubs/${clubId}/matches`, { method: 'POST', body: JSON.stringify({ ...roster(), requestId: confirmationId.current, attendanceVoteId: formationVoteId }) });
      setHistoryItem(matchView(saved)); setScreen('match'); setNotice('경기 기록을 서버에 저장했습니다.');
    });
    const snapshot = teams.map(t => t.map(({ id, name, position, rating }) => ({ id, name, position, rating })));
    const match = { id: uid(), date: new Date().toISOString(), sport: club.sport, teams: snapshot };
    if (updateClub(c => ({ ...c, matches: [match, ...c.matches] }))) { setScreen('history'); setNotice('경기 기록을 이 브라우저에 저장했습니다.'); }
  }
  const back = () => { if (user && screen === 'match') return openHistory(); setNotice(''); setScreen(({ clubs: 'welcome', detail: 'clubs', attendance: 'detail', attendanceVote: attendanceVoteOrigin, members: 'detail', formation: formationVoteId ? 'attendanceVote' : 'detail', result: 'formation', history: 'detail', match: 'history', guide: 'clubs', my: 'clubs' })[screen] ?? 'clubs'); };
  const title = ({ detail: club?.name, attendance: '운동 일정 투표', attendanceVote: '운동 일정 상세', members: '회원 관리', formation: '팀 나누기', result: '팀 편성 결과', history: '경기 기록', match: '경기 상세', guide: '설명서', my: '내 계정', invitation: '모임 초대' })[screen];
  return <div className="shell">
    <aside className="desktop-brand"><div className="brand">TEAM <span>/</span> UP</div><div className="side-line"/><p>함께 뛰는 시간,<br/><strong>더 좋은 팀을 만듭니다.</strong></p><small>모임부터 경기 기록까지<br/>당신의 다음 경기를 준비하세요.</small><div className="side-footer">PLAY TOGETHER · PLAY BETTER</div></aside>
    <div className="app" aria-busy={busy} style={busy ? { pointerEvents: 'none', opacity: .7 } : undefined}>
      {screen !== 'welcome' && <header className="header">{screen === 'clubs' ? <div className="brand">TEAM <span>/</span> UP</div> : <><button className="back" onClick={back} aria-label="뒤로 가기">‹</button><h1>{title}</h1></>}{user ? <button className="preview-chip" onClick={logout} aria-label="로그아웃"><span className="preview-name">{user.name}</span><span>· 로그아웃</span></button> : <span className="preview-chip">게스트</span>}</header>}
      <main className={screen === 'welcome' ? 'welcome' : 'content'}>
        {storageError && !dialog && <p className="error" role="alert">{storageError}</p>}
        {pendingInvite && screen !== 'invitation' && <div className="invite-card"><strong>모임 초대</strong><p>{user ? '진행 중인 모임 초대가 있습니다.' : '초대된 모임에 가입하려면 먼저 로그인하세요.'}</p>{user && <button type="button" className="primary" onClick={() => setScreen('invitation')}>초대 계속하기</button>}<button type="button" className="text-button" onClick={cancelInvitation}>초대 닫기</button></div>}
        {screen === 'invitation' && user && pendingInvite && <InvitationOnboarding key={user.id + ':' + pendingInvite} token={pendingInvite} user={user} onComplete={completeInvitation} onLoginRequired={invitationLoginRequired} onCancel={cancelInvitation} />}
        {screen === 'welcome' && <><section className="hero"><div className="red-line"/><div className="brand light">TEAM <span>/</span> UP</div><div className="hero-copy"><div className="eyebrow">MAKE YOUR GAME BETTER</div><h1>좋은 경기는<br/>균형 잡힌 팀에서<span>.</span></h1><p>모이고, 나누고, 함께 즐겨요.</p></div><Image className="logo" src="/teamup-logo.png" alt="TEAM UP 엠블럼" width={100} height={100} priority /></section><section className="intro"><div className="eyebrow blue">READY TO PLAY?</div><h2>우리의 다음 경기를 시작해요</h2><p>모임과 선수 명단을 한 곳에서 관리하세요.</p><div className="social-logins">{['kakao', 'naver'].map(provider => <a className={'social-login social-login--' + provider} key={provider} href={'/oauth2/authorization/' + provider}><span className="social-icon"><SocialIcon provider={provider} /></span><span>{({google:'Google',kakao:'카카오',naver:'네이버'})[provider]}로 계속하기</span></a>)}</div></section></>}
        {screen === 'guide' && <UserGuide />}
        {screen === 'clubs' && <><div className="heading"><div className="eyebrow blue">YOUR COMMUNITY</div><h2>내 모임</h2><p>함께 뛰는 모임을 선택해 주세요</p></div><div className="stack">{clubs.map(c => <button key={c.id} className="club-card featured" onClick={() => { setClubId(c.id); setScreen('detail');}}><div className="club-top"><span className="club-icon">{c.sport[0]}</span><span className="eyebrow">{c.sport.toUpperCase()} CLUB</span><span className="arrow">↗</span></div><strong>{c.name}</strong><small>{c.sport} <i>·</i> 등록 회원 {user ? c.activeMemberCount : c.members.filter(m => m.active).length}명</small></button>)}<button className="outline-action" onClick={() => openDialog('club', { name: '', sport: '농구' })}>＋ &nbsp;새 모임 만들기</button></div></>}
        {screen === 'my' && <><div className="heading"><div className="eyebrow blue">MY ACCOUNT</div><h2>{user ? user.name : '게스트'}</h2><p>{user ? '가입한 모임과 내 정보를 확인하세요.' : '이 브라우저에서 게스트로 사용 중입니다.'}</p></div>{user ? <><div className="section-heading"><div><div className="eyebrow blue">MY CLUBS</div><h2>가입한 모임</h2></div></div><div className="stack compact">{clubs.map(c => <div key={c.id} className="my-club"><button className="member-card" onClick={() => { setClubId(c.id); setScreen('detail'); }}><span className="avatar">{c.name[0]}</span><span className="member-name"><strong>{c.name}</strong><small>{c.sport} · {c.manager ? '모임장' : '모임원'}</small></span><span className="chevron">›</span></button><hr className="my-club-divider" /><button type="button" className="text-button my-club-profile" onClick={() => openOwnClubProfile(c)}>{c.members.some(m => m.mine) ? '모임에서의 내 정보 수정하기' : '모임에서의 내 정보 등록하기'}</button></div>)}{clubs.length === 0 && <div className="empty">가입한 모임이 없습니다.</div>}</div><button className="secondary my-logout" onClick={logout}>로그아웃</button></> : <><p className="help">게스트 모임은 이 브라우저에만 저장됩니다.</p><button className="secondary my-logout" onClick={() => setScreen('welcome')}>로그인 화면으로 이동</button></>}</>}
        {screen === 'detail' && <button className="menu-card attendance-entry" onClick={() => user ? setScreen('attendance') : setNotice('운동 일정 투표는 로그인 후 사용할 수 있습니다.')}><span className="number">✓</span><span><strong>운동 일정 투표</strong><small>운동 일정과 참석 여부를 확인해요</small></span><span className="chevron">→</span></button>}
        {(screen === 'attendance' || screen === 'attendanceVote') && user && <AttendanceVotes key={club.id} clubId={club.id} isManager={isManager} onNotice={setNotice} selectedVoteId={screen === 'attendanceVote' ? attendanceVoteId : null} onSelectVote={voteId => { setAttendanceVoteOrigin('attendance'); setAttendanceVoteId(voteId); setScreen('attendanceVote'); }} onTeamAction={startVoteFormation} />}
        {screen === 'detail' && <><div className="meta">{club.sport} CLUB <span>/</span> 등록 회원 {activeMembers.length}명</div>{user && isManager && <><ClubInvitationPanel key={club.id} clubId={club.id} onNotice={setNotice} onCopied={copiedInvitation} /></>}<div className="eyebrow blue">CLUB MENU</div><h2>무엇을 할까요?</h2><small>SELECT MENU</small><div className="stack">{[['01','빠른 팀 편성','등록된 운동 없이도 참석자를 선택하고 팀을 구성해요','formation'],['02','회원 관리','선수 정보와 능력치를 관리해요','members'],['03','이전 경기 기록','지난 팀 편성과 경기 결과를 확인해요','history']].map(([n,t,d,fn]) => <button className="menu-card" key={n} onClick={() => { if (fn === 'formation') startFormation(); else if (fn === 'history') openHistory(); else { setQuery(''); setScreen('members'); } }}><span className="number">{n}</span><span><strong>{t}</strong><small>{d}</small></span><span className="chevron">→</span></button>)}</div>{user && isManager && <button className="secondary club-edit-button" onClick={() => openDialog('club', {id: club.id, name: club.name, sport: club.sport})}>모임 정보 수정</button>}</>}
        {screen === 'detail' && user && <ClubMembershipPanel key={club.id} clubId={club.id} userId={user.id} isManager={isManager} onNotice={setNotice} onChanged={async () => setClubs(await loadServerClubs())} onRemoved={removedId => { setClubs(rows => rows.filter(c => c.id !== removedId)); setClubId(null); setAttendanceVoteId(null); setFormationVoteId(null); setScreen('clubs'); }} />}
        {screen === 'members' && <><div className="meta">{club.name} <span>·</span> 활성 회원 {activeMembers.length}명</div>{user && !isManager && <button type="button" className="secondary import-button" onClick={() => openOwnClubProfile(club)}>{myProfile ? '내 정보 수정' : '내 정보 등록'}</button>}{user && isManager && !myProfile && <button type="button" className="secondary import-button" onClick={() => openOwnClubProfile(club)}>모임장 내 정보 등록</button>}{user && isManager && <RatingRecommendation key={club.id} clubId={club.id} sportType={sportCode(club.sport)} onNotice={setNotice} onApplied={updated => setClubs(rows => rows.map(c => c.id === club.id ? { ...c, members: mergeUpdatedMembers(c.members, updated) } : c))} />}<input className="search" placeholder="⌕  이름으로 검색" value={query} onChange={e => setQuery(e.target.value)} aria-label="회원 이름 검색"/><div className="section-heading"><div><div className="eyebrow blue">THE ROSTER</div><h2>선수 명단</h2></div>{isManager && <button className="text-button" onClick={openNewMember}>＋ 회원 추가</button>}</div><div className="stack compact">{club.members.filter(m => m.name.includes(query)).map(m => <button key={m.id} className={'member-card ' + (!m.active ? 'inactive' : '')} onClick={() => isManager ? openDialog('member', {...m}) : m.mine && m.active ? openOwnClubProfile(club) : openDialog('memberView', {...m})}><span className="avatar">{m.name[0]}</span><span className="member-name"><strong>{m.name} {!m.active && <em>{m.departed ? '탈퇴' : '비활성'}</em>}</strong><small>{m.position}</small></span><span className="rating">{formatRating(m.rating, sportCode(club.sport), ' / 10')}</span><span className="chevron">›</span></button>)}{!club.members.filter(m => m.name.includes(query)).length && <div className="empty">표시할 선수가 없습니다.</div>}</div></>}
        {screen === 'formation' && <><div className="meta">참석자와 편성 조건을 선택해 주세요</div>{unavailableAttendees.length > 0 && <div className="vote-attendee-warning" role="alert"><strong>자동 선택에서 제외된 참석자</strong>{unavailableAttendees.map((person, index) => <div key={index}>{person.name} · {person.reason === 'INACTIVE' ? '비활성 선수' : '모임 선수 정보 없음'}</div>)}<span>명단을 확인한 뒤 편성할 선수를 직접 조정해 주세요.</span></div>}<div className="section-heading"><div><div className="eyebrow blue">01 / TEAM SETUP</div><h2>팀 수</h2></div></div><div className="stepper"><button aria-label="팀 수 줄이기" disabled={generating || teamCount <= 2} onClick={() => setTeamCount(n => n-1)}>−</button><strong>{teamCount} <small>팀</small></strong><button aria-label="팀 수 늘리기" disabled={generating || teamCount >= 10} onClick={() => setTeamCount(n => n+1)}>＋</button></div><div className="section-heading"><div><div className="eyebrow blue">02 / SELECT PLAYERS</div><h2>참석자 선택</h2></div><span className="selected-count">{attendees.length}명 선택</span></div><div className="stack compact">{activeMembers.map(m => <label className="select-card" key={m.id}><input type="checkbox" disabled={generating} checked={attendees.includes(m.id)} onChange={e => setAttendees(old => e.target.checked ? [...old,m.id] : old.filter(id => id !== m.id))}/><strong>{m.name}</strong><small>{m.position} · {formatRating(m.rating, sportCode(club.sport))}</small></label>)}{!activeMembers.length && <div className="empty">회원 관리에서 선수를 먼저 추가해 주세요.</div>}</div><div className="section-heading"><div><div className="eyebrow blue">03 / CONDITIONS</div><h2>추가 조건 <small>선택</small></h2></div></div>{user ? <><textarea className="conditions-input" disabled={generating} maxLength={500} value={conditionText} onChange={e => setConditionText(e.target.value)} placeholder={conditionExample} aria-label="팀 편성 조건" /><p className="help">한 줄에 하나씩 최대 5개. 같은 팀·다른 팀 조건에는 참석 선수의 이름 2명을 정확히 입력하세요.</p></> : <div className="disabled-box">자연어 조건은 로그인 모드에서 사용할 수 있습니다.</div>}{notice && <p className="error" role="alert">{notice}</p>}{generating && <div className="generation-progress" role="status"><strong>조건에 맞는 균형 잡힌 팀을 찾고 있어요.</strong><div className="progress-track" role="progressbar" aria-label="요청 경과 시간 (5초 기준)" aria-valuemin={0} aria-valuemax={5} aria-valuenow={Math.min(4.95, generationElapsed / 1000)}><div style={{ width: `${Math.min(99, generationElapsed / 50)}%` }} /></div><p className="help">{generationElapsed < 5000 ? '요청 경과 시간 (탐색 예산 5초 기준)' : '조건 확인과 서버 응답을 기다리고 있어요.'}</p></div>}<button className="primary bottom-action" disabled={generating} onClick={handleGenerate}>팀 나누기 <span>→</span></button></>}
        {screen === 'result' && <>{generating && <div className="generation-progress" role="status"><strong>조건에 맞는 균형 잡힌 팀을 찾고 있어요.</strong><div className="progress-track" role="progressbar" aria-label="요청 경과 시간 (5초 기준)" aria-valuemin={0} aria-valuemax={5} aria-valuenow={Math.min(4.95, generationElapsed / 1000)}><div style={{ width: `${Math.min(99, generationElapsed / 50)}%` }} /></div><p className="help">{generationElapsed < 5000 ? '요청 경과 시간 (탐색 예산 5초 기준)' : '조건 확인과 서버 응답을 기다리고 있어요.'}</p></div>}{user && balanceLimited && <p className="help" role="status">조건상 균형에 한계가 있습니다</p>}<div className="meta">다른 팀의 선수를 차례로 선택해 교환하세요</div><div className="balance"><span>{isLol(sportCode(club.sport)) ? '평균 티어 점수 차이' : '평균 능력치 차이'}</span><strong>{displayRating(Math.max(...teams.map(average))-Math.min(...teams.map(average))).toFixed(1)} <small>POINTS</small></strong></div>{isLol(sportCode(club.sport)) && <p className="help">티어를 아이언 1점~챌린저 10점으로 환산한 팀 편성용 점수입니다.</p>}<div className="stack">{teams.map((team, i) => <section className={'team-card tone-'+(i%2)} key={i}><div className="team-header"><div><div className="eyebrow">LINEUP {String(i+1).padStart(2,'0')}</div><h2>TEAM {String.fromCharCode(65+i)}</h2></div><div className="team-score"><strong>{displayRating(average(team)).toFixed(1)}</strong><small>{isLol(sportCode(screen === 'match' ? historyItem.sport : club.sport)) ? '평균 티어 점수' : '평균'} · 총점 {displayRating(team.reduce((s,p)=>s+p.rating,0))}</small></div></div>{team.map((p,j) => <button className={'team-player '+(swap?.teamIndex===i && swap?.memberIndex===j?'chosen':'')} key={p.id} disabled={generating} onClick={() => swapMember(i,j)}><strong>{p.name}</strong><span>{p.position}</span><b>{formatRating(p.rating, sportCode(club.sport))}</b></button>)}<TeamInsight team={team} insight={analysis?.find(item => item.teamNumber === i + 1)} status={analysisStatus} /></section>)}</div>{interpretedConditions.length > 0 && <p className="help">적용한 조건: {interpretedConditions.join(' · ')}</p>}{swap && <p className="help">교환할 다른 팀의 선수를 선택해 주세요.</p>}<div className="button-row"><button className="secondary" disabled={generating} onClick={handleGenerate}>다시 나누기</button><button className="secondary" onClick={() => setSwap(null)}>선택 취소</button></div><button className="primary" disabled={generating} onClick={() => saveMatch()}>결과 확정하기 <span>→</span></button><p className="help">{user ? '확정 시 서버에서 다시 검증하고 경기 기록으로 저장합니다.' : '확정 결과는 이 브라우저에만 저장됩니다.'}</p></>}
        {screen === 'history' && <><div className="meta">{club.name}의 지난 경기를 모았어요</div><div className="section-heading"><div><div className="eyebrow blue">MATCH ARCHIVE</div><h2>최근 경기</h2></div></div><div className="stack">{club.matches.length === 0 && <div className="empty">아직 저장된 경기 기록이 없습니다.<br/>첫 경기를 만들어 보세요.</div>}{club.matches.map(match => <MatchHistoryCard key={match.id} match={match} onOpenMatch={openMatch} onOpenSchedule={voteId => { setAttendanceVoteOrigin('history'); setAttendanceVoteId(voteId); setScreen('attendanceVote'); }} />)}</div></>}
        {screen === 'match' && historyItem && <><div className="meta">{new Date(historyItem.date).toLocaleDateString('ko-KR')} · {historyItem.sport}</div>
          <MatchRecordSheet key={historyItem.id} clubId={clubId} matchId={historyItem.id} guest={!user} canEdit={isManager} onNotice={setNotice} />
          <div className="section-heading"><div><div className="eyebrow blue">MATCH LINEUP</div><h2>당시 팀 구성</h2></div></div><div className="stack">{historyItem.teams.map((team,i) => <section className={'team-card tone-'+(i%2)} key={i}><div className="team-header"><h2>TEAM {String.fromCharCode(65+i)}</h2><div className="team-score"><strong>{displayRating(average(team)).toFixed(1)}</strong><small>{isLol(sportCode(screen === 'match' ? historyItem.sport : club.sport)) ? '평균 티어 점수' : '평균'} · 총점 {displayRating(team.reduce((n,p)=>n+p.rating,0))}</small></div></div>{team.map(p => <div className="team-player" key={p.id}><strong>{p.name}</strong><span>{p.position}</span><b>{formatRating(p.rating, sportCode(historyItem.sport))}</b></div>)}</section>)}</div><p className="help">기록 당시의 회원 정보입니다.</p></>}
        <InstallApp visible={['welcome', 'clubs', 'my'].includes(screen)} onNotice={setNotice} />
      </main>
      {screen !== 'welcome' && <nav className="bottom-nav" aria-label="하단 메뉴"><button className={['clubs','detail','members','formation','result','history','match'].includes(screen)?'active':''} onClick={() => setScreen('clubs')}><svg className="bottom-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d="m3 10 9-7 9 7v10a1 1 0 0 1-1 1h-5v-7H9v7H4a1 1 0 0 1-1-1Z" /></svg> 홈 화면</button><button className={screen === 'guide' ? 'active' : ''} onClick={() => setScreen('guide')}><span>▤</span> 설명서</button><button className={screen === 'my' ? 'active' : ''} onClick={() => setScreen('my')}><svg className="bottom-nav-icon" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><circle cx="12" cy="7" r="4" /><path d="M4 21v-2a8 8 0 0 1 16 0v2" /></svg> MY</button></nav>}
      {screen === 'history' && user && historyNext && <button className="secondary" onClick={() => moreHistory()}>기록 더 보기</button>}{notice && screen !== 'formation' && <Toast key={noticeVersion} message={notice} onDismiss={setNotice} />}
    </div>
    {modalNotice && <AlertModal key={modalNotice} message={modalNotice} onDismiss={setModalNotice} />}
    {dialog === 'memberView' && <div className="overlay" onClick={closeDialog}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="member-view-title" onClick={e => e.stopPropagation()}><div className="modal-heading"><h2 id="member-view-title">선수 정보</h2><button className="close" onClick={closeDialog} aria-label="닫기">×</button></div><p><strong>이름:</strong> {form.name}</p><p><strong>포지션:</strong> {form.position}</p><p><strong>능력치:</strong> {formatRating(form.rating, sportCode(club?.sport))}</p><p><strong>나이:</strong> {form.age === '' || form.age == null ? '미입력' : form.age}</p><p><strong>추가 사항:</strong> {form.notes || '미입력'}</p></section></div>}
    {dialog && dialog !== 'memberView' && <div className="overlay" onClick={closeDialog}><section className="modal" role="dialog" aria-modal="true" aria-labelledby="dialog-title" onClick={e => e.stopPropagation()}><div className="modal-heading"><div><div className="eyebrow blue">{dialog === 'club' ? 'NEW CLUB' : 'PLAYER PROFILE'}</div><h2 id="dialog-title">{dialog === 'club' ? '새 모임 만들기' : form.id ? '회원 정보 수정' : '새 회원 추가'}</h2></div><button className="close" onClick={closeDialog} aria-label="닫기">×</button></div><form aria-busy={busy} style={busy ? { pointerEvents: 'none' } : undefined} onSubmit={dialog === 'club' ? saveClub : saveMember}>
      <label>이름 <b>*</b><input maxLength={dialog === 'club' ? 40 : 100} value={form.name ?? ''} onChange={e => setForm({...form,name:e.target.value})} placeholder={dialog === 'club'?'예: 주말 농구 모임':'선수 이름'} /></label>
      {dialog === 'club' ? <><label>운동 종목 <b>*</b><select value={form.sport ?? '농구'} onChange={e => setForm({...form,sport:e.target.value})}>{['농구','풋살','축구','배구','야구','리그 오브 레전드','기타'].map(s=><option key={s}>{s}</option>)}</select></label>{!form.id && <ClubOwnerProfileFields sport={form.sport} profile={form.ownerProfile} onChange={ownerProfile => setForm({ ...form, ownerProfile })} />}</> : <><label>포지션 <b>*</b><input maxLength={50} value={form.position ?? ''} onChange={e => setForm({...form,position:e.target.value})} placeholder="예: 가드" /></label><RatingField sportType={sportCode(club?.sport)} rating={form.rating} onChange={rating => setForm({...form, rating})} /><label>나이 <small>선택</small><input type="number" min="0" max="130" value={form.age ?? ''} onChange={e => setForm({...form,age:e.target.value})} placeholder="입력 안 함" /></label>{!isLol(sportCode(club?.sport)) && <button type="button" className="text-button estimate" onClick={setUnknownRating}>실력을 잘 모르겠어요 · 모임 평균 기준 적용</button>}{!isLol(sportCode(club?.sport)) && <p className="help">활성 회원 평균에서 0.5점을 뺀 뒤 1~10 사이 정수로 반올림합니다.</p>}<label>추가 사항 <small>선택</small><textarea maxLength={1000} value={form.notes ?? ''} onChange={e => setForm({...form,notes:e.target.value})} placeholder="플레이 스타일 등" /></label>{form.id && isManager && !form.ownProfile && <label className="check-line"><input type="checkbox" disabled={Boolean(user && club?.members.find(m => m.id === form.id)?.active === false)} checked={form.active} onChange={e => setForm({...form,active:e.target.checked})}/> 활동 중인 회원</label>}</>}
      {error && <p className="error" role="alert">{error}</p>}{storageError && <p className="error" role="alert">{storageError}</p>}<button className="primary" type="submit">{dialog === 'club' ? '모임 만들기' : '저장하기'} <span>→</span></button></form>
      {removalTarget && <RemoveMemberButton name={removalTarget.name} guest={!user} busy={busy}
        error={error || storageError} onRemove={removeMember} />}
    </section></div>}
  </div>;
}
