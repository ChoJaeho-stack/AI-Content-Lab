# CONTENT LAB | 취향 기반 콘텐츠 추천 서비스

영화·TV·웹툰을 검색하고 좋아한 작품, 제외 조건, 찜과 평가를 바탕으로 다음 작품을 추천합니다. Spring Boot가 회원별 데이터 범위를 결정하고, FastAPI가 후보를 걸러 순위와 추천 이유를 만듭니다.

|백엔드 과제|확인한 결과|근거|
|---|---|---|
|캐시 만료 직후 같은 작품에 요청이 몰리는 문제|동시 10명 한 묶음의 SELECT **20회 → 2회**. 세 회차 모두 동일|[Redis 동시 요청 실험](docs/evidence.md)|
|불필요한 추천 후보 로딩|웹툰 추천 p95 **3,826.79 → 2,314.63ms**. 같은 조건에서 39.51% 감소|[추천 경로 분석](docs/evidence.md)|
|메인 목록의 본문 조회와 건수 조회|요청당 SELECT **2회 → 1회**. 실행 순서를 바꾼 두 번째 실험에서 p95 56.41% 감소|[SQL과 실행 계획](docs/evidence.md)|
|사용자는 정상 응답을 받지만 Redis가 중단된 상황|장애 중 180건에서 DB 대체 조회 16회, 복구 후 192건에서 0회|[Grafana 장애 관측](docs/evidence.md)|

**공개용 샘플은 합성 작품 48건**입니다. 위 성능 지표는 과거 별도 개발 카탈로그 1,260건을 사용한 로컬 실험 결과입니다. [데이터 출처 및 검증 범위](docs/evidence.md)를 먼저 확인해 주세요. 캐시 만료 직후 p95는 오히려 늘었습니다. [성능 비교](#성능-비교)에서 개선과 악화를 함께 확인할 수 있습니다.

[최종 검증 기록](docs/evidence.md) · [Docker 실행](#docker-실행) · [배포 설계](docs/evidence.md) · [측정값 재계산 코드](scripts/verify_portfolio_metrics.py)

## 사용자 화면

|PC에서 웹툰 탐색|모바일 화면|
|---|---|
|![실제 Chrome에서 합성 웹툰 목록을 조회한 화면](docs/quality/screenshots/catalog.png)|![모바일 크기 Chrome에서의 제목 및 장르 검색](docs/quality/screenshots/mobile.png)|

격리된 MySQL에 넣은 가상 작품을 Chrome에서 조회했습니다. 표지는 제목과 장르를 사용하는 웹 화면의 자체 제작 대체 표지입니다.

- **탐색** — 제목 일부, 콘텐츠 유형, OTT, 인기·평점·제목순을 선택합니다. 웹툰은 장르와 연재 상태로도 찾을 수 있습니다.
- **추천** — 좋아하는 작품과 제외 조건을 입력하고 최대 5개 후보와 이유를 확인합니다. 웹툰은 취향 설문과 직접 평가도 반영합니다.
- **회원 기능** — 가입·로그인, 찜 추가와 취소, 평가, 추천 이력 조회·삭제, 로그아웃을 지원합니다. 비회원도 웹툰 추천을 요청할 수 있습니다.

## 요청 흐름과 기술 선택

```mermaid
flowchart LR
    Browser[브라우저] -->|같은 출처| Web[Spring Boot]
    Web -->|공개 조회| Cache[CatalogCache]
    Cache -->|JSON과 TTL| Redis[(Redis)]
    Cache -->|미스 또는 읽기 실패| Catalog[ContentService]
    Catalog --> DB[(MySQL)]
    Web -->|JWT로 회원 범위 결정| Member[회원 데이터와 추천 이력]
    Member --> DB
    Web -->|후보 조건과 취향 전달| AI[FastAPI]
    AI -->|카탈로그 읽기| DB
    AI -. 선택 모드 .-> Gemini[Gemini]
    Prom[Prometheus] -->|로컬 관측 프로필| Web
    Grafana[Grafana] --> Prom
```

|기술|맡긴 역할과 선택 이유|
|---|---|
|Java 21 · Spring Boot 4.1.2 · Spring Security|공개 API와 인증 경계를 한 곳에서 관리하고 JWT의 회원 ID로 데이터 접근 범위를 고정합니다.|
|Spring Data JPA · JdbcTemplate · MySQL 8.4|일반 조회는 JPA를 사용합니다. 첫 페이지처럼 실행 계획이 중요한 경로는 SQL을 직접 제어합니다.|
|Python · FastAPI|추천 후보 필터와 점수 계산을 HTTP 경계 안에 두어 Python 테스트로 검증합니다. 서비스 간 요청에 연결·읽기 제한을 둡니다.|
|Redis · Jackson|반복되는 공개 응답을 JSON으로 보관합니다. 회원 데이터는 공유 캐시에서 제외합니다.|
|Actuator · Micrometer · Prometheus · Grafana|HTTP 지연과 DB 연결 상태를 캐시 미스·장애·병합 횟수와 같은 시간축에서 비교합니다.|
|Docker Compose|실제 회원 데이터에 접근하지 않고 서비스 네 개와 합성 카탈로그를 새 프로젝트로 실행합니다.|

### 회원 추천 한 건의 처리 과정

1. [ContentController](contentlab/src/main/java/com/example/contentlab/ContentController.java)가 검증된 JWT에서 회원 ID를 읽습니다. [ContentService](contentlab/src/main/java/com/example/contentlab/service/ContentService.java)는 해당 회원의 찜, 선호 장르와 최근 이력을 조회합니다.
2. [FastAPI](ai_server.py)는 유형, 이미 입력한 작품, 제외 조건으로 후보를 거릅니다. 영화·TV는 취향, 장르와 평점 등을 평가하고 찜·선호 신호에 가점을 주며 최근 추천작에는 감점을 적용합니다.
3. [웹툰 점수 계산](webtoon_personalization.py)은 장르, 스토리, 분위기, 전개 속도별 일치 근거를 계산합니다. 확인할 근거가 없는 점수는 화면에서 미산정으로 표시합니다.
4. 로컬 모드는 자체 점수로 추천합니다. 선택적인 Gemini 모드는 반환된 후보를 카탈로그와 대조합니다. Spring은 응답 형식을 검사한 뒤 회원 이력을 저장합니다. 이번 Docker 검증은 외부 모델을 호출하지 않았습니다.

유사 콘텐츠 조회는 개인 추천과 별도의 경로입니다. 장르 유사도 50점, 유형 20점, 평점 20점, 인기도 10점을 사용하고 최대 6개 후보를 우선순위 큐에 유지합니다. 영화와 TV는 다른 유형도 후보가 됩니다. 같은 유형만 허용하는 웹툰에서만 필터를 DB로 옮겼습니다.

## 데이터 모델

[기본 스키마](db/bootstrap/001_base_schema.sql), [웹툰·취향](db/migrations/V20261119_01__webtoon_catalog_and_taste.sql), [평가·토큰 폐기](db/migrations/V20261122_02__member_ratings_and_token_revocation.sql)에 정의된 주요 키 중심의 ERD입니다. 실선은 실제 외래 키, 점선은 애플리케이션에서 연결하는 관계입니다.

```mermaid
erDiagram
    members ||--o{ favorites : owns
    contents ||..o{ favorites : referenced
    members ||..o{ recommendation_history : receives
    contents ||--o{ content_external_ids : maps
    contents ||--o| webtoon_metadata : describes
    members ||--o| member_taste_surveys : answers
    members ||--o| member_taste_profiles : has
    members ||--o{ member_content_feedback : evaluates
    contents ||--o{ member_content_feedback : receives
    members ||--o{ member_content_ratings : rates
    contents ||--o{ member_content_ratings : receives
    members {
        bigint id PK
        varchar email UK
        varchar nickname
    }
    contents {
        bigint id PK
        varchar type PK
        varchar title
        json genre_ids
        boolean is_excluded
    }
    favorites {
        bigint member_id PK,FK
        bigint content_id PK
        varchar content_type PK
    }
    recommendation_history {
        bigint id PK
        bigint member_id
        json result
    }
    content_external_ids {
        varchar provider_code PK
        varchar external_id PK
        bigint content_id FK
        varchar content_type FK
    }
    webtoon_metadata {
        bigint content_id PK,FK
        varchar content_type PK,FK
        varchar source_provider
        varchar service_platform
    }
    member_taste_surveys {
        bigint member_id PK,FK
        json survey
    }
    member_taste_profiles {
        bigint member_id PK,FK
        json profile
        int revision
    }
    member_content_feedback {
        bigint member_id PK,FK
        bigint content_id PK,FK
        varchar content_type PK,FK
        tinyint rating
    }
    member_content_ratings {
        bigint member_id PK,FK
        bigint content_id PK,FK
        varchar content_type PK,FK
        tinyint rating
    }
    revoked_auth_tokens {
        char token_hash PK
        datetime expires_at
    }
```

숫자 ID가 같은 영화와 TV를 구분하기 위해 콘텐츠의 기본 키는 `(id, type)`입니다. 공급자 ID는 별도 테이블에 둡니다. 웹툰 취향 평가와 일반 별점은 서로 다른 테이블에 저장합니다.

## 주요 API

|메서드와 경로|인증|용도|
|---|---|---|
|GET `/api/contents/search`|공개|keyword, type, ott, sort, page, size 조건의 페이지 조회. 일반 목록은 0부터 시작|
|GET `/api/webtoons`|공개|웹툰 검색. 전용 목록은 1부터 시작|
|GET `/api/contents/{type}/{id}`|공개|작품 상세|
|GET `/api/contents/{type}/{id}/similar`|공개|유사 작품 최대 6건|
|POST `/api/auth/register`, `/api/auth/login`, `/api/auth/logout`|인증 절차|가입, 인증 쿠키 발급, 세션 종료와 토큰 폐기|
|POST `/api/recommend`|회원|현재 취향과 회원 기록을 반영한 추천|
|POST `/api/webtoons/recommend`|공개|비회원 웹툰 추천|
|GET `/api/favorites`, POST·DELETE `/api/favorites/{type}/{id}`|회원|찜 조회·추가·취소|
|GET `/api/history`, DELETE `/api/history/{id}`|회원|본인 이력만 조회·삭제|
|PUT `/api/me/taste/survey`, `/api/me/taste/evaluations`|회원|설문과 평가 반영|

## 성능 비교

Windows, Celeron 6305, RAM 12GB, 로컬 MySQL, 영화 591건·TV 603건·웹툰 66건에서 측정했습니다. 아래는 **동시 사용자 10명**의 HTTP p95입니다. 각 행은 같은 실험 안에서만 비교했습니다. 워밍업 후 3회 반복한 요청을 모아 올림 순위로 집계했고 변화율은 반올림 전 값으로 계산했습니다.

|비교 대상|전 → 후 (ms)|지연 변화|한쪽 표본|
|---|---:|---:|---:|
|[웹툰 추천](docs/evidence.md)|3,826.79 → 2,314.63|−39.51%|120건|
|[웹툰 유사 조회](docs/evidence.md)|344.54 → 241.26|−29.98%|120건|
|TV 유사 조회|530.14 → 553.16|+4.34%|120건|
|[메인 목록 SQL 1차](docs/evidence.md)|2,921.57 → 370.08|−87.33%|120건|
|메인 목록 SQL 2차 · 실행 순서 반전|427.23 → 186.21|−56.41%|120건|
|[캐시 꺼짐 → 적중 상태의 TV 유사 조회](docs/evidence.md)|523.82 → 91.37|−82.56%|60건|
|캐시 만료 직후 TV 유사 조회 · 병합 전후|607.26 → 702.93|+15.75%|30건|
|반복 검색과 여러 검색어가 섞인 요청|112.09 → 144.44|+28.86%|60건|

[1단계](docs/evidence.md)에서 웹툰 추천 40건 중 24건이 타임아웃되면서 측정을 중지했습니다. 2단계에서는 변경 전후 모두 같은 오류가 재현되지 않았습니다. **타임아웃 재발 방지 효과는 확인하지 못했습니다.**

### 어떤 변경을 채택했나

- **검색** — 인기순 첫 페이지에서 `COUNT(*) OVER()`로 전체 건수를 구하고 페이지에 들어갈 키만 본문과 조인했습니다. 필터·정렬·뒷페이지는 기존 경로를 유지합니다. 부분 문자열 검색의 전체 스캔 가능성은 남아 있습니다.
- **유사 조회** — 5필드 투영 후 상위 결과를 다시 조회하는 안은 추가 왕복 비용이 컸습니다. SQL 한 번으로 합친 실험에서도 p95가 악화돼 채택하지 않았습니다.
- **Cache Stampede** — [CatalogCache](contentlab/src/main/java/com/example/contentlab/service/CatalogCache.java)가 동일 키의 진행 중인 작업을 CompletableFuture로 공유합니다. 대표 요청만 Redis와 DB에 접근하고 예외가 나도 finally에서 작업을 제거합니다. 10명당 SELECT는 20회에서 2회로 줄었지만 대표 요청의 지연을 대기자도 함께 겪습니다. 여러 JVM 사이의 중복은 남습니다.
- **검색어 캐시** — 등록 검색어의 반복 요청에서도 p95가 351.70 → 563.95ms로 악화됐습니다. 기본 허용 목록을 비워 두고 캐시를 켰을 때 필터 없는 메인 첫 페이지에 적용합니다. 기본 목록 60초, 상세 300초, 유사 조회 120초입니다.

## 모니터링과 복구

![전용 Redis 중단과 재기동을 관측한 Grafana 화면](docs/monitoring/screenshots/04-recovery.png)

Redis를 중지했을 때 HTTP 응답이 모두 정상이라 오류율만으로 장애를 알아채기 어려웠습니다. Micrometer에서 적중·미스·병합·DB 대체 조회를 별도로 세고, 재기동 후 32.02초에 키 재생성을 확인했습니다. 로컬 검증 1회의 관측값입니다. 검색어, 토큰, 회원 ID를 지표 라벨로 쓰지 않습니다.

[관측 화면과 설정](docs/evidence.md) · [배포 범위](docs/evidence.md)

## Docker 실행

### 합성 데이터로 기능 검증

Windows Docker Desktop의 Linux 컨테이너, Python 3.14, Node.js 22 이상과 Chrome을 사용했습니다. 실행 프로세스의 환경변수 또는 Git에서 제외한 프로젝트 루트의 로컬 .env에 본인의 테스트용 Base64 형식의 32바이트 이상 JWT 서명 키를 `JWT_SECRET`으로 설정합니다. 운영 서명 키와 분리하고 파일은 공개하지 않습니다.

```powershell
python -m pip install python-dotenv
docker --context desktop-linux build -f contentlab/Dockerfile -t lab-public9-web:final contentlab
docker --context desktop-linux build -f Dockerfile.ai -t lab-public9-ai:final .
docker --context desktop-linux pull mysql:8.4
docker --context desktop-linux pull redis:8-alpine
python scripts/verify_quality.py
```

[검증 도구](scripts/verify_quality.py)는 루프백 18087과 새 프로젝트를 사용합니다. 합성 작품 48건으로 두 Chrome 세션을 실행하며 API와 SQL 결과를 비교합니다. 테스트 종료 시 컨테이너는 정리하고 전용 MySQL 볼륨은 유지합니다. 실행 시 README의 게스트 화면 PNG가 갱신됩니다. 유료 모델을 호출하지 않습니다.

### 화면을 직접 열어 보기

저장소 밖에 [환경변수 템플릿](deployment/production.env.example)을 복사해 두 이미지 참조와 전용 비밀값을 채웁니다. 위에서 빌드한 lab-public9-web:final과 lab-public9-ai:final을 사용합니다. LAB_DB_PASSWORD와 LAB_ROOT_PASSWORD는 서로 다른 로컬 전용 값으로, LAB_JWT_SECRET은 본인의 테스트용 Base64 서명 키로 설정합니다. LAB_PORT는 18087입니다. 이 파일은 저장소에 포함하지 않습니다. 아래 예시의 프로젝트명은 **처음 쓰는 이름**으로 지정합니다. 기존 DB에 QA 파일을 적용하지 않습니다.

```powershell
$project = "lab-demo-" + [guid]::NewGuid().ToString("N")
$stack = @("compose","--env-file","../release.env","-p",$project,"-f","compose.production.yaml","-f","compose.production-qa.yaml","-f","compose.quality.yaml")
docker @stack up -d --no-build --wait --wait-timeout 480
# http://127.0.0.1:18087 에서 확인 후 종료
docker @stack down
```

QA의 HTTP 쿠키 예외와 합성 데이터는 로컬 전용입니다. 새 프로젝트를 만들 때마다 테스트 볼륨이 남습니다. 서비스 경계는 [별도 가이드](docs/evidence.md)에 정리했습니다.


## 검증과 한계

2026-12-17 공개 후보에서 두 Docker 이미지를 빌드하고 MySQL·Redis·Spring Boot·FastAPI의 정상 상태를 확인했습니다. 서로 다른 Chrome 프로필에서 두 번 검증한 뒤 테스트 회원 2명, 찜 0건, 추천 이력 6건을 SQL로 확인했습니다. Python 테스트 54건도 통과했습니다. 실제 유료 모델의 응답 품질과 AWS 배포는 검증 범위에서 제외했습니다.

수동 실행 예시의 환경 파일은 프로젝트 바로 위 폴더에 release.env라는 이름으로 둡니다. 개인 설정이나 실행 결과를 공개 파일에 추가하지 마세요.
