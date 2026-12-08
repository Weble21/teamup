export async function api(path, options = {}) {
  const headers = { ...options.headers };
  if (options.body && !(options.body instanceof FormData)) headers['Content-Type'] = 'application/json';
  if (options.method && options.method !== 'GET') {
    const tokenResponse = await fetch('/api/auth/csrf', { credentials: 'same-origin', cache: 'no-store' });
    if (!tokenResponse.ok) {
      const failure = new Error('로그인이 만료되었습니다. 다시 로그인해 주세요.');
      failure.status = tokenResponse.status;
      throw failure;
    }
    const csrf = await tokenResponse.json();
    headers[csrf.headerName] = csrf.token;
  }
  const response = await fetch(path, { ...options, headers, credentials: 'same-origin', cache: 'no-store' });
  if (!response.ok) {
    const messages = { 400: '입력값·참석자·팀 구성을 확인해 주세요.', 401: '다시 로그인해 주세요.', 403: '요청을 확인할 수 없습니다. 새로고침 후 다시 시도해 주세요.', 404: '대상을 찾을 수 없거나 접근 권한이 없습니다.', 409: '요청이 충돌했습니다. 목록을 새로 불러와 주세요.' };
    const membershipAction = path.startsWith('/api/clubs/') &&
      (path.endsWith('/leave') || path.includes('/managers/') || options.method === 'DELETE');
    if ((response.status === 400 && path.includes('/team-assignments')) ||
        (membershipAction && [400, 403, 409].includes(response.status))) {
      const problem = await response.json().catch(() => null);
      if (problem?.detail && /[가-힣]/.test(problem.detail)) {
        const failure = new Error(problem.detail);
        failure.status = response.status;
        throw failure;
      }
    }
    const invitationMessage = path.startsWith('/api/invitations/') && response.status === 404
      ? '유효하지 않은 초대 링크입니다. 모임 관리자에게 새 링크를 요청해 주세요.' : null;
    const sheetMessage = path.endsWith('/record-sheet') && ({
      400: '파일 이름과 크기를 확인해 주세요.',
      413: '4MB 이하의 파일을 선택해 주세요.',
      415: '파일 형식을 확인해 주세요. 엑셀 또는 사진만 등록할 수 있어요.',
    })[response.status];
    const recommendationMessage = path.endsWith('/rating-recommendations') && ({
      409: '기록지가 등록된 경기나 활동 중인 선수가 없어요. 경기 기록에서 기록지를 먼저 등록해 주세요.',
      502: 'AI 추천을 받지 못했어요. 잠시 후 다시 시도해 주세요.',
      503: 'AI 추천이 설정되어 있지 않습니다. 서버 관리자에게 문의해 주세요.',
    })[response.status];
    const ratingsMessage = path.endsWith('/members/ratings') && response.status === 404
      ? '선수 정보가 바뀌었어요. 회원 목록을 새로 불러온 뒤 다시 시도해 주세요.' : null;
    const failure = new Error(invitationMessage || sheetMessage || recommendationMessage || ratingsMessage || messages[response.status] || '서버 요청에 실패했습니다. 잠시 후 다시 시도해 주세요.');
    failure.status = response.status;
    throw failure;
  }
  return response.status === 204 ? null : response.json();
}

export const sports = { BASKETBALL: '농구', FUTSAL: '풋살', FOOTBALL: '축구', VOLLEYBALL: '배구', BASEBALL: '야구', LEAGUE_OF_LEGENDS: '리그 오브 레전드', OTHER: '기타' };
export const sportCode = label => Object.keys(sports).find(code => sports[code] === label);
export const teamPlayers = result => result.teams.map(team => team.members.map(member => ({ ...member, id: member.memberId })));
export const matchView = result => ({ id: result.id, date: result.playedAt, sport: sports[result.sportType], teams: teamPlayers(result) });
