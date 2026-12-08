# TEAM UP API

기계 판독용 계약: [OpenAPI 3.1 문서](./openapi.json). Swagger Editor 등에서 가져와 확인할 수 있다.

## 로컬 실행과 인증

- Java 25, MySQL, Node.js 필요.
- 루트 `.env`에 실제 DB 및 소셜 제공자 설정을 입력한다. 값에 따옴표를 붙이지 않는다.
- 백엔드의 `oauth` 프로필을 활성화한다. `APP_BASE_URL=http://localhost:3000`이 기본값이다.
- 프론트엔드: `npm.cmd --prefix frontend run dev`. `BACKEND_URL` 기본값은 `http://127.0.0.1:8080`이며 Next.js 서버에서만 사용한다.
- 제공자 콘솔의 redirect URI: `http://localhost:3000/login/oauth2/code/{google|kakao|naver}`. 변경하면 콘솔과 `APP_BASE_URL`을 함께 맞춘다.
- 프론트엔드 `/oauth2/authorization/{provider}`에서 로그인한다. Next.js가 API·인증 시작·콜백을 Spring으로 프록시한다.
- 세션 쿠키 인증을 사용한다. 로그인 성공 후 프론트엔드로 돌아온다.
- 변경 요청 전에 `GET /api/auth/csrf` 응답의 `headerName`을 헤더 이름, `token`을 값으로 전달한다. 로그인·로그아웃 이후 토큰을 다시 받는다.
- 인증 정보는 localStorage에 저장하지 않는다. 게스트 데이터만 기존 localStorage에 남는다.

## 응답 규칙

Entity를 직접 반환하지 않고 JSON DTO를 사용한다. 미인증은 401, 잘못된 입력은 400, CSRF 실패는 403, 타인 소유 또는 없는 대상은 404다. 데이터 제약 충돌은 409다. 운동 일정 투표의 생성·마감 변경·종료는 가입한 모임원이 모임장이 아니면 403이다. 기록지 업로드는 업로드 한도 초과 시 413, 지원하지 않는 형식이면 415다. 서버 설정이 없는 선택 기능(Claude 분석, 푸시 구독)은 503이다.

사용자 ID는 인증 세션에서 결정한다. 가입한 로그인 사용자는 모임의 멤버 목록·경기 기록 조회, 자신의 회원 정보 등록·수정과 빠른 팀 편성을 사용할 수 있다. 빠른 편성에서는 참석자 선택·편성 생성·검증·선수 교환·분석·경기 확정이 가능하다. 모임 수정, 타인 회원 관리, 초대 링크 관리와 운동 일정 투표의 관리·팀 확정은 모임장 전용이다.

## API 목록

| Method | URI | 기능 |
| --- | --- | --- |
| GET | `/api/users/me` | 내 사용자 정보 |
| GET | `/api/auth/csrf` | CSRF 토큰 |
| POST | `/api/auth/logout` | 세션 무효화, 쿠키 만료, 204 |
| POST | `/api/clubs` | 모임과 모임장 선수 프로필을 함께 생성, 201 |
| GET | `/api/clubs` | 내 모임 목록, 최신 ID 순 |
| GET | `/api/clubs/{clubId}` | 모임 상세 |
| PUT | `/api/clubs/{clubId}` | 이름·종목 수정 |
| GET | `/api/clubs/{clubId}/memberships` | 모임장: 가입 계정과 모임장 여부 조회 |
| PUT | `/api/clubs/{clubId}/managers/{targetId}` | 모임장: 지정·해제 또는 권한 위임, 204 |
| POST | `/api/clubs/{clubId}/leave` | 본인 탈퇴, 과거 기록 보존, 204 |
| DELETE | `/api/clubs/{clubId}` | 모임장: 확인 입력 후 모임 및 관련 자료 영구 삭제, 204 |
| GET | `/api/clubs/{clubId}/invitation` | 관리자: 현재 초대 토큰 조회, `Cache-Control: no-store` |
| POST | `/api/clubs/{clubId}/invitation` | 관리자: 기존 링크를 무효화하고 새 초대 토큰 발급 |
| DELETE | `/api/clubs/{clubId}/invitation` | 관리자: 초대 링크 비활성화, 204 |
| POST | `/api/invitations/preview` | 로그인 사용자: 초대 모임·가입 여부·선택 가능한 기존 선수 명단 확인 |
| POST | `/api/invitations/join` | 로그인 사용자: 기존 선수 선택 또는 모임별 프로필 등록 및 가입, 반복 요청 가능 |
| GET | `/api/clubs/{clubId}/attendance-votes` | 모임원의 운동 일정 투표와 응답 목록 조회 |
| POST | `/api/clubs/{clubId}/attendance-votes` | 모임장: 운동 일정 투표 생성 |
| PUT | `/api/clubs/{clubId}/attendance-votes/{voteId}/response` | 모임원: 참석 여부 선택 또는 변경 |
| PUT | `/api/clubs/{clubId}/attendance-votes/{voteId}/deadline` | 모임장: 마감 시간 변경 |
| POST | `/api/clubs/{clubId}/attendance-votes/{voteId}/close` | 모임장: 투표를 즉시 종료, 반복 요청 가능 |
| GET | `/api/clubs/{clubId}/attendance-votes/{voteId}/team-setup` | 모임장: 종료된 투표의 편성 가능한 참석자와 제외 사유 조회 |
| POST | `/api/clubs/{clubId}/attendance-votes/{voteId}/comments` | 모임원: 투표에 댓글 작성, 201 |
| PUT | `/api/clubs/{clubId}/members/me` | 가입자의 회원 정보 생성 또는 수정 |
| POST | `/api/clubs/{clubId}/members` | 회원 등록, 201 |
| POST | `/api/clubs/{clubId}/members/bulk` | 회원 1~100명 일괄 등록, 201 |
| GET | `/api/clubs/{clubId}/members` | 회원 목록, 최신 ID 순 |
| PUT | `/api/clubs/{clubId}/members/{memberId}` | 회원 정보 전체 수정 |
| PATCH | `/api/clubs/{clubId}/members/{memberId}/deactivate` | 비활성화, 반복 요청 가능 |
| DELETE | `/api/clubs/{clubId}/members/{memberId}` | 모임장: 명단에서 삭제하고 연결 계정의 멤버십 해제, 과거 기록 보존, 반복 요청 가능, 204 |
| PATCH | `/api/clubs/{clubId}/members/ratings` | 모임장: 선택한 활성 선수의 능력치만 한 번에 변경 |
| POST | `/api/clubs/{clubId}/rating-recommendations` | 모임장: 최근 기록지 최대 3개와 메모로 Claude 능력치 추천, 저장하지 않음 |
| POST | `/api/clubs/{clubId}/members/validate-participants` | 참석자 ID 검증 |
| POST | `/api/clubs/{clubId}/team-assignments` | 능력치 기반 편성 후보, 선택적 자연어 조건 |
| POST | `/api/clubs/{clubId}/team-assignments/analyze` | Claude 팀별 핵심 선수·전력 분석 |
| POST | `/api/clubs/{clubId}/team-assignments/validate` | 수동 편성 재검증·요약 재계산 |
| POST | `/api/clubs/{clubId}/team-assignments/swap` | 서로 다른 팀의 두 회원 교환 |
| POST | `/api/clubs/{clubId}/matches` | 경기 확정·스냅샷 저장, 201 |
| GET | `/api/clubs/{clubId}/matches?page=0&size=20` | 경기 요약 페이지 |
| GET | `/api/clubs/{clubId}/matches/{matchId}` | 경기 스냅샷 상세 |
| GET | `/api/clubs/{clubId}/matches/{matchId}/record-sheet` | 모임원: 기록지 원본 다운로드, 없으면 204 |
| PUT | `/api/clubs/{clubId}/matches/{matchId}/record-sheet` | 모임장: 기록지 1개 등록·교체(multipart `file`), 204 |
| GET | `/api/vote-push/config` | 로그인 사용자: VAPID 공개 키 조회, 미설정 시 `null` |
| PUT | `/api/vote-push/subscription` | 로그인 사용자: 기기 푸시 구독 저장·갱신, 204 |
| POST | `/api/vote-push/subscription/status` | 로그인 사용자: 기기 구독 여부 확인 |
| DELETE | `/api/vote-push/subscription` | 로그인 사용자: 기기 푸시 구독 해제, 204 |

모임 응답의 `activeMemberCount`는 활성 회원 수다. 모임 목록은 회원 수를 한 번에 집계한다. 회원 목록은 관리자와 가입자에게 공개되며, `mine`은 로그인 사용자와 연결된 본인 정보인지 나타낸다. 같은 모임 가입자는 다른 회원의 나이와 메모를 포함한 모든 정보를 조회할 수 있다. `active=true`는 활성만, `false`는 비활성만, 생략은 전체다. 삭제한 회원은 `active` 값과 관계없이 목록에서 제외된다.

경기 목록의 각 항목에는 `attendanceVote`가 포함된다. 운동 일정에서 확정한 기록은 `{id, title, exerciseDate, location, closesAt}`이며, 빠른 팀 편성 기록은 `null`이다. 일정 정보는 목록 쿼리에서 함께 조회해 경기 수에 비례하는 추가 조회를 피한다. 화면에서는 `matchId`가 있는 일정을 투표 목록에서 제외하고 이전 경기 기록에 일정 카드로 표시한다. 마감됐지만 팀을 확정하지 않은 일정은 투표 목록에 남는다. 투표 API는 확정된 일정도 반환해 이전 경기 기록에서 참석·댓글 상세를 계속 열 수 있다.

투표 생성은 `{"title":"26.11.24.(화) 장충체육관 운동","location":"장충체육관","exerciseDate":"2026-11-24","closesAt":"2026-11-23T12:00:00Z"}` 형식이며 204를 반환한다. 제목은 최대 150자, 장소는 최대 100자이고, `closesAt`은 요청 시각으로부터 최소 4시간 뒤여야 한다. 저장이 끝나면 푸시를 구독한 모임원에게 새 일정 알림을 보낸다. 참석 응답은 `PUT .../response`에 `{"choice":"ATTENDING"}`을 보내며 `ATTENDING`, `ABSENT`, `UNDECIDED` 중 하나다. 마감 후 응답·마감 변경은 409다. 마감 변경은 `{"closesAt":"..."}`이고 현재 이후 시각이어야 한다. 목록은 마감 시각 역순이며 각 항목은 `id`, `title`, `location`, `exerciseDate`, `closesAt`, `myChoice`, `responses`, `closed`, `comments`, `matchId`를 포함한다.

투표 목록의 `closed`는 서버 시각 기준 종료 여부다. 투표 종료 요청은 세션·CSRF와 모임장 권한을 확인한다. 종료 시 기존 응답은 유지되고 마감 시간이 현재 시각으로 변경되어 추가 응답을 막는다. 이미 종료된 투표의 마감 시간은 수정할 수 없다. 종료 요청을 반복해도 마감 시간은 바뀌지 않는다.

투표 응답의 `responses[].name`은 해당 모임에서 계정과 연결된 선수 프로필의 현재 이름이다. 참석·불참석·보류 모두 같은 기준을 사용한다. 사용자 ID와 모임 ID로 연결하며, 모임별 프로필 이름이 다르면 각 모임의 이름을 표시한다. 연결된 프로필이 없으면 `선수 프로필 미등록`으로 표시한다. 나중에 프로필을 등록하면 기존 투표에도 선수 이름이 표시된다. 탈퇴·비활성 프로필의 이름도 기존 기록 조회에 사용한다. 여러 투표의 응답자 프로필은 한 번에 조회한다.

댓글 작성은 `{"content":"댓글 내용"}`을 보내며 공백만 있는 내용과 500자 초과는 거부한다. 모임원만 댓글을 읽고 작성할 수 있으며 작성자 이름은 인증된 계정에서 가져온다. 투표가 종료된 후에도 댓글을 작성할 수 있다. 투표 목록은 각 댓글의 `id`, `authorName`, `content`, `createdAt`을 포함한다.

투표 목록의 `matchId`는 해당 일정으로 확정한 경기 기록 ID 또는 `null`이다. 팀 편성 준비 응답은 `memberIds`, `unavailable`, `matchId`를 포함하며 `unavailable`의 사유는 `PROFILE_MISSING` 또는 `INACTIVE`다. 사용자의 계정 ID로 같은 모임의 선수 정보를 찾고 이름만으로 연결하지 않는다. 종료되지 않았거나 다른 모임의 투표, 모임장이 아닌 사용자의 요청은 거부한다.

`POST /api/clubs/{clubId}/matches`에서 `attendanceVoteId`가 없거나 `null`이면 빠른 편성으로 간주해 현재 모임 가입자 모두 확정할 수 있다. 일정 ID가 있으면 모임장 권한과 일정 종료를 추가로 확인한다. 두 경우 모두 같은 모임의 활성 선수, 팀 구성, 인증·CSRF를 검증하며, 탈퇴한 계정과 미가입 계정은 사용할 수 없다. 빠른 편성 확정은 모임 행 잠금으로 탈퇴·삭제와 순서를 맞춘다.

종목별 공통 프로필 기능과 데이터는 제거하며, 각 모임의 선수 정보는 독립적으로 관리한다. MY 화면의 모임별 정보 수정은 `PUT /api/clubs/{clubId}/members/me`를 사용한다.

초대 토큰은 재사용 가능하며 새 토큰 발급 또는 비활성화 전까지 유효하다. 링크 비활성화는 기존 가입자를 내보내지 않는다. V8부터 SHA-256 해시와 재조회용 원문 토큰을 함께 DB에 저장한다. 해시는 가입 검증에 사용하며, 원문은 모임 관리자만 조회할 수 있다. 토큰 응답은 캐시하지 않고 로그에 기록하지 않는다. DB와 백업에는 초대 권한이 있는 원문이 포함되므로 접근을 제한해야 한다.

현재 링크 조회 응답은 `{ "token": "43자 토큰 또는 null", "requiresReissue": false }` 구조다. 미발급·비활성화된 경우 실제 `token` 값은 문자열이 아닌 `null`이다. V8 이전 해시만 저장된 링크는 `token: null, requiresReissue: true`이며 기존 링크는 유효하지만 원문을 재조회할 수 없다. 사용자가 새 링크를 발급해야 원문 조회가 가능하다. GET 조회는 링크를 발급하거나 변경하지 않는다.

프런트엔드는 관리자의 모임 상세 진입 시 현재 링크를 서버에서 조회하며 브라우저 저장소에 원문을 저장하지 않는다. 초대 영역은 기본 펼침이며 접기·펼치기는 발급 상태를 변경하지 않는다. 현재 모임 상세는 `?club={clubId}`로 표시하고 새로고침 시 로그인 및 접근 가능한 모임 목록 확인 후 복원한다. 게스트 모임에는 `guest=1`을 함께 기록하며 기존 브라우저의 게스트 데이터만 복원한다. 접근할 수 없는 모임은 목록으로 이동한다.

초대받은 사용자는 미연결 활성 선수 중 본인을 선택하거나 새 선수 정보를 등록한다. 관리자가 비활성화한 본인 프로필은 가입자가 수정할 수 없다.

초대 확인은 로그인 이후 `POST /api/invitations/preview`에 `{ "token": "초대 토큰" }`을 보내 수행한다. 응답의 `candidates`에는 선택 가능한 미연결 활성 선수의 `id`, `name`, `position`이 포함된다. 이미 가입한 사용자에게는 빈 목록과 `alreadyJoined: true`를 반환한다. 본문 토큰과 `Cache-Control: no-store`, 세션·CSRF를 사용한다.

프런트엔드는 이미 가입한 사용자에게 안내 모달만 표시하고 모임 상세로 자동 이동하지 않는다. 미가입자는 명단에서 본인을 선택하거나 새 모임별 프로필을 입력한다. 초대 토큰은 로그인 복귀 및 새로고침 동안 sessionStorage에 유지하고 가입 성공·이미 가입 확인·초대 닫기 시 제거한다.

가입은 `POST /api/invitations/join`에 `token`과 `memberId` 또는 `profile` 중 하나를 보내 수행한다. 기존 선수는 활성·미연결·해당 모임 소속인지 확인하고 계정에 연결한다. 신규 프로필은 `name`, `position`, `rating`, `age`, `notes`를 받는다. 선수 연결 또는 생성과 멤버십 생성은 하나의 트랜잭션이며, 이미 가입했다면 `alreadyJoined: true`를 반환한다. 다른 계정과 연결되었거나 사용할 수 없는 선수는 409다.

수락 시 모임 → 초대 순서로 잠금을 획득해 재발급·비활성화 및 본인 선수 등록과 순서를 맞춘다. 가입 트랜잭션은 `READ_COMMITTED`를 사용해 잠금 대기 후 앞선 요청이 저장한 가입 정보를 읽도록 한다. 반복·동시 수락에서도 멤버십과 선수 정보를 중복 생성하지 않는다. 조회 후 초대가 무효화되면 최종 수락은 404로 거부한다.

## 요청 예시

### 모임 탈퇴·삭제 및 모임장 관리

모임 응답의 `manager`는 현재 로그인 사용자의 모임장 여부다. `ownerId`는 호환성을 위해 유지되는 대표 모임장 ID이며, 권한의 상하 관계를 의미하지 않는다. 추가 모임장도 모임 수정·초대 관리·회원 관리·투표 관리·팀 편성·경기 확정·모임장 관리·삭제를 동일하게 사용할 수 있다.

- 모임장 추가: `PUT /api/clubs/{clubId}/managers/{targetId}`에 `{"manager":true}`.
- 모임장 해제: 같은 URI에 `{"manager":false}`. 마지막 모임장은 409로 거부한다.
- 권한 위임: 같은 URI에 `{"manager":true,"transfer":true}`. 대상은 모임장이 되고 요청자는 일반 모임원이 되며, 전체 변경은 한 트랜잭션이다.
- 탈퇴: `POST /api/clubs/{clubId}/leave`. 멤버십을 제거하고 선수 프로필을 `departed=true`, `active=false`로 남긴다. 사용자 계정·경기 스냅샷·투표 응답·댓글은 보존한다. 마지막 모임장은 409다. 재가입 시 기존 본인 프로필 선택 또는 새 정보 입력을 통해 동일한 선수 ID를 재사용한다. 모임장 권한은 자동 복원하지 않는다.
- 삭제: `DELETE /api/clubs/{clubId}`에 `{"confirmation":"삭제"}`. 앞뒤 공백도 허용하지 않는다. 모임·선수·일정·투표·응답·댓글·경기·초대·멤버십을 모두 삭제한다. 다른 모임과 사용자 계정은 유지한다. 삭제 도중 실패하면 전체를 롤백한다.

모든 변경 요청에는 인증 세션과 CSRF 헤더가 필요하다. 모임장 권한이 없는 가입자의 권한 변경·삭제는 403, 가입하지 않은 계정이나 다른 모임의 대상은 404다. 모임장 변경·탈퇴·삭제는 모임 행을 잠그고 `READ_COMMITTED`로 처리해 마지막 모임장의 동시 탈퇴·해제를 방지한다.

Excel 회원 가져오기 기능은 제거되었으며, 회원 일괄 등록 API는 유지한다.

모임 생성 (모임장 선수 프로필 필수):

```json
{"name":"주말 농구","sportType":"BASKETBALL","ownerProfile":{"name":"모임장","position":"PG","rating":70,"age":25,"notes":"속공"}}
```

모임 생성과 모임장 선수 등록은 한 트랜잭션으로 처리한다. 생성된 선수는 로그인 계정과 연결되며 초기 활성 회원 수는 1이다. 기존 모임에 모임장 선수가 없는 경우 `/api/clubs/{clubId}/members/me`에서 직접 등록한다.

모임 수정:

```json
{"name":"주말 농구","sportType":"BASKETBALL"}
```

종목: `BASKETBALL`, `FUTSAL`, `FOOTBALL`, `VOLLEYBALL`, `BASEBALL`, `LEAGUE_OF_LEGENDS`, `OTHER`.

회원 등록·수정:

```json
{"name":"선수","position":"PG","rating":70,"age":25,"notes":"속공"}
```

이름 1~100자, 포지션 1~50자, 능력치 1~100, 나이 0~130, 메모 최대 1000자. 나이·메모는 선택이다. PUT에서 선택 항목을 생략하면 기존 값이 삭제된다. 포지션은 현재 자유 입력이다. 비활성화는 삭제가 아니며 회원 정보 수정으로 재활성화되지 않는다.

회원 삭제는 `DELETE /api/clubs/{clubId}/members/{memberId}`이며 모임장만 실행한다. 선수를 명단에서 제외(`removed=true`, `active=false`)하고, 계정과 연결된 선수라면 계정 연결과 해당 모임의 멤버십을 해제한다. 과거 경기 스냅샷은 보존된다. 삭제한 선수는 회원 목록·수정·비활성화·초대 후보에서 제외된다. 이미 삭제한 선수를 다시 요청해도 204다. 본인 선수는 409이며 모임 탈퇴를 이용한다. 대표 모임장(`ownerId`)의 선수를 다른 모임장이 삭제하면 요청한 모임장이 대표 모임장이 된다. 삭제된 계정은 초대 링크로 다시 가입할 수 있으며, 이때는 새 선수 정보로 등록한다.

일괄 등록은 `{ "members": [{"name":"선수","position":"PG","rating":70}] }` 형식이며 전체 항목을 검증하고 하나의 트랜잭션으로 저장한다. 인증·CSRF·모임 소유권 검증은 단일 등록과 같다.

편성 생성:

```json
{"memberIds":[1,2,3,4],"teamCount":2,"conditionText":"민수와 철수는 다른 팀\n포지션을 골고루 나눠줘"}
```

편성 재검증:

```json
{"memberIds":[1,2,3,4],"teams":[[1,4],[2,3]]}
```

교환:

```json
{"memberIds":[1,2,3,4],"teams":[[1,4],[2,3]],"firstMemberId":1,"secondMemberId":2,"conditionText":"민수와 철수는 다른 팀"}
```

모든 참석자는 현재 모임의 활성 회원이어야 한다. 빈 목록·중복·잘못된 ID·누락·초과 배정·빈 팀·2개 미만 팀·팀 간 2명 이상의 인원 차이는 거부한다. 합계와 평균은 DB의 현재 능력치로 재계산한다. 같은 입력은 같은 편성 후보를 반환하며 최적해는 보장하지 않는다.

`conditionText`는 선택 사항이며 최대 500자, 한 줄에 하나씩 최대 5개다. 로그인 모드에서 한국어 문장을 로컬 다국어 문장 임베딩으로 관계 조건 또는 포지션 균형 조건으로 분류한다. 선수 이름은 임베딩 서비스에 전달하기 전에 `선수`로 바꾼다. 서버가 참석 선수의 이름 2명과 같은 팀·다른 팀 표현을 확인하고 해당 관계를 필수 제약으로 적용한다. 포지션 균형은 가능한 배치 중 우선순위를 높이는 조건이며 보장되는 최적해는 아니다. 해석이 불명확하거나 충돌하여 배치할 수 없으면 400을 반환한다. 응답의 `interpretedConditions`에 적용한 조건을 표시한다. 탐색한 유효 후보의 팀 평균 차이가 모두 화면 단위 0.8 이상이면 `balanceLimited=true`이며, 화면은 조건상 균형에 한계가 있다고 안내한다. 교환 요청에도 같은 `conditionText`를 보내야 관계 제약을 검증할 수 있다. 편성 결과의 Claude 분석은 별도 요청이다.

포지션 균형 조건에는 축구의 `LWB`, `MF`, `LW`, `ST` 및 농구의 `PG`, `SG`, `SF`, `PF`, `C`, `가드`, `포워드`, `센터` 같은 세부 표현을 사용할 수 있다. `PG`와 `포인트가드`, `C`와 `센터`처럼 같은 위치의 표기만 비교 시 정규화한다. 저장된 포지션 문자열은 변경하지 않는다. 같은 세부 위치가 한 팀에 몰리는 것을 우선 피하고, 같은 위치 계열도 고려한다. 이것은 최적 배치 보장이 아닌 휴리스틱이다.

팀 분석은 편성 결과를 표시한 뒤 별도 요청으로 실행한다. 요청 본문은 편성 재검증과 같은 `memberIds`·`teams`다. 서버에서 소유권·활성 회원·팀 구성을 다시 검증하고, Claude에는 종목·선수 ID·이름·포지션·능력치·팀 평균만 전달한다. 나이·메모는 전송하지 않는다. 응답은 팀별 `teamNumber`, `keyPlayerId`, `keyPlayerReason`, `strength`이며 핵심 선수가 실제 팀원인지 서버에서 확인한다. `ANTHROPIC_API_KEY`가 없으면 503, AI 응답 오류는 502다. 분석 실패는 편성 결과에 영향을 주지 않는다. 실제 Claude 호출은 API 키와 네트워크가 있어야 검증할 수 있다.

경기 확정:

```json
{
  "requestId":"00000000-0000-0000-0000-000000000001",
  "memberIds":[1,2,3,4],
  "teams":[[1,4],[2,3]],
  "playedAt":"2026-11-09T01:00:00Z",
  "memo":"주말 경기"
}
```

`requestId`는 한 번의 확정에 생성한 UUID이며 네트워크 재시도에도 유지한다. 같은 모임·요청 ID의 재요청은 처음 저장한 기록을 반환한다. 동시에 충돌하면 409를 받은 뒤 같은 ID로 재시도한다. `playedAt` 생략 시 서버 현재 시각, `memo` 최대 1000자다. 경기·팀·회원 스냅샷은 하나의 트랜잭션으로 저장한다. 현재 회원과 종목이 변경되거나 비활성화되어도 과거 기록은 바뀌지 않는다.

운동 일정에서 확정할 때는 같은 본문에 `attendanceVoteId`를 추가한다. 서버는 해당 모임의 종료된 투표인지 확인하고 투표를 잠가 일정당 경기 기록을 하나만 생성한다. 다른 요청 ID로 이미 확정한 일정을 다시 요청해도 기존 경기 기록을 반환한다. 빠른 팀 편성은 이 필드를 생략한다.

목록은 `playedAt DESC, id DESC`로 정렬한다. `page`는 0부터, `size`는 1~100이다. 응답은 `{matches, page, hasNext}`이며 상세는 선택 시 따로 조회한다.

### 경기 기록지

경기마다 기록지 한 개를 저장한다. `PUT /api/clubs/{clubId}/matches/{matchId}/record-sheet`에 `multipart/form-data`의 `file` 파트로 보내며 모임장만 등록·교체할 수 있다. 다시 올리면 기존 파일을 교체한다.

| 확장자 | 확인하는 파일 헤더 | 저장 미디어 타입 |
| --- | --- | --- |
| `.xlsx` | ZIP (`PK\x03\x04`) | `application/vnd.openxmlformats-officedocument.spreadsheetml.sheet` |
| `.xlsm` | ZIP (`PK\x03\x04`) | `application/vnd.ms-excel.sheet.macroEnabled.12` |
| `.xls` | OLE2 | `application/vnd.ms-excel` |
| `.jpg`, `.jpeg` | JPEG | `image/jpeg` |
| `.png` | PNG | `image/png` |
| `.webp` | RIFF·WEBP | `image/webp` |

- 파일명은 경로를 제거한 뒤 1~255자이고 제어 문자가 없어야 한다.
- 빈 파일, 4MB 초과, 잘못된 파일명은 400이다.
- multipart 한도(파일 4MB, 요청 5MB)를 넘으면 413이다.
- 확장자를 지원하지 않거나 확장자와 헤더가 맞지 않으면 415다.
- 모임장이 아니거나 다른 모임의 경기면 404다.

`GET` 같은 경로는 모임원이 조회하며 저장된 바이트를 그대로 반환한다. 따라서 `.xlsm`의 VBA 데이터가 보존된다. 응답에는 저장한 미디어 타입, UTF-8 파일명을 포함한 `Content-Disposition: attachment`, `Cache-Control: no-store`를 적용한다. 기록지가 없으면 204다. 엑셀 미리보기는 브라우저 워커에서 셀 값만 읽는다. 게스트 모드의 기록지는 IndexedDB에만 저장하며 이 API를 사용하지 않는다.

### AI 능력치 추천

`POST /api/clubs/{clubId}/rating-recommendations`에 `{"note":"선택 메모"}`를 보낸다. `note`는 생략할 수 있으며 최대 2000자다. 모임장만 실행할 수 있고, 아니면 404다.

1. 서버가 기록지가 등록된 경기 중 `playedAt DESC, id DESC` 순으로 최대 3개를 고른다. 기록지가 있는 경기나 활성 선수가 없으면 409다.
2. 엑셀은 시트당 최대 200행·32열, 파일당 최대 10시트의 셀 값을 텍스트로 바꾼다. 수식은 저장된 계산 결과를 쓰고 매크로는 실행하지 않는다. 사진은 원본 이미지로 보낸다.
3. Claude(`ANTHROPIC_RATING_MODEL`, 기본 `claude-opus-5-5`)에 기록지, 경기 당시 팀 구성·메모, 활성 선수의 ID·이름·포지션·현재 점수, 모임장 메모를 보낸다. 나이와 회원 추가 사항은 보내지 않는다.
4. 응답에서 후보가 아닌 선수, 1~10 범위 밖 점수, 중복, 빈 근거를 버린다. 추천값은 `×10`해 rating 단위로 반환한다.

```json
{
  "sources": [{"matchId": 12, "playedAt": "2026-11-29T01:00:00Z", "fileName": "기록.xlsx", "analysis": "FULL"}],
  "summary": "최근 3경기 기록지를 분석했습니다.",
  "recommendations": [{"memberId": 5, "name": "민수", "position": "PG", "currentRating": 50, "recommendedRating": 70, "reason": "3경기 평균 득점 14점"}]
}
```

- `analysis`: `FULL`(전체 분석), `PARTIAL`(제한을 넘어 일부만 분석), `UNREADABLE`(엑셀을 읽지 못함).
- 오류: `ANTHROPIC_API_KEY`가 없으면 503, Claude 호출 실패·거절·불완전 응답은 502다. Claude 호출 제한 시간은 100초다. Next.js 프록시 제한 시간은 `experimental.proxyTimeout`으로 120초로 늘렸다.
- 이 요청은 아무것도 저장하지 않는다.

모임장이 고른 추천은 `PATCH /api/clubs/{clubId}/members/ratings`에 `{"ratings":[{"memberId":5,"rating":70}]}`로 저장한다.
- 항목은 1~100개이고 `rating`은 1~100이다. 같은 선수가 중복되면 400이다.
- 해당 모임의 활성 선수가 아니면(삭제·비활성·다른 모임) 전체를 404로 거부한다.
- 다른 필드는 유지하며 한 트랜잭션으로 저장한다. 응답은 변경한 회원 목록이다.

### 새 일정 푸시

- `GET /api/vote-push/config`: `{"publicKey":"VAPID 공개 키 또는 null"}`. `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` 중 하나라도 비어 있으면 `null`이다.
- `PUT /api/vote-push/subscription`: 브라우저 `PushSubscription`과 같은 `{"endpoint":"https://...","keys":{"p256dh":"...","auth":"..."}}`를 현재 계정에 저장하고 204를 반환한다. VAPID 미설정은 503이다.
  - endpoint 조건: HTTPS, 기본 포트, 2048자 이하이며 FCM·Mozilla·Apple·Windows 푸시 서비스 호스트여야 한다.
  - 키 조건: `p256dh`는 base64url 65바이트 비압축 공개 키, `auth`는 16바이트여야 한다.
  - 조건을 어기면 400이다.
- `POST /api/vote-push/subscription/status`: `{"endpoint":"..."}`를 보내면 `{"active":true}`처럼 현재 계정의 구독 여부를 반환한다.
- `DELETE /api/vote-push/subscription`: `{"endpoint":"..."}`의 현재 계정 구독을 삭제하고 204를 반환한다. 구독이 없어도 204다.

새 투표가 저장되면 대표 모임장과 해당 모임 가입 계정의 모든 구독 기기에 `{"clubId":1,"voteId":2}` 페이로드를 비동기로 보낸다. 푸시 서비스가 404·410을 반환한 구독은 삭제한다. 전송 실패는 투표 생성 결과에 영향을 주지 않는다. 서비스 워커는 [vote-push.js](../frontend/public/vote-push.js)다. 기존 기기 구독을 유지하려면 배포 간 같은 VAPID 키 쌍을 사용한다.

## 검증 명령

```powershell
.\gradlew.bat test
npm.cmd --prefix frontend run lint
npm.cmd --prefix frontend run build
```

로컬 MySQL 마이그레이션을 명시적으로 적용·검증할 때만:

```powershell
.\gradlew.bat test --tests com.teamup.teamup.LocalMySqlMigrationTest -PverifyMysql
```

이 검증은 `.env`의 로컬 DB에 Flyway를 적용한다. V10은 기존 종목별 공통 프로필 테이블과 데이터를 삭제한다. 일반 H2 통합 테스트는 운영 DB에 연결하지 않는다. 실제 소셜 제공자 로그인과 모바일/PWA 설치 검증은 별도이며, 자동 테스트 통과만으로 완료를 판단하지 않는다.
