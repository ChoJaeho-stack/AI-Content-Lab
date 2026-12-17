-- Fictional portfolio-demo catalog. No real publisher works or cover art are used.
-- This file is mounted only by compose.webtoon-demo.yaml into its isolated MySQL volume.
SET NAMES utf8mb4;
INSERT INTO contents (id, type, title, overview, genre_ids, rating, popularity, ott, poster_url)
VALUES
 (990000000001, 'webtoon', '[가상 웹툰] 달빛 우체국', '달빛이 내리는 밤에만 문을 여는 우체국. 주인공 해온은 도착하지 못한 편지의 주인을 찾아 나선다.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000002, 'webtoon', '[가상 웹툰] 구름섬 탐사대', '하늘 위 구름섬을 조사하는 세 친구가 지도에 없는 생태계와 오래된 비밀을 발견한다.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000003, 'webtoon', '[가상 웹툰] 골목의 마지막 사건', '동네 기록관의 견습생이 낡은 사진 한 장에서 시작된 미스터리를 이웃들과 함께 풀어 간다.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000004, 'webtoon', '[가상 웹툰] 오늘도 작은 정원', '옥상 정원을 가꾸는 사람들이 계절마다 조금씩 서로의 일상을 돌보는 이야기.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000005, 'webtoon', '[가상 웹툰] 유리성의 검', '기억을 잃은 수습 기사가 무너지는 유리 왕국에서 자신의 선택과 책임을 배워 간다.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000006, 'webtoon', '[가상 웹툰] 별을 고치는 수리점', '고장 난 별빛을 수리하는 견습 기술자가 작은 행성들의 소원을 만나며 성장한다.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000007, 'webtoon', '[가상 웹툰] 첫눈의 약속', '매년 첫눈 오는 날 도서관에서 만나기로 한 두 사람이 서로의 꿈을 응원하는 청춘 로맨스.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000008, 'webtoon', '[가상 웹툰] 야간열차 0시', '자정 열차의 새 승무원이 정차역마다 달라지는 수수께끼를 따라 단서를 모은다.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000009, 'webtoon', '[가상 웹툰] 도깨비 식당의 손님들', '문 닫은 시장 골목의 작은 식당에 찾아온 손님들이 따뜻한 한 끼와 새로운 용기를 얻는다.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL),
 (990000000010, 'webtoon', '[가상 웹툰] 종이비행기 연구회', '엉뚱한 발명과 종이비행기 대회를 좋아하는 학생들이 실패를 웃음과 우정으로 바꿔 간다.', JSON_ARRAY(), 0, 0, JSON_ARRAY(), NULL)
ON DUPLICATE KEY UPDATE title=VALUES(title), overview=VALUES(overview), genre_ids=VALUES(genre_ids),
    rating=VALUES(rating), popularity=VALUES(popularity), ott=VALUES(ott), poster_url=VALUES(poster_url);

INSERT INTO content_external_ids (provider_code, external_id, content_type, content_id, source_url)
VALUES
 ('contentlab_demo_fictional', 'demo-01', 'webtoon', 990000000001, NULL),
 ('contentlab_demo_fictional', 'demo-02', 'webtoon', 990000000002, NULL),
 ('contentlab_demo_fictional', 'demo-03', 'webtoon', 990000000003, NULL),
 ('contentlab_demo_fictional', 'demo-04', 'webtoon', 990000000004, NULL),
 ('contentlab_demo_fictional', 'demo-05', 'webtoon', 990000000005, NULL),
 ('contentlab_demo_fictional', 'demo-06', 'webtoon', 990000000006, NULL),
 ('contentlab_demo_fictional', 'demo-07', 'webtoon', 990000000007, NULL),
 ('contentlab_demo_fictional', 'demo-08', 'webtoon', 990000000008, NULL),
 ('contentlab_demo_fictional', 'demo-09', 'webtoon', 990000000009, NULL),
 ('contentlab_demo_fictional', 'demo-10', 'webtoon', 990000000010, NULL)
ON DUPLICATE KEY UPDATE content_id=VALUES(content_id), source_url=VALUES(source_url);

INSERT INTO webtoon_metadata
 (content_id, content_type, service_platform, official_url, authors, genre_tags,
  story_tags, mood_tags, pacing, serial_status, source_provider)
VALUES
 (990000000001, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('AI CONTENT LAB 가상 창작'), JSON_ARRAY('판타지','힐링'), JSON_ARRAY('편지','인연'), JSON_ARRAY('따뜻함','잔잔함'), '느림', 'sample', 'contentlab_demo_fictional'),
 (990000000002, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('AI CONTENT LAB 가상 창작'), JSON_ARRAY('판타지','모험'), JSON_ARRAY('탐험','우정'), JSON_ARRAY('희망','경쾌함'), '빠름', 'sample', 'contentlab_demo_fictional'),
 (990000000003, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('AI CONTENT LAB 가상 창작'), JSON_ARRAY('미스터리','추리'), JSON_ARRAY('수사','비밀'), JSON_ARRAY('긴장감','차분함'), '보통', 'sample', 'contentlab_demo_fictional'),
 (990000000004, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('AI CONTENT LAB 가상 창작'), JSON_ARRAY('일상','힐링'), JSON_ARRAY('정원','이웃'), JSON_ARRAY('따뜻함','평온함'), '느림', 'sample', 'contentlab_demo_fictional'),
 (990000000005, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('AI CONTENT LAB 가상 창작'), JSON_ARRAY('액션','판타지'), JSON_ARRAY('성장','모험'), JSON_ARRAY('긴장감','웅장함'), '빠름', 'sample', 'contentlab_demo_fictional'),
 (990000000006, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('SF','판타지'), JSON_ARRAY('성장','발견'), JSON_ARRAY('기술','소원'), JSON_ARRAY('신비로움','희망'), '보통', 'sample', 'contentlab_demo_fictional'),
 (990000000007, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('로맨스','청춘'), JSON_ARRAY('첫사랑','도전'), JSON_ARRAY('꿈','응원'), JSON_ARRAY('설렘','따뜻함'), '느림', 'sample', 'contentlab_demo_fictional'),
 (990000000008, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('스릴러','미스터리'), JSON_ARRAY('추적','수수께끼'), JSON_ARRAY('단서','야간열차'), JSON_ARRAY('서늘함','긴장감'), '빠름', 'sample', 'contentlab_demo_fictional'),
 (990000000009, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('판타지','일상'), JSON_ARRAY('음식','위로'), JSON_ARRAY('시장','손님'), JSON_ARRAY('포근함','유쾌함'), '보통', 'sample', 'contentlab_demo_fictional'),
 (990000000010, 'webtoon', 'AI CONTENT LAB 가상 시연', NULL, JSON_ARRAY('AI CONTENT LAB 가상 창작'), JSON_ARRAY('학원','코미디'), JSON_ARRAY('우정','도전','발명','대회'), JSON_ARRAY('유쾌함','활기참'), '빠름', 'sample', 'contentlab_demo_fictional')
ON DUPLICATE KEY UPDATE service_platform=VALUES(service_platform), official_url=VALUES(official_url),
    authors=VALUES(authors), genre_tags=VALUES(genre_tags), story_tags=VALUES(story_tags),
    mood_tags=VALUES(mood_tags), pacing=VALUES(pacing), serial_status=VALUES(serial_status),
    source_provider=VALUES(source_provider);
