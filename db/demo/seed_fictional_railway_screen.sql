-- Original fictional examples for the Railway demo. No third-party art or metadata.
SET NAMES utf8mb4;
START TRANSACTION;
INSERT INTO contents (id, type, title, overview, genre_ids, rating, popularity, ott, poster_url) VALUES
 (991000000001, 'movie', '[가상 영화] 별빛 우체부', '우주를 항해하는 우체부와 고장 난 로봇의 SF 모험. 먼 행성에서 두 친구가 마지막 편지의 주인을 찾는다.', JSON_ARRAY(878,12), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000002, 'movie', '[가상 영화] 금요일의 달 정거장', '달 정거장에 갇힌 친구들이 오래된 우주선을 수리하는 SF 모험.', JSON_ARRAY(878,12), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000003, 'movie', '[가상 영화] 푸른 혜성 지도', '어린 조종사와 탐사 로봇이 혜성에 숨겨진 도시의 지도를 찾는 우주 SF 모험.', JSON_ARRAY(878,12), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000004, 'movie', '[가상 영화] 유리 행성의 도서관', '이동 도서관을 지키는 탐험대가 외딴 행성에서 서로를 믿는 법을 배우는 SF 모험.', JSON_ARRAY(878,12), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000005, 'movie', '[가상 영화] 새벽 궤도', '궤도 엘리베이터를 타고 첫 탐사에 나선 남매의 우주 SF 모험.', JSON_ARRAY(878,12), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000006, 'movie', '[가상 영화] 종이별 구조대', '우주 구조대가 종이별을 신호로 보내는 미지의 행성을 방문하는 가족 SF 모험.', JSON_ARRAY(878,12,10751), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000101, 'tv', '[가상 드라마] 골목의 작은 서점', '동네 서점을 이어받은 자매가 주민들과 새 출발을 준비하는 가족 일상 드라마.', JSON_ARRAY(18,10751), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000102, 'tv', '[가상 드라마] 일요일의 두 식탁', '오랫동안 떨어져 살았던 가족이 함께 저녁을 만들며 가까워지는 일상 드라마.', JSON_ARRAY(18,10751), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000103, 'tv', '[가상 드라마] 우리 집 수리 일기', '낡은 집을 하나씩 고치는 가족의 일상과 세대 간 화해를 그린 드라마.', JSON_ARRAY(18,10751), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000104, 'tv', '[가상 드라마] 정류장 옆 사진관', '폐업을 앞둔 가족 사진관에 단골들이 찾아와 잊었던 일상을 돌아보는 드라마.', JSON_ARRAY(18,10751), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000105, 'tv', '[가상 드라마] 모과나무 아래의 약속', '고향 집에 돌아온 삼남매가 부모의 정원을 가꾸며 가족의 기억을 나누는 일상 드라마.', JSON_ARRAY(18,10751), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000106, 'tv', '[가상 드라마] 저녁 기차를 기다리며', '가족과 오랜 친구들이 작은 간이역에서 다시 만나는 따뜻한 일상 드라마.', JSON_ARRAY(18,10751), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000201, 'tv', '[가상 예능] 시장 한 바퀴', '출연진이 지역 시장을 여행하며 제한 시간 안에 식재료를 골라 요리 미션을 수행하는 리얼리티 예능.', JSON_ARRAY(10764,35), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000202, 'tv', '[가상 예능] 세 가지 재료의 저녁', '팀마다 세 가지 재료로 저녁을 완성하는 요리 미션 리얼리티 예능.', JSON_ARRAY(10764,35), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000203, 'tv', '[가상 예능] 골목 지도 챌린지', '출연진이 낯선 동네를 여행하며 가게마다 단서를 찾고 요리 미션을 해결하는 리얼리티 예능.', JSON_ARRAY(10764,35), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000204, 'tv', '[가상 예능] 이동식 주방의 주말', '이동식 주방으로 마을을 여행하며 주민에게 한 끼를 대접하는 요리 미션 리얼리티 예능.', JSON_ARRAY(10764,35), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000205, 'tv', '[가상 예능] 비 오는 날의 간식 대결', '우천으로 여행 계획이 바뀐 출연진이 즉석에서 요리 미션을 펼치는 리얼리티 예능.', JSON_ARRAY(10764,35), NULL, NULL, JSON_ARRAY(), NULL),
 (991000000206, 'tv', '[가상 예능] 한 끼로 만나는 섬', '출연진이 섬을 여행하고 현지 식재료로 요리 미션을 해결하는 리얼리티 예능.', JSON_ARRAY(10764,35), NULL, NULL, JSON_ARRAY(), NULL);
COMMIT;
