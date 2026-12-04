/**
 * 경력 데이터 (경력사항 화면 + 기술 스택 화면에서 함께 사용)
 *
 * 예전에는 DB(백엔드 /main API)에서 불러왔지만, 자주 바뀌지 않는 내용이라
 * 이 파일에 직접 적어 둔다. 내용을 고치려면 이 파일만 수정하면 된다.
 *
 * 구조
 *  CAREER = [
 *    {
 *      company: '회사 이름',
 *      period: '재직 기간',
 *      projects: [
 *        {
 *          name: '프로젝트 이름',
 *          shortName: '짧은 이름',  // (선택) 이름이 길 때 기술 스택 화면 등 좁은 곳에서 대신 보여준다
 *          period: '프로젝트 기간',
 *          link: '사이트 주소 (없으면 빈 문자열)',
 *          overview: ['개요 한 줄', ...],
 *          achievements: [
 *            '성과 한 줄',
 *            { text: '성과 한 줄', details: ['세부 내용', ...] },  // 세부 내용이 있을 때
 *          ],
 *          stack: ['사용 기술', ...],
 *          highlight: { value: '0건', label: '설명' },  // (선택) 대표 성과 - 큰 숫자로 강조된다
 *        },
 *      ],
 *    },
 *  ]
 *
 * ※ 최신 회사·프로젝트가 위에 오도록 적는다.
 */
export const CAREER = [
  {
    company: 'MDS테크',
    period: '2022-05-16 ~ 재직중',
    projects: [
      {
        name: 'MDS테크 홈페이지 리뉴얼',
        period: '2026-04-28 ~ 진행중',
        link: 'https://www.mdstech.co.kr/',
        overview: [
          '회사 공식 홈페이지를 Next.js 16 기반으로 새로 만들고, 게시판·문의·메인 화면을 직접 관리하는 관리자(CMS)까지 함께 구축',
          '화면 개발부터 백엔드 API 연동, 네이버 클라우드(NCP) 인프라와 Docker·Jenkins·Nginx 배포 환경까지 담당',
        ],
        achievements: [
          {
            text: '관리자(CMS) 개발',
            details: [
              '게시판·문의·개발자 문의·메인 카드뉴스·관리자 계정 관리 화면 개발',
              'JWT 로그인 및 리프레시 토큰 자동 재발급 연동',
              'Tiptap 에디터 확장 (이미지 크기·정렬·캡션, 유튜브, 표, 서식 도구 막대)',
              '이미지 업로드 시 미리보기에서 위치·확대를 조정한 뒤 NCP 오브젝트 스토리지에 업로드',
            ],
          },
          {
            text: '인프라 구성 (네이버 클라우드)',
            details: [
              '개발 서버와 운영 서버를 분리해 개발 서버가 멈춰도 홈페이지는 정상 운영되도록 구성 변경',
              'CDN 을 앞에 두어 이미지·JS·폰트는 CDN 에서 바로 응답하고, 나머지 요청만 운영 서버 Nginx 로 전달',
              '운영 서버의 Next.js·백엔드 API 는 서버 안쪽에서만 열고 외부에는 Nginx 만 노출',
              'Cloud DB(MySQL)는 인터넷과 분리된 비공개 구역에 두고 운영·개발 DB 를 분리',
              'ACG(방화벽)로 포트별 접근을 제한해 관리자·개발 사이트·Jenkins 는 사무실에서만 접근',
              '공지 첨부파일·업로드 파일은 Object Storage 에 따로 보관',
            ],
          },
          {
            text: '배포·운영',
            details: [
              'dev 브랜치는 개발 사이트에 자동 반영, main 브랜치는 Jenkins 가 Docker 이미지로 빌드해 Container Registry 에 올리고 운영 서버가 받아 교체',
              '배포 후 CDN 캐시 비우기(Purge)까지 자동으로 처리해 새 화면이 바로 보이도록 구성',
              '두 개의 포트를 번갈아 띄우는 Nginx 무중단 배포 구성',
              'CSP 헤더, 허용 메서드 제한, 관리자 경로 접근 제한, 문의 폼 봇 방지 등 보안 설정',
              '글 저장·삭제 시 사용자 화면 캐시를 바로 비우도록 개선',
            ],
          },
          '다국어(한/영) 사이트 - 영문 검수본 1,308건을 엑셀로 추출·반영하는 스크립트를 만들어 번역 반영 작업 자동화',
          '전 페이지 canonical·공유 미리보기 이미지(og:image) 적용, GA4 연동',
        ],
        stack: ['Next.js', 'React', 'Redux Toolkit', 'Tiptap', 'GSAP', 'Three.js', 'NCP', 'NCP Object Storage', 'NCP CDN', 'Container Registry', 'MySQL', 'Docker', 'Jenkins', 'Nginx'],
        highlight: { value: '무중단 배포', label: '포트를 번갈아 띄우는 Nginx 배포로 운영 중단 없이 반영' },
      },
      {
        name: 'TRACE32',
        period: '2024-03-01 ~ 진행중',
        link: 'https://trace32.com/',
        overview: [
          'MDS테크 솔루션 중 임베디드 관련 사이트로, 교육 신청, AS, QnA, 제품 키 관리 기능을 제공',
        ],
        achievements: [
          '회원가입 및 비밀번호 찾기 등 기본 기능의 에러 수정',
          {
            text: '신규 관리자 페이지 개발 및 기존 페이지 전체 개편 진행',
            details: [
              '기존 수동 등록 방식을 엑셀 업로드 및 다량 수정 기능으로 개선하여 관리 효율 향상',
              '각 영업 사원이 개별 관리하던 제품 라이선스 만료일을 시스템화하여 일괄 관리 가능하도록 개선',
              '펌웨어 다운로드 기능 추가 및 DB 기반 로그 시스템 개발',
            ],
          },
          {
            text: '레거시 사이트 새 서버 이전 (PHP 5 → PHP 8.4)',
            details: [
              'PHP 8 에서 바뀐 문법·비교 연산·빈 값 처리 차이를 전체 화면 점검으로 일괄 대응',
              '호스팅 서버 설정(php.ini)에 의존하던 부분을 코드로 옮겨 서버가 바뀌어도 동일하게 동작하도록 정리',
              '사내 위키(MediaWiki)를 PHP 8.4 + MariaDB 10 환경에서 동작하도록 수정하고 사이트·관리자와 연결',
              '서버 이전과 함께 보안 점검 - 관리자 권한 확인, 입력값 검증, 파일 업로드 보안 강화',
            ],
          },
          '교육 설문·수료증 메일 발송 API, 1:1 문의 메뉴 추가 및 아웃룩 메일 깨짐 수정',
        ],
        stack: ['PHP', 'MySQL', 'MariaDB', 'MediaWiki'],
        highlight: { value: 'PHP 5 → 8.4', label: '레거시 사이트를 새 서버로 이전하며 보안까지 정리' },
      },
      {
        name: '5G 기반 경호 업무를 위한 차세대 무선통신 시스템 개발',
        shortName: '5G 경호 무선통신 시스템',
        period: '2024-02-01 ~ 2026-12-23',
        link: '',
        overview: [
          '정부 과제로 진행한 5G 기반 경호 업무용 차세대 무선통신(무전) 시스템 개발',
          '통합 관리 웹(NMS, 무전기 권한 관리), 지령대(디스패처) 데스크톱 프로그램과 GIS, 녹취·녹화 조회 웹(AMR)까지 웹과 데스크톱을 오가며 개발',
          '이 중 통합 관리 웹 1차 버전(Vue 3), 지령대 GIS, 녹취·녹화 조회 웹은 설계부터 개발까지 혼자 담당',
        ],
        achievements: [
          {
            // 무전기 권한 관리 사이트 = 통합 관리 웹 NMS (같은 사이트)
            //   2024년 Vue 3 로 혼자 1차 버전 구축 → 2025년부터 Next.js 로 다시 구축
            text: '통합 관리 웹 NMS - 무전기 권한 관리 (2024 ~, Vue 3 → Next.js) - 1차 버전 단독 개발',
            details: [
              '2024년 Vue 3 로 1차 버전(무전기 권한 관리)을 혼자 구축',
              '대통령 경호처 시연 테스트 1·2·3차 모두 통과, 차수마다 피드백을 반영해 UI 및 권한 관리 기능 개선',
              '2025년부터 Next.js 로 다시 구축하며 아래 기능 개발',
              '조직도, 그룹(동적 그룹 포함), 단말기 일괄 추가, 지령대, DMR 통화그룹 관리 메뉴 개발',
              '동시발언(멀티토커) 설정, 시스템 모니터링 화면(디스크 상태 동적 표시, 월 단위 조회)',
              '로그인 토큰 만료 전 자동 재갱신, 동시 로그인 차단, 브라우저 탭 간 로그인·로그아웃 공유',
              '목록 검색 조건을 URL 에 남겨 뒤로가기 시에도 검색 결과 유지, TanStack Query 로 서버 데이터 조회 구조 정리',
              'Docker 배포 환경에서 사설 인증서(Root CA) 기반 내부 API 연동 및 API 응답 로그 추가',
            ],
          },
          {
            text: '지령대(디스패처) 데스크톱 프로그램 (2025 ~, C# WPF) - 초기 개발부터 참여',
            details: [
              '프로젝트 초기부터 참여해 메인 화면 레이아웃 구성 (헤더, 우측 통화 기록 사이드 패널, 그룹 통화 표기)',
              '공통 알림창(alert)과 전역 이미지 품질 설정 등 화면 전체에서 쓰는 공통 기능 개발',
              '개인 음성 통화 팝업, 관심끄기 옵션, 그룹·사용자 옵션 팝업, 그룹 통화 참여자 목록 팝업 개발',
              '사용자 검색, 영상 통화 그룹·개인 옵션, 메시지 전송 후 대화방 자동 전환 기능 추가',
            ],
          },
          {
            text: '지령대 GIS (2025 ~ 2026, C# WPF + Node.js) - 단독 개발',
            details: [
              '지령대 안의 지도 기반 GIS 기능을 설계부터 개발까지 혼자 담당',
              '지령대 프로그램이 시작될 때 Node.js(Express) 서버를 백그라운드로 띄우고, 지도 화면(WebView2)과 소켓으로 실시간 연동',
              'Node 설치가 필요 없도록 pkg 로 빌드해 프로그램과 함께 배포, 포트 충돌·중복 실행 시 기존 프로세스 정리',
              '지도 위에 원·사각형·다각형을 그려 그 안의 단말기로 동적 그룹을 만드는 기능 (거리·면적 표시)',
              '단말기 실시간 접속 상태·이동 경로·위치 이력 조회, GIS 화면에서 음성 통화·영상 및 DMR 단말 연동',
              '토큰 재발급 로직 개선, 채널 종료 시 프로그램이 종료되던 문제 등 안정화',
            ],
          },
          {
            text: '녹취·녹화 조회 웹 AMR (2026, Next.js) - 단독 개발',
            details: [
              '재사용할 수 있는 Next.js 보일러플레이트(로그인·테이블·공통 API 레이어)를 먼저 만들고 이를 바탕으로 혼자 개발',
              '"테이블 → 선택 → 또 테이블" 구조가 보기 어렵다는 의견을 반영해 "그룹 → 세션 → 상세 메뉴" 흐름으로 화면 구조 변경',
              'NMS 와 로그인 상태를 공유하고, 단말기·지령장치·그룹 번호를 관리 API 로 조회해 이름으로 표시',
            ],
          },
        ],
        stack: [
          'Vue 3',
          'Next.js',
          'TypeScript',
          'TanStack Query',
          'Redux Toolkit',
          'Tailwind CSS',
          'C#',
          'WPF',
          'WebView2',
          'Node.js',
          'Express',
          'Socket',
          'Naver Maps API',
          'Docker',
        ],
        highlight: { value: '1·2·3차 통과', label: '대통령 경호처 시연 테스트 모두 통과' },
      },
      {
        name: '카플릭스',
        period: '2023-02-01 ~ 2024-05-31',
        link: 'https://www.ssakstar.com/',
        overview: ['MDS테크 자회사인 MDS 카플릭스의 신규 렌터카 플랫폼 구축'],
        achievements: [
          '본인인증 및 결제 시스템을 프론트엔드에서 모듈화하여 백엔드 공수 부족 문제 해결',
          'Next.js 기반 반응형 웹 개발, Nuxt.js 기반 관리자 사이트 개발',
          '팀 디자이너와의 협업 강화를 위해 웹디자인기능사 취득 후 UI/UX 개선 참여',
        ],
        stack: ['Vue 2', 'Vue 3', 'Nuxt.js', 'Next.js'],
      },
      {
        name: '그룹웨어 이관',
        period: '2022-09-01 ~ 2022-12-20',
        link: '',
        overview: [
          '회사 매각으로 기존 그룹웨어 시스템을 신규 사이트로 변경해야 하는 상황',
          '다수의 내부 시스템과 연계되어 있어 HTTP 주소 변경에 따른 엔드포인트 수정 필요',
        ],
        achievements: [
          'AWS EC2 환경을 직접 설정하며 서버 구축',
          '그룹웨어와 연관된 모든 프로젝트 엔드포인트 수정',
          'AWS DMS를 통한 DB 마이그레이션 진행 / 실패 사례 (DB 칼럼 설명란 공란 이슈)',
        ],
        stack: ['Spring', 'AWS', 'OracleDB', 'C#', 'Azure', 'Vanilla JS'],
      },
      {
        name: '파킹프렌즈',
        period: '2022-05-16 ~ 2023-11-01',
        link: '',
        overview: [
          'MDS테크 자회사인 MDS 모빌리티의 AOS/iOS 앱 기반 주차 공유 플랫폼으로, 수년간 중복 결제 및 중복 예약 문제 발생',
        ],
        achievements: [
          'Redis 분산 락으로 동시 요청 제어 -> 수년간 반복되던 중복 결제·예약 0건 달성',
          {
            text: '예약 상태 검증 알고리즘 추가 (과거, 현재, 미래 구분) -> 데이터 정합성 유지',
            details: [
              '과거 데이터를 기반으로 특정 시간의 주차된 차량 수 계산 (과거 예약 분석)',
              '현재 시점에서 주차가 가능한지 체크 (실시간 상태 확인)',
              '미래의 예약 가능 여부를 판단 (예약 가능성 예측)',
            ],
          },
          'Node.js 기반 지자체 연동 조회 스케줄러 개발 (지역별 지자체 주차장 예약 가능 여부)',
        ],
        stack: ['Redis', 'Docker', 'Node-RED', 'React', 'Spring Boot'],
        highlight: { value: '0건', label: '수년간 반복되던 중복 결제·예약' },
      },
    ],
  },
  {
    company: '에쓰푸드',
    period: '2021-11-08 ~ 2022-05-02',
    projects: [
      {
        name: '존쿡마켓',
        period: '2021-12-01 ~ 2022-05-02',
        link: '',
        overview: [
          '에쓰푸드의 존쿡 브랜드 이커머스 사이트 운영 및 개선',
          '망취소 후 주문 상태가 변경되지 않아 고객이 결제 없이 음식 수령 가능',
          '불필요한 로그 데이터로 인해 유지보수 및 디버깅 어려움',
        ],
        achievements: [
          {
            text: '결제 및 주문 시스템 동기화 문제 해결',
            details: [
              '망취소 발생 시 주문 상태가 자동으로 갱신되도록 트랜잭션 및 상태 동기화 로직 수정',
            ],
          },
        ],
        stack: ['Spring', 'JSP', 'OracleDB', 'AWS'],
        highlight: { value: '해결', label: '망취소 후 결제 없이 음식이 나가던 문제' },
      },
      {
        name: 'Fresh On',
        period: '2021-11-08 ~ 2022-05-02',
        link: '',
        overview: [
          '포스기로 식재료 주문을 처리하는 ERP 시스템',
          '전국 가맹점에서 저녁 시간대 동시 발주 요청이 몰려 서버가 매일 다운되는 문제 발생',
        ],
        achievements: [
          {
            text: '서버 다운 문제 해결',
            details: [
              '클라이언트에서 불필요한 API 호출 방지 (주문 요청 단위 최적화)',
              'UI 이벤트 처리 방식 개선으로 과부하 방지',
            ],
          },
          {
            text: 'SQL 쿼리 최적화 (불필요한 조인 제거, 인덱스 활용)',
            details: ['서버 다운 문제 해결 및 시스템 안정성 확보'],
          },
        ],
        stack: ['XPlatform', 'OracleDB', 'Spring'],
        highlight: { value: '안정화', label: '저녁마다 다운되던 전국 가맹점 발주 서버' },
      },
    ],
  },
  {
    company: '한국비즈넷',
    period: '2019-09-16 ~ 2021-11-05',
    projects: [
      {
        name: 'GSABIS',
        period: '2019-09-16 ~ 2021-11-05',
        link: '',
        overview: [
          '해외 물류 ERP 솔루션, 한국비즈넷의 메인 솔루션',
          '해외 물류 ERP 시스템에서 50여 개 이상의 레포트 출력 오류 및 공통 기능 부재',
          '해운(HBL, MBL), 항운(HAWB, MAWB) 물류 로직 개발',
        ],
        achievements: [
          '주니어 개발자로서 설계 경험 및 실무 적용 역량 확보',
          '50여 개 이상의 레포트 신규 개발 및 공통 UI 적용',
          '공통 함수 및 공통 메뉴 설계 및 적용',
        ],
        stack: [
          'Nexacro',
          '전자정부 Java',
          'Tibero',
          'Zeus Web Server',
          'OZ Report',
        ],
        highlight: { value: '50+', label: '레포트 신규 개발 및 공통 UI 적용' },
      },
      {
        name: 'G-Online',
        period: '2020-12-16 ~ 2021-11-05',
        link: '',
        overview: [
          'GSABIS와 별도로 개발된 반응형 웹사이트',
          'GSABIS 프로젝트 폴더 내에서 작업해야 하는 환경으로 인해 Vue.js/React 등 프레임워크 사용 불가',
        ],
        achievements: [
          'JS 기반으로 반응형 프론트 개발 및 백엔드 개발',
          '첫 단독 프로젝트 수행 (기획~배포) -> 개발 전반에 대한 시야 확장',
          '제한된 환경에서도 반응형 웹 구현 및 최적화 경험 확보',
        ],
        stack: ['Vanilla JS', 'Tibero', '전자정부 Java'],
      },
    ],
  },
];

/**
 * 홈 화면 "대표 성과" 카드에 보여줄 프로젝트 (위 CAREER 의 name 과 같아야 한다)
 */
export const FEATURED_PROJECT_NAMES = ['파킹프렌즈', '5G 기반 경호 업무를 위한 차세대 무선통신 시스템 개발', 'MDS테크 홈페이지 리뉴얼', 'Fresh On'];

/**
 * 대표 성과 카드용 데이터 (회사 이름을 붙여서 돌려준다)
 */
export function getFeaturedProjects() {
  const featured = [];

  // FEATURED_PROJECT_NAMES 에 적은 순서대로 찾는다. (가장 자랑할 만한 것을 먼저)
  for (const name of FEATURED_PROJECT_NAMES) {
    for (const company of CAREER) {
      const project = company.projects.find(item => item.name === name);
      if (project && project.highlight) {
        featured.push({ ...project, company: company.company });
      }
    }
  }
  return featured;
}
