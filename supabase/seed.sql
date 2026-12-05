-- 공용 책 목록 시드입니다. schema.sql을 실행한 뒤 실행합니다.
-- 예스24의 실제 응답으로 만든 값입니다(npm run seed:build로 다시 만들 수 있음).
-- 38권 가운데 4권은 예스24에 책등 사진이 없는 책입니다.
-- 이미 있는 책(같은 상품번호)은 건너뛰므로 여러 번 실행해도 안전합니다.
-- 예시 회원과 그들의 책장·감상평은 SQL이 아니라 서버의 npm run demo:seed 명령으로 만듭니다
-- (회원 계정은 Supabase Auth를 거쳐 만들어야 하기 때문입니다).
begin;
insert into public.books(yes24_goods_no, title, author, publisher, published_on, page_count, width_mm, height_mm,
  thickness_mm, cover_url, spine_url, has_spine, spine_width_px, spine_height_px, color) values
(13137546, '소년이 온다', '한강 저', '창비', '2014-05-19', 216, 153, 224, 20, 'https://image.yes24.com/goods/13137546/XL', 'https://image.yes24.com/goods/13137546/SIDE/XL', true, 108, 1200, '#090604'),
(103495056, '작별하지 않는다', '한강 저', '문학동네', '2021-09-09', 332, 138, 201, 20, 'https://image.yes24.com/goods/103495056/XL', 'https://image.yes24.com/goods/103495056/SIDE/XL', true, 104, 1200, '#ffffff'),
(108422348, '채식주의자', '한강 저', '창비', '2022-03-28', 276, 128, 194, 20, 'https://image.yes24.com/goods/108422348/XL', 'https://image.yes24.com/goods/108422348/SIDE/XL', true, 127, 1200, '#4c74b5'),
(8759796, '모순', '양귀자 저', '쓰다', '2013-04-01', 308, 128, 188, 30, 'https://image.yes24.com/goods/8759796/XL', 'https://image.yes24.com/goods/8759796/SIDE/XL', true, 103, 1200, '#d8d5e4'),
(99308021, '불편한 편의점', '김호연 저', '나무옆의자', '2021-04-20', 268, 135, 200, 20, 'https://image.yes24.com/goods/99308021/XL', 'https://image.yes24.com/goods/99308021/SIDE/XL', true, 96, 1200, '#f9ebca'),
(119700269, '아몬드 (청소년판)', '손원평 저', '다즐링', '2023-07-14', 308, 145, 225, 15, 'https://image.yes24.com/goods/119700269/XL', 'https://image.yes24.com/goods/119700269/SIDE/XL', true, 80, 1200, '#ffffff'),
(176787, '데미안', '헤르만 헤세 저/ 전영애 역', '민음사', '2000-12-20', 239, 132, 225, 20, 'https://image.yes24.com/goods/176787/XL', 'https://image.yes24.com/goods/176787/SIDE/XL', true, 58, 1200, '#ffffff'),
(2312211, '코스모스', '칼 에드워드 세이건 저/ 홍승수 역', '사이언스북스', '2006-12-20', 719, 153, 224, 40, 'https://image.yes24.com/goods/2312211/XL', 'https://image.yes24.com/goods/2312211/SIDE/XL', true, 222, 1200, '#020202'),
(23030284, '사피엔스', '유발 하라리 저/ 조현욱 역/ 이태수 감수', '김영사', '2015-11-23', 636, 152, 215, 35, 'https://image.yes24.com/goods/23030284/XL', 'https://image.yes24.com/goods/23030284/SIDE/XL', true, 166, 1200, '#fffffd'),
(22431294, '어린 왕자', '앙투안 드 생텍쥐페리 저/ 황현산 역', '열린책들', '2015-10-20', 136, 160, 220, 20, 'https://image.yes24.com/goods/22431294/XL', 'https://image.yes24.com/goods/22431294/SIDE/XL', true, 85, 1200, '#fafafc'),
(123400303, '이처럼 사소한 것들', '클레어 키건 저/ 홍한별 역', '다산책방', '2023-11-27', 132, 132, 192, 20, 'https://image.yes24.com/goods/123400303/XL', 'https://image.yes24.com/goods/123400303/SIDE/XL', true, 90, 1200, '#fefffe'),
(118578901, '구의 증명', '최진영 저', '은행나무', '2023-04-26', 192, 128, 188, 20, 'https://image.yes24.com/goods/118578901/XL', 'https://image.yes24.com/goods/118578901/SIDE/XL', true, 76, 1200, '#89cdb0'),
(15718330, '스토너', '존 윌리엄스 저/ 김승욱 역', '알에이치코리아(RHK)', '2015-01-02', 396, 140, 209, 20, 'https://image.yes24.com/goods/15718330/XL', 'https://image.yes24.com/goods/15718330/SIDE/XL', true, 110, 1200, '#fefefd'),
(257435, '싯다르타', '헤르만 헤세 저/ 박병덕 역', '민음사', '2002-01-31', 240, 148, 210, 20, 'https://image.yes24.com/goods/257435/XL', 'https://image.yes24.com/goods/257435/SIDE/XL', true, 65, 1200, '#ffffff'),
(372300, '1984', '조지 오웰 저/ 정회성 역', '민음사', '2003-06-16', 444, 132, 225, 30, 'https://image.yes24.com/goods/372300/XL', 'https://image.yes24.com/goods/372300/SIDE/XL', true, 110, 1200, '#ffffff'),
(192468942, '달러구트 꿈 백화점 0', '이미예 저', '팩토리나인', '2026-07-01', 300, 140, 200, 18, 'https://image.yes24.com/goods/192468942/XL', 'https://image.yes24.com/goods/192468942/SIDE/XL', true, 109, 1200, '#007757'),
(116586303, '급류', '정대건 저', '민음사', '2022-12-22', 300, 128, 188, 20, 'https://image.yes24.com/goods/116586303/XL', 'https://image.yes24.com/goods/116586303/SIDE/XL', true, 135, 1200, '#ffffff'),
(118755085, '총 균 쇠', '재레드 다이아몬드 저/ 강주헌 역', '김영사', '2023-05-10', 784, 152, 215, 40, 'https://image.yes24.com/goods/118755085/XL', 'https://image.yes24.com/goods/118755085/SIDE/XL', true, 198, 1200, '#fefefe'),
(195804435, '이기적 유전자 The Selfish Gene : 50주년 기념판', '리처드 도킨스 저/ 이한음 역', '을유문화사', '2026-09-15', 632, 145, 210, 31, 'https://image.yes24.com/goods/195804435/XL', 'https://image.yes24.com/goods/195804435/SIDE/XL', true, 171, 1200, '#016783'),
(3657268, '참을 수 없는 존재의 가벼움', '밀란 쿤데라 저/ 이재룡 역', '민음사', '2009-12-24', 485, 132, 224, 30, 'https://image.yes24.com/goods/3657268/XL', 'https://image.yes24.com/goods/3657268/SIDE/XL', true, 132, 1200, '#018844'),
(44499829, '노르웨이의 숲', '무라카미 하루키 저/ 양억관 역', '민음사', '2017-08-07', 572, 127, 188, 35, 'https://image.yes24.com/goods/44499829/XL', 'https://image.yes24.com/goods/44499829/SIDE/XL', true, 220, 1200, '#ffffff'),
(204300, '호밀밭의 파수꾼', '제롬 데이비드 샐린저 저/ 정영목 역', '민음사', '2023-01-17', 320, 133, 225, 30, 'https://image.yes24.com/goods/204300/XL', 'https://image.yes24.com/goods/204300/SIDE/XL', true, 85, 1200, '#fbf9fa'),
(17359, '변신 시골의사', '프란츠 카프카 저/ 전영애 역', '민음사', '1998-08-31', 288, 132, 225, 20, 'https://image.yes24.com/goods/17359/XL', 'https://image.yes24.com/goods/17359/SIDE/XL', true, 68, 1200, '#ffffff'),
(102687133, '밝은 밤', '최은영 저', '문학동네', '2021-07-27', 344, 145, 210, 21, 'https://image.yes24.com/goods/102687133/XL', 'https://image.yes24.com/goods/102687133/SIDE/XL', true, 114, 1200, '#87bfe6'),
(29288225, '쇼코의 미소', '최은영 저', '문학동네', '2016-07-04', 296, 145, 210, 20, 'https://image.yes24.com/goods/29288225/XL', 'https://image.yes24.com/goods/29288225/SIDE/XL', true, 89, 1200, '#fdfdfc'),
(103026125, '지구 끝의 온실', '김초엽 저', '자이언트북스', '2021-08-18', 392, 130, 187, 20, 'https://image.yes24.com/goods/103026125/XL', 'https://image.yes24.com/goods/103026125/SIDE/XL', true, 117, 1200, '#e8bbb6'),
(74261416, '우리가 빛의 속도로 갈 수 없다면', '김초엽 저', '허블', '2019-06-24', 344, 130, 198, 30, 'https://image.yes24.com/goods/74261416/XL', 'https://image.yes24.com/goods/74261416/SIDE/XL', true, 146, 1200, '#beb2d4'),
(91766653, '천 개의 파랑', '천선란 저', '허블', '2020-08-19', 376, 130, 198, 25, 'https://image.yes24.com/goods/91766653/XL', 'https://image.yes24.com/goods/91766653/SIDE/XL', true, 142, 1200, '#0f5dab'),
(103102524, '피프티 피플', '정세랑 저', '창비', '2021-08-20', 488, 128, 188, 21, 'https://image.yes24.com/goods/103102524/XL', 'https://image.yes24.com/goods/103102524/SIDE/XL', true, 129, 1200, '#e5d2fa'),
(125905365, '여행의 이유', '김영하 저', '복복서가', '2024-04-17', 260, 128, 188, 20, 'https://image.yes24.com/goods/125905365/XL', 'https://image.yes24.com/goods/125905365/SIDE/XL', true, 121, 1200, '#018d66'),
(72263497, '아무튼, 술', '김혼비 저', '제철소', '2019-05-07', 172, 110, 178, 20, 'https://image.yes24.com/goods/72263497/XL', 'https://image.yes24.com/goods/72263497/SIDE/XL', true, 81, 1200, '#fdfaf6'),
(30555650, '숨결이 바람 될 때', '폴 칼라니티 저/ 이종인 역', '흐름출판', '2016-08-19', 284, 128, 188, 22, 'https://image.yes24.com/goods/30555650/XL', 'https://image.yes24.com/goods/30555650/SIDE/XL', true, 122, 1200, '#fefefe'),
(126181478, '침묵의 봄', '레이첼 카슨 저/ 김은령 역/ 홍욱희 감수', '에코리브르', '2024-04-30', 504, 148, 215, 25, 'https://image.yes24.com/goods/126181478/XL', 'https://image.yes24.com/goods/126181478/SIDE/XL', true, 132, 1200, '#213f1a'),
(1943891, '자기만의 방·3기니', '버지니아 울프 저/ 이미애 역', '민음사', '2006-01-10', 492, 132, 224, 30, 'https://image.yes24.com/goods/1943891/XL', 'https://image.yes24.com/goods/1943891/SIDE/XL', true, 115, 1200, '#ffffff'),
(136354860, '채식주의자 (큰글자도서)', '한강 저', '창비', '2024-11-01', 276, 159, 246, 20, 'https://image.yes24.com/goods/136354860/XL', '', false, null, null, '#6a96ca'),
(66987540, '무민은 채식주의자', '구병모, 권지예, 김봄, 김서령, 김연희 저 외 11명', '걷는사람', '2018-11-15', 210, 112, 185, 20, 'https://image.yes24.com/goods/66987540/XL', '', false, null, null, '#e8b931'),
(104208239, '돼지를 키운 채식주의자 (큰글자도서)', '이동호 저', '창비', '2021-09-15', 192, 210, 297, 20, 'https://image.yes24.com/goods/104208239/XL', '', false, null, null, '#4aa848'),
(109343921, '불완전 채식주의자', '정진아 저', '허밍버드', '2022-05-12', 240, 128, 188, 16, 'https://image.yes24.com/goods/109343921/XL', '', false, null, null, '#ceebf5')
on conflict (yes24_goods_no) do nothing;
commit;
