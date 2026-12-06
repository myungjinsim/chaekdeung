// 디자인 값은 이 파일 한 곳에만 둡니다. 화면과 부품은 여기서 만든 CSS 변수(GlobalStyles.jsx)와 값만 씁니다.
// 방향: 책등이 화면의 주인공. 흰 카드·둥근 모서리·그림자 장식 없이, 선과 글자로만 짜는 편집 디자인.
// 이 밖의 색은 책등·표지 사진과 책의 대표색에서만 나옵니다.
export const theme = {
  color: {
    bg: "#EFECE5",
    ink: "#111111",
    muted: "#6F6B63",
    accent: "#DA4627", // 겹치는 책의 점과 숫자, 입력 커서에만
    hairline: "rgba(17, 17, 17, 0.14)", // 목록 사이의 가는 줄
    plate: "#E2DFD7", // 안 읽은 책(읽을 책)의 무채색 책등
    plateReading: "#D8CBAE", // 읽는 중인 책의 연한 모래색 책등(선·글자·크기는 무채색 판과 같음)
    plateLine: "rgba(17, 17, 17, 0.1)",
    plateInk: "#2B2A27",
    drawer: "#F6F4EE", // 오른쪽에서 나오는 창
    veil: "rgba(17, 17, 17, 0.35)", // 창 뒤를 가리는 막
  },
  font: {
    title: '"RIDIBatang", "AppleMyungjo", "Nanum Myeongjo", "Batang", serif',
    spine: '"Bookk Gothic", "Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", sans-serif',
    ui: '"Noto Sans KR", "Apple SD Gothic Neo", "Malgun Gothic", system-ui, sans-serif',
  },
  size: {
    logo: 25,
    title: 56, // 책장 이름·화면 제목(이보다 키우지 않습니다)
    titleMobile: 34,
    heading: 34, // 뽑은 책 제목, 옆 창 제목
    stat: 38, // 통계 숫자
    subhead: 24, // 팔로우한 책장의 책장 이름
    quote: 16.5,
    body: 15,
    text: 14,
    small: 13,
    label: 12,
    hint: 11, // 휴대폰 첫 화면의 "위로 올리면 다음 책장"
  },
  // 옮겨 적은 문장(인용문)의 글자 크기와 줄 높이, 입력 칸의 치수
  quote: {
    book: { size: 17, line: 28 }, // 책 상세 오른쪽 열: 이 책에서 모인 문장
    mine: { size: 18, line: 30 }, // 책 상세 가운데 열: 내가 모은 문장
    page: { size: 24, line: 38 }, // 모은 문장 화면
    box: 110, // 문장 입력 상자의 높이
    pageWidth: 56, // 쪽수 칸의 폭
    preview: 5, // 책 상세에서 먼저 보여 주는 문장 수(나머지는 '모두 보기')
    max: 500, // 문장 한 개의 글자 수
  },
  layout: {
    side: 48, // 화면 좌우 여백
    sideMobile: 20,
    header: 68,
    strip: 56, // 선반 선 아래 안내 줄의 높이
    line: 2, // 선반 선의 굵기
    drawer: 520,
    mobile: 640, // 이 폭 이하를 휴대폰 화면으로 봅니다
    tabbar: 64, // 휴대폰 화면 아래에 고정된 글자 탭의 높이
    feedHint: 30, // 휴대폰 첫 화면에서 안내 줄 아래 "위로 올리면 다음 책장"이 놓이는 높이
  },
  shelf: {
    pxPerMm: 2.3, // 책등 높이 = 실제 책 높이(mm) × 이 값
    heightRatio: 0.58, // 가장 큰 책등이 화면 높이에서 차지할 수 있는 몫
    heightRatioMobile: 0.49, // 휴대폰에서는 화면 높이의 절반쯤
    mobileReserve: 420, // 휴대폰에서 책등 말고 필요한 높이(위 메뉴, 책장 이름과 버튼, 안내 줄, 아래 탭)
    detailHeightRatio: 0.55, // 책 상세·책등 제보 화면에서 책 한 권이 차지할 수 있는 몫
    minMm: 178, // 이보다 작은 책도 이 높이로 세웁니다
    maxMm: 225,
    smallScale: 0.455, // 팔로우한 책장의 작은 선반
    gap: 4, // 책등 사이
    minWidth: 26,
    lift: 16, // 뽑을 때 올라오는 높이
    coverGap: 4, // 책등과 표지 사이
    infoGap: 26, // 표지와 정보 열 사이
    infoWidth: 300,
    tail: 30, // 펼친 면과 다음 책 사이
    dot: 7, // 겹치는 책 점
    dotOffset: 10,
    lying: { height: 44, font: 17, shift: 14, min: 250, max: 272 }, // 눕힌 추천 책
    // 순서 바꾸기
    pressMs: 350, // 이만큼 꾹 누르면 책이 집힙니다
    pressSlop: 8, // 그 전에 이만큼(px) 넘게 움직이면 평소 동작
    edge: 72, // 선반 끝에서 이 안쪽으로 끌면 가로로 저절로 넘어갑니다
    edgeSpeed: 16, // 한 프레임에 넘어가는 최대 거리(px)
  },
  // 책장 인증하기: 내 책장을 그림 한 장으로 저장할 때의 치수(그림 폭 1080px 기준)
  share: {
    width: 1080,
    side: 56, // 좌우 여백
    top: 95, // 선반마다 가장 높은 책 위의 여백
    line: 3, // 선반 선의 굵기
    foot: 110, // 마지막 선반 선 아래의 높이
    textOffset: 47, // 선 아래에서 글자 가운데까지(선 아래 32px + 글자 높이의 절반)
    nameSize: 30, // "OO의 책장"
    brandSize: 22, // "책등"
    pageSize: 18, // 여러 장으로 나눴을 때 이름 옆의 쪽 표시("1/2")
    pageGap: 14, // 이름과 쪽 표시 사이
    maxSpine: 520, // 가장 높은 책등의 높이 한도(책이 적을 때 너무 커지지 않게)
    minScale: 0.6, // 한 줄에 다 세운 배율이 이보다 작아지면 선반을 한 줄 더 늘립니다
    maxRows: 5,
    imageWait: 8000, // 책등 사진 한 장을 기다리는 시간(ms). 넘으면 대표색 판으로 그립니다
    keepFile: 30000, // 내려받기를 시작한 뒤 그림을 메모리에 남겨 두는 시간(ms)
  },
  // 휴대폰에서 책을 뽑아 보는 창(화면 아래에서 올라옴)
  sheet: {
    cover: 110, // 표지의 폭
    title: 24, // 책 제목
    maxHeight: 78, // 창이 차지할 수 있는 화면 높이의 몫(%)
    closeBy: 80, // 이만큼(px) 아래로 끌어 내리면 닫힙니다
  },
  motion: {
    lift: 180, // 올라옴(ms)
    open: 450, // 펼침(ms)
    shift: 260, // 순서를 바꿀 때 다른 책이 자리를 내주는 시간(ms)
    ease: "cubic-bezier(0.22, 1, 0.36, 1)",
    hoverDelay: 180, // 스치기만 할 때는 펼치지 않도록 기다리는 시간
    fill: 1100, // 다 읽음으로 바뀔 때 책등이 차오르는 시간
    plate: 600, // 읽을 책 ↔ 읽는 중으로 바뀔 때 판의 색이 바뀌는 시간
    wait: 1600, // 책장을 받는 동안 자리 표시가 한 번 흐려졌다 돌아오는 시간
    searchDelay: 300, // 책장 찾기: 이만큼 더 치지 않으면 찾기 시작합니다
    wakeNotice: 3000, // 이만큼 기다려도 책장이 오지 않으면 "서버를 깨우는 중"이라고 알립니다
  },
};

export default theme;
