/**
 * 터미널 모드에서 쓸 수 있는 명령어 모음
 *
 * 명령어 하나 = { description, run(args, ctx) }
 *  - description : help 에 보여 줄 설명
 *  - run         : 명령을 실행하고 화면에 찍을 줄 목록을 돌려준다.
 *  - hidden      : true 면 help 목록에 보이지 않는다 (숨은 명령어)
 *
 * 화면에 찍을 줄(line) 모양
 *  { type: 'text',  text: '보여 줄 글' }
 *  { type: 'title', text: '굵은 제목' }
 *  { type: 'muted', text: '흐린 글' }
 *  { type: 'error', text: '빨간 글' }
 *  { type: 'link',  text: '보여 줄 글', href: '/주소' 또는 'https://...' }
 *
 * ctx (실행할 때 같이 넘겨주는 도구)
 *  - ctx.goTo(path)  : 사이트 안의 다른 페이지로 이동 (터미널은 닫힌다)
 *  - ctx.clear()     : 화면 지우기
 *  - ctx.close()     : 터미널 닫기
 *
 * 새 명령어를 추가하려면 COMMANDS 에 한 개 더 적으면 된다.
 */
import { CAREER } from '@/data/careerData';
import { SKILL_GROUPS, getCareerYears, getProjectCount } from '@/data/skillsData';
import { PORTFOLIO_PDF, CONTACT } from '@/data/siteData';

// ───────── 줄 만들기 도우미 ─────────
const text = value => ({ type: 'text', text: value });
const title = value => ({ type: 'title', text: value });
const muted = value => ({ type: 'muted', text: value });
const error = value => ({ type: 'error', text: value });
const link = (value, href) => ({ type: 'link', text: value, href });
const blank = () => text('');

// "2019-09-16 ~ 2021-11-05" → "2019.09 ~ 2021.11"
function shortPeriod(period) {
  return period.replace(/(\d{4})-(\d{2})-\d{2}/g, '$1.$2');
}

// cd / open 명령으로 갈 수 있는 페이지
export const PAGES = {
  home: { path: '/', label: '홈' },
  career: { path: '/activeOverview/Project', label: '경력사항' },
  skills: { path: '/activeOverview/Skills', label: '기술 스택' },
  architecture: { path: '/activeOverview/Architecture', label: '블로그 구성도' },
  github: { path: '/activeOverview/Github', label: 'GitHub 활동' },
  guestbook: { path: '/guestBook', label: '방명록' },
  town: { path: '/town', label: '우리 동네 (놀이터)' },
  dcbest: { path: '/dcbest', label: '실시간 베스트 (놀이터)' },
};

export const COMMANDS = {
  help: {
    description: '쓸 수 있는 명령어 보기',
    run: () => [
      title('사용할 수 있는 명령어'),
      ...Object.entries(COMMANDS)
        .filter(([, command]) => !command.hidden)
        .map(([name, command]) => text(`  ${name.padEnd(10)} ${command.description}`)),
      blank(),
      muted('Tab 자동 완성 · ↑↓ 이전 명령 · Esc 닫기'),
    ],
  },

  whoami: {
    description: '자기소개',
    run: () => [
      title('김지수 · Full-stack Developer'),
      text(`${getCareerYears()}년 넘게 웹 서비스를 만들어 온 풀스택 개발자입니다.`),
      text('화면(Next.js, Vue)부터 API 서버(Spring, Node.js), DB, 배포·인프라까지 직접 다룹니다.'),
      text('서비스를 멈추게 하는 문제를 원인까지 파고들어 해결하는 걸 좋아합니다.'),
      blank(),
      muted("더 보려면 'career' 또는 'skills' 를 입력해 보세요."),
    ],
  },

  career: {
    description: '경력 요약 (회사·프로젝트)',
    run: () => {
      const lines = [title(`경력 ${getCareerYears()}년+ · 프로젝트 ${getProjectCount()}개`)];
      for (const company of CAREER) {
        lines.push(blank());
        lines.push(text(`▸ ${company.company}  (${shortPeriod(company.period)})`));
        for (const project of company.projects) {
          lines.push(muted(`    - ${project.shortName || project.name}`));
        }
      }
      lines.push(blank());
      lines.push(link('→ 경력사항 페이지에서 자세히 보기', PAGES.career.path));
      return lines;
    },
  },

  skills: {
    description: '기술 스택',
    run: () => {
      const lines = [title('실무에서 직접 써 본 기술')];
      for (const group of SKILL_GROUPS) {
        // 분류 이름 한 줄 + 그 아래 기술 목록 (길어도 줄 맞춤이 깨지지 않게)
        const names = group.skills.map(skill => skill.name).join(', ');
        lines.push(text(`${group.emoji} ${group.title}`));
        lines.push(muted(`   ${names}`));
      }
      lines.push(blank());
      lines.push(link('→ 기술 스택 페이지에서 자세히 보기', PAGES.skills.path));
      return lines;
    },
  },

  contact: {
    description: '연락처',
    run: () => [
      title('연락처'),
      link(`✉  ${CONTACT.email}`, `mailto:${CONTACT.email}`),
      link(`☎  ${CONTACT.phone}`, `tel:${CONTACT.phone}`),
      link(`🐙 ${CONTACT.github.replace('https://', '')}`, CONTACT.github),
    ],
  },

  pdf: {
    description: '포트폴리오 PDF 내려받기',
    run: () => {
      // 브라우저에서 바로 내려받기를 시작한다
      const anchor = document.createElement('a');
      anchor.href = PORTFOLIO_PDF.url;
      anchor.download = PORTFOLIO_PDF.downloadName;
      anchor.click();
      return [text('📄 포트폴리오 PDF 를 내려받습니다...'), link('→ 시작되지 않으면 여기를 누르세요', PORTFOLIO_PDF.url)];
    },
  },

  ls: {
    description: '이동할 수 있는 페이지 목록',
    run: () => [
      title('페이지 목록'),
      ...Object.entries(PAGES).map(([name, page]) => text(`  ${name.padEnd(14)} ${page.label}`)),
      blank(),
      muted('예) cd career'),
    ],
  },

  cd: {
    description: '페이지로 이동 (예: cd skills)',
    run: (args, ctx) => {
      const name = (args[0] || '').toLowerCase();
      if (!name || name === '~' || name === '/') {
        ctx.goTo(PAGES.home.path);
        return [];
      }
      const page = PAGES[name];
      if (!page) {
        return [error(`cd: ${name}: 그런 페이지가 없습니다.`), muted("'ls' 로 페이지 목록을 볼 수 있어요.")];
      }
      ctx.goTo(page.path);
      return [];
    },
  },

  clear: {
    description: '화면 지우기',
    run: (args, ctx) => {
      ctx.clear();
      return [];
    },
  },

  exit: {
    description: '터미널 닫기',
    run: (args, ctx) => {
      ctx.close();
      return [];
    },
  },

  // ───────── 숨은 명령어 (help 에는 안 나온다) ─────────
  sudo: {
    hidden: true,
    run: () => [error('권한이 없습니다.'), text('...하지만 채용 제안은 언제든 환영입니다 😉'), muted("'contact' 를 입력해 보세요.")],
  },
  rm: {
    hidden: true,
    run: () => [error('rm: 이 블로그는 제가 직접 운영 중이라 지울 수 없습니다 🙅')],
  },
  coffee: {
    hidden: true,
    run: () => [text('☕ 커피 한 잔 내리는 중... 다 되면 방명록에 한마디 남겨 주세요!'), link('→ 방명록 가기', PAGES.guestbook.path)],
  },
  hello: {
    hidden: true,
    run: () => [text('안녕하세요! 찾아 주셔서 감사합니다 🙇')],
  },
};

// 이름이 다른데 같은 일을 하는 명령어
const ALIASES = {
  '?': 'help',
  about: 'whoami',
  experience: 'career',
  stack: 'skills',
  email: 'contact',
  resume: 'pdf',
  open: 'cd',
  cls: 'clear',
  quit: 'exit',
  안녕: 'hello',
  hi: 'hello',
};

/**
 * 입력 한 줄을 실행해서 화면에 찍을 줄 목록을 돌려준다.
 */
export function runCommand(input, ctx) {
  const [rawName, ...args] = input.trim().split(/\s+/);
  const name = (rawName || '').toLowerCase();
  if (!name) return [];

  const command = COMMANDS[ALIASES[name] || name];
  if (!command) {
    return [error(`${rawName}: 명령어를 찾을 수 없습니다.`), muted("'help' 를 입력하면 명령어 목록을 볼 수 있어요.")];
  }
  return command.run(args, ctx);
}

/**
 * Tab 자동 완성: 입력한 글자로 시작하는 명령어(또는 cd 뒤 페이지 이름)를 찾는다.
 * 하나만 맞으면 그걸 돌려주고, 아니면 null.
 */
export function autocomplete(input) {
  const parts = input.trimStart().split(/\s+/);

  // "cd ca" → 페이지 이름 자동 완성
  if (parts.length === 2 && ['cd', 'open'].includes(parts[0].toLowerCase())) {
    const matches = Object.keys(PAGES).filter(page => page.startsWith(parts[1].toLowerCase()));
    return matches.length === 1 ? `${parts[0]} ${matches[0]}` : null;
  }

  // 명령어 자동 완성 (숨은 명령어는 제외)
  if (parts.length === 1) {
    const visible = Object.keys(COMMANDS).filter(name => !COMMANDS[name].hidden);
    const matches = visible.filter(name => name.startsWith(parts[0].toLowerCase()));
    return matches.length === 1 ? matches[0] : null;
  }
  return null;
}
