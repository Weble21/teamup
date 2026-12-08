# TEAM UP 프로젝트 인수인계서

**작성일** 2026-12-08 (KST) · **코드 기준** `master`의 `fb0966d`

TEAM UP은 스포츠 모임의 선수 관리, 운동 일정 참석 투표, 능력치 기반 팀 편성, 경기 기록을 한곳에서 처리하는 웹앱이다. [공개 서비스](https://teamup-two-ecru.vercel.app/)의 메인 페이지는 작성일에 HTTP 200을 반환했다. 운영 배포 커밋, 관리자 콘솔 접근, 실제 소셜 로그인과 푸시 전달은 확인이 필요하다. 사용자용 안내는 [루트 README](../README.md)에 있다.

## 1. 주요 기능과 권한

| 영역 | 현재 동작 |
| --- | --- |
| 게스트 | `/?guest=1`에서 모임, 선수, 빠른 팀 편성, 경기 기록과 첨부를 브라우저에 저장한다. 모임·경기 데이터는 localStorage, 첨부 원본은 IndexedDB를 사용한다. 로그인 계정으로 자동 이전되지 않는다. |
| 모임·선수 | 모임장은 모임 정보와 다른 선수의 정보를 관리하고, 초대 링크를 발급·재발급·비활성화하며, 모임장 권한을 관리한다. 모임원은 자신의 모임별 선수 프로필을 등록·수정할 수 있다. 선수 삭제 시 해당 모임의 명단과 연결된 계정의 멤버십에서 제외하며 과거 경기 스냅샷을 보존한다. 모임 자체의 삭제는 관련 자료까지 영구 삭제한다. |
| 가입 | 초대받은 계정이 기존의 미연결 활성 선수를 선택하거나 새 프로필을 입력한다. 초대 링크를 재발급하면 이전 링크는 만료되고 기존 가입자는 유지된다. |
| 일정 투표 | 모임장은 일정을 등록하고 마감하거나 마감된 일정에서 팀을 확정한다. 모임원은 참석·불참석·보류를 선택하고 댓글을 남긴다. 확정된 일정은 이전 경기 기록에 표시된다. |
| 팀 편성 | 로그인한 모임원은 빠른 편성을 생성·교환·확정할 수 있다. 서버가 해당 모임의 활성 선수와 팀 구성을 검증한다. 자연어 조건 해석과 선택적 Claude 전력 분석은 로그인 모드 기능이다. |
| 경기 기록 | 확정 당시 선수 이름·포지션·능력치와 팀 구성을 스냅샷으로 보관한다. 로그인 모드에서 모임장이 기록지 한 개를 등록·교체하고 모임원이 열람·다운로드한다. |
| 기록지 형식 | `.xlsx`, `.xlsm`, `.xls`, `.jpg`, `.jpeg`, `.png`, `.webp`를 파일당 최대 4MB까지 허용한다. 엑셀은 브라우저 워커에서 워크시트의 셀 값만 미리 본다. 원본 다운로드는 저장된 바이트를 그대로 반환해 VBA 데이터를 보존한다. |
| PWA·알림 | 홈 화면 설치를 지원한다. 로그인한 사용자는 새 운동 일정 푸시에 가입할 수 있다. 푸시를 누르면 해당 투표를 연다. |

## 2. 구조와 수정 위치

프런트엔드는 Next.js 16.4.4와 React 19.3.0, 백엔드는 Kotlin 2.3.21과 Spring Boot 4.1.2를 사용한다. 저장소의 [프런트엔드 의존성](../frontend/package.json)과 [Gradle 설정](../build.gradle.kts)에서 버전을 관리한다.

```mermaid
flowchart LR
    Browser[브라우저] --> Next[Next.js 웹앱]
    Browser --> Guest[(게스트 localStorage · IndexedDB)]
    Next -->|API · OAuth 프록시| Spring[Spring Boot API]
    Spring --> DB[(MySQL · Flyway)]
    Spring --> Conditions[Python 임베딩 조건 해석기]
    Spring --> Claude[Claude 팀 분석]
    Spring --> Push[Web Push]
```

| 작업 | 코드 위치 |
| --- | --- |
| 화면 흐름·게스트 모드·요청 | [page.js](../frontend/app/page.js), [api.js](../frontend/app/api.js), [next.config.mjs](../frontend/next.config.mjs) |
| 로그인·초대·모임 관리 | [SecurityConfig.kt](../src/main/kotlin/com/teamup/teamup/config/SecurityConfig.kt), [InvitationOnboarding.js](../frontend/app/InvitationOnboarding.js), [서비스 디렉터리](../src/main/kotlin/com/teamup/teamup/model/service) |
| 일정·팀 편성 | [AttendanceVotes.js](../frontend/app/AttendanceVotes.js), [TeamAssignmentService.kt](../src/main/kotlin/com/teamup/teamup/model/service/TeamAssignmentService.kt), [TeamBalancer.kt](../src/main/kotlin/com/teamup/teamup/model/service/TeamBalancer.kt), [조건 해석기](../constraints/app.py) |
| 경기·기록지 | [MatchController.kt](../src/main/kotlin/com/teamup/teamup/controller/MatchController.kt), [MatchService.kt](../src/main/kotlin/com/teamup/teamup/model/service/MatchService.kt), [MatchRecordSheet.js](../frontend/app/MatchRecordSheet.js), [미리보기 워커](../frontend/app/recordSheet.worker.js) |
| 푸시·설치 | [VotePushSettings.js](../frontend/app/VotePushSettings.js), [서비스 워커](../frontend/public/vote-push.js), [VotePushService.kt](../src/main/kotlin/com/teamup/teamup/model/service/VotePushService.kt) |
| DB 스키마 | [Flyway 마이그레이션](../src/main/resources/db/migration). V15에서 기록지 테이블을 만들고 V16에서 선수 삭제 상태를 추가한다. V10은 기존 종목별 공통 프로필 테이블을 제거했다. |

서버의 변경 요청은 세션 쿠키와 `GET /api/auth/csrf`로 발급한 CSRF 토큰을 사용한다. 경기 확정은 모임 내 `requestId`로 중복 저장을 방지하고, 일정별 경기는 하나로 제한한다. 편성 탐색은 최대 5초 이내에 확보한 유효 후보를 반환할 수 있다. 포지션 균형은 평가 기준이며 같은 팀·다른 팀 조건은 필수 제약이다. Claude 분석에는 선수 이름·포지션·능력치·팀 평균이 전송되며, 분석이 실패해도 편성 결과는 사용할 수 있다. [API 계약](API.md) · [팀 편성 구현](team-balance-implementation.md)

화면 수정 시 [프로젝트 UI 규칙](../AGENTS.md)을 따른다. 결과 알림은 공통 `Toast.js`를 사용하며 표시 시작 1초 뒤 180ms 페이드다운한다. 표시 애니메이션도 180ms이며 같은 메시지를 다시 표시하면 타이머를 재시작한다. 초대 온보딩의 단순 안내는 `AlertModal.js`를 사용하며, 이미 가입한 경우 안내만 표시한다. 입력·확인 모달은 사용자의 동작을 기다린다.

## 3. 로컬 실행

**권장 전체 환경**은 Docker Desktop의 Linux 컨테이너다. 루트에서 `.env.example`과 `.env.docker.example`을 각각 `.env`, `.env.docker`로 준비한다. 기존 설정 파일이 있으면 유지한다. `DB_PASSWORD`와 `MYSQL_PASSWORD`는 같은 값으로 설정하고 로컬 OAuth 콜백을 제공자 콘솔에 등록한다. 게스트 화면만 확인할 때는 프런트엔드만 실행해도 된다.

```powershell
docker compose config --quiet
docker compose up -d --build
docker compose ps
docker compose logs --tail=100 backend
```

브라우저에서 `http://localhost:3000`을 연다. Compose는 Next.js, Spring, MySQL 8.4, Python 조건 해석기를 띄운다. 종료는 `docker compose down`으로 한다. `mysql_data` 볼륨의 데이터를 보존해야 할 때는 `-v`를 붙이지 않는다. 현재 Compose의 `3000:3000`에는 호스트 주소 제한이 없으므로, 다른 장치의 접근 여부는 호스트 방화벽과 네트워크 설정으로 확인한다. [Docker 세부 안내](DOCKER.md) · [Compose 설정](../compose.yaml)

**개별 실행**은 JDK 25와 Node.js 22 계열을 기준으로 한다. Node.js 22는 프런트엔드 Docker 이미지 기준이다. 로그인 모드는 별도 MySQL과 루트 `.env`를 준비하고, 아래 백엔드와 프런트엔드 명령을 각각 별도 터미널에서 실행한다.

```powershell
# 백엔드 터미널
.\gradlew.bat bootRun --args='--spring.profiles.active=oauth'

# 프런트엔드 터미널
npm.cmd --prefix frontend ci
npm.cmd --prefix frontend run dev
```

프런트엔드는 `/api`, `/oauth2`, `/login/oauth2` 요청을 `BACKEND_URL`로 전달한다. 기본 대상은 `http://127.0.0.1:8080`이다. 로컬 OAuth 콜백은 `http://localhost:3000/login/oauth2/code/{provider}` 형태이며, 앱 주소를 변경하면 `APP_BASE_URL`과 제공자 콘솔의 주소를 함께 수정한다.

| 설정 | 사용 위치와 확인 사항 |
| --- | --- |
| `DB_URL`, `DB_USERNAME`, `DB_PASSWORD` | Spring의 MySQL 연결. 시작 시 Flyway 마이그레이션을 적용하고 Hibernate가 엔티티와 스키마를 검증한다. |
| `SPRING_PROFILES_ACTIVE`, `APP_BASE_URL` | 로그인 모드는 `oauth`. `APP_BASE_URL`은 사용자에게 노출되는 프런트엔드 주소와 일치시킨다. |
| `GOOGLE_CLIENT_ID`, `KAKAO_CLIENT_ID`, `NAVER_CLIENT_ID`와 각각의 `*_CLIENT_SECRET` | Spring의 제공자 등록. 공개 로그인 화면에는 카카오와 네이버 버튼이 있다. 콜백 설정의 전체 목록은 [OAuth 설정](../src/main/resources/application-oauth.properties)을 확인한다. |
| `BACKEND_URL` | Next.js 프록시 목적지. 배포에서 변경했으면 프런트엔드를 다시 빌드하고 프록시 동작을 확인한다. |
| `CONSTRAINTS_URL` | Spring에서 Python 해석기로 접근하는 주소. 기본값은 `http://localhost:8001`, Compose는 `http://constraints:8001`이다. |
| `ANTHROPIC_API_KEY`, `ANTHROPIC_MODEL` | 선택적 Claude 팀 분석 설정. |
| `WEB_PUSH_PUBLIC_KEY`, `WEB_PUSH_PRIVATE_KEY`, `WEB_PUSH_SUBJECT` | 새 일정 푸시의 VAPID 설정. 기존 기기 구독을 유지하려면 배포 간에 같은 키 쌍을 사용한다. |

## 4. 배포와 운영 인계

| 구성 | 인수 시 확인할 곳 |
| --- | --- |
| 프런트엔드 | Vercel의 [공개 서비스](https://teamup-two-ecru.vercel.app/). 프로젝트 소유자, 연결된 브랜치와 배포 커밋, 루트 디렉터리 `frontend`, `BACKEND_URL`을 프로젝트 설정에서 확인한다. |
| Spring API | 저장소의 [fly.toml](../fly.toml)은 Fly.io 앱 `teamup-hrwc-g`, `sin` 리전, 내부 포트 `8080`, [Dockerfile.backend](../Dockerfile.backend)를 지정한다. 이 이미지는 Spring만 실행하므로 자연어 조건을 제공하려면 접근 가능한 조건 해석기 주소가 필요하다. 최소 실행 머신은 0으로 설정돼 있으며, 첫 요청 지연 시 앱 기동 로그를 확인한다. |
| MySQL | [deploy/fly.mysql.toml](../deploy/fly.mysql.toml)은 `teamup-hrwc-g-db`, MySQL 8.4, `teamup_mysql_data` 볼륨을 지정한다. 실제 운영 API의 DB 대상과 볼륨·백업·복구 이력은 콘솔에서 확인한다. DB에는 경기 기록과 첨부 원본, 초대 토큰 원문이 들어갈 수 있다. |
| 통합 백엔드 이미지 | [Dockerfile.backend-combined](../Dockerfile.backend-combined)는 Spring과 Python을 같이 실행할 때 사용할 수 있다. 기본 Fly 설정에는 별도의 Spring 이미지가 지정돼 있다. [통합 이미지·VAPID 안내](combined-backend-deployment.md) |

접근 권한은 GitHub 저장소, Vercel 프로젝트, Fly.io 백엔드·DB 앱과 볼륨, 소셜 제공자 개발자 콘솔, 필요한 경우 Claude 관리 계정 순서로 인계한다. 환경변수 실제 값은 해당 배포 서비스의 시크릿과 팀의 비밀 관리 경로에서 관리한다. 담당자, 권한 부여 상태, 배포 자동화 여부는 저장소만으로 확인할 수 없어 운영 인계 시 확인한다.

배포 전에는 대상 DB와 백업을 확인하고 V15·V16 적용 상태를 확인한다. 배포 후 테스트 모임에서 로그인, 초대 수락, 빠른 팀 편성 확정, 일정 기반 확정, `.xlsm` 등록·다운로드를 순서대로 확인한다. 푸시를 사용하면 실제 휴대폰에서 권한 허용, 수신, 투표 화면 열기까지 점검한다.

| 증상 | 먼저 확인할 곳 |
| --- | --- |
| 로그인 후 시작 화면으로 돌아옴 | 프런트엔드 주소, `APP_BASE_URL`, 제공자 콜백 주소, Next.js의 인증 경로 프록시와 세션 쿠키. |
| 변경 요청이 `403` | 같은 브라우저 세션에서 발급한 최신 CSRF 토큰과 요청 헤더. |
| 기록지 저장이 `415` | 파일 확장자와 헤더가 일치하는지 확인한다. `.xlsm`과 `.xlsx`는 서버에서 ZIP 헤더를 검사한다. 프런트엔드와 백엔드의 배포 커밋도 함께 확인한다. |
| 자연어 조건 해석 또는 푸시 실패 | `CONSTRAINTS_URL` 연결과 해석기 로그, 또는 VAPID 설정과 HTTPS·알림 권한·서비스 워커 등록 상태를 확인한다. |

## 5. 검증과 남은 작업

```powershell
Push-Location frontend
node --test tests/*.test.mjs
npm.cmd run lint
npm.cmd run build
Pop-Location

.\gradlew.bat test --tests 'com.teamup.teamup.controller.MatchControllerTest' --tests 'com.teamup.teamup.model.service.MatchServiceTest'
.\gradlew.bat test
```

- **2026-12-08 기록지 검증** — Chrome 게스트 모드에서 `.xlsm` 등록, 모임 재진입 후 저장 유지, 두 워크시트 미리보기 전환, 원본 다운로드, 4MB 초과 차단을 확인했다. 테스트용 VBA 항목과 한글 파일명이 다운로드에 유지됐다. 기존 경기 컨트롤러·서비스 테스트 22개, 임시 H2 로그인 API 통합 테스트 1개, 프런트엔드 테스트 15개가 통과했다. 임시 통합 테스트 소스는 검증 후 제거했다.
- **백엔드 전체 테스트** — H2로 전환한 실행에서 건수 232개 중 227개 통과, 4개 건너뜀, 1개 실패였다. `ClubInvitationServiceTest`의 `validateParticipants` 검증은 일반 모임원을 거부할 것으로 기대한다. 현재 코드는 가입한 일반 모임원의 빠른 팀 편성을 허용하므로 [API 권한 정책](API.md)과 테스트 기대값을 대조해 정리해야 한다. 로컬 MySQL 기본 설정으로는 연결 자격 증명 때문에 OAuth·컨텍스트 테스트 4개도 실패했다.
- **운영 검증** — 공개 메인 페이지 응답만 확인했다. 운영 배포 커밋, MySQL 마이그레이션 상태, 실제 제공자 로그인, 모바일 설치와 푸시 전달은 인수 후 콘솔과 기기에서 확인한다.
- **API 문서 갱신** — 현재 구현에는 `GET`·`PUT /api/clubs/{clubId}/matches/{matchId}/record-sheet`, `DELETE /api/clubs/{clubId}/members/{memberId}`, `/api/vote-push`가 있다. [API 목록](API.md)과 [OpenAPI](openapi.json)에 빠진 계약을 현행화한다. 예전 [프런트엔드 README](../frontend/README.md)의 종목별 공통 프로필과 나이·메모 조회 제한 설명은 현재 모임별 프로필과 조회 권한을 설명하는 API 문서와 차이가 있다.

MySQL 접속 없이 전체 테스트의 H2 실행을 재현하려면 새 PowerShell 창에서 아래 환경변수를 지정한다. 테스트 후 창을 닫으면 실행용 변수도 정리된다.

```powershell
$env:SPRING_DATASOURCE_URL = 'jdbc:h2:mem:teamup-verification-${random.uuid}'
$env:SPRING_DATASOURCE_USERNAME = 'sa'
$env:SPRING_DATASOURCE_PASSWORD = ''
$env:SPRING_DATASOURCE_DRIVER_CLASS_NAME = 'org.h2.Driver'
$env:SPRING_FLYWAY_ENABLED = 'false'
$env:SPRING_JPA_HIBERNATE_DDL_AUTO = 'create-drop'
.\gradlew.bat test
```

운영 MySQL과 분리된 테스트 DB에서 마이그레이션을 검증한다. `LocalMySqlMigrationTest`는 `-PverifyMysql`을 지정할 때 활성화되며, 루트 `.env`가 가리키는 DB에 Flyway를 실제 적용한다. [MySQL 테스트 안내](API.md#검증-명령)
