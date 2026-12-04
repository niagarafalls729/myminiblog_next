import { CAREER } from './careerData';

/**
 * 기술 스택 화면에 보여줄 기술 목록
 *
 *  - name      : 화면에 보여줄 기술 이름
 *  - match     : careerData.js 의 stack 에 적힌 이름 중 이 기술로 칠 것들 (소문자로 적는다)
 *                → 이 이름이 들어간 프로젝트를 자동으로 찾아서 "사용한 프로젝트" 로 보여준다.
 *  - extra     : 경력 프로젝트 말고 따로 보여줄 사용처 (예: 이 블로그)
 *
 * 새 기술을 추가하려면 알맞은 분류에 한 줄 추가하면 된다.
 */
export const SKILL_GROUPS = [
  // 풀스택 개발자로 소개하므로 Backend · Database 를 먼저 보여준다.
  {
    title: 'Backend',
    emoji: '⚙️',
    skills: [
      { name: 'Node.js / Express', match: ['node.js', 'express'], extra: ['이 블로그', '파킹프렌즈 스케줄러'] },
      { name: 'Spring / Spring Boot', match: ['spring', 'spring boot'] },
      { name: '전자정부 Java', match: ['전자정부 java'] },
      { name: 'PHP', match: ['php'] },
      { name: 'C# / WPF', match: ['c#', 'wpf'] },
    ],
  },
  {
    title: 'Database',
    emoji: '🗄️',
    skills: [
      { name: 'OracleDB', match: ['oracledb'], extra: ['이 블로그'] },
      { name: 'Tibero', match: ['tibero'] },
      { name: 'MySQL / MariaDB', match: ['mysql', 'mariadb'] },
      { name: 'Redis', match: ['redis'] },
    ],
  },
  {
    title: 'Frontend',
    emoji: '🎨',
    skills: [
      { name: 'Next.js', match: ['next.js'], extra: ['이 블로그'] },
      { name: 'React', match: ['react'], extra: ['이 블로그'] },
      { name: 'Vue.js', match: ['vue 2', 'vue 3'] },
      { name: 'Nuxt.js', match: ['nuxt.js'] },
      { name: 'TypeScript', match: ['typescript'] },
      { name: 'Vanilla JS', match: ['vanilla js'] },
      { name: 'JSP', match: ['jsp'] },
      { name: 'Nexacro / XPlatform', match: ['nexacro', 'xplatform'] },
    ],
  },
  {
    title: 'Infra / DevOps',
    emoji: '☁️',
    skills: [
      { name: 'AWS (EC2, DMS, S3)', match: ['aws', 'aws s3'] },
      { name: 'Azure', match: ['azure'] },
      { name: 'Docker', match: ['docker'] },
      { name: 'Jenkins (CI/CD)', match: ['jenkins'] },
      { name: 'Nginx / PM2', match: ['nginx'], extra: ['이 블로그'] },
      { name: 'Zeus Web Server', match: ['zeus web server'] },
    ],
  },
  {
    title: 'Tools',
    emoji: '🧰',
    skills: [
      { name: 'Node-RED', match: ['node-red'] },
      { name: 'OZ Report', match: ['oz report'] },
    ],
  },
];

/**
 * 이 기술을 쓴 경력 프로젝트 이름 목록을 찾는다.
 * (careerData.js 의 stack 과 match 를 소문자로 비교)
 */
export function findProjectsUsingSkill(skill) {
  const projectNames = [];

  for (const company of CAREER) {
    for (const project of company.projects) {
      const usesSkill = project.stack.some(tech =>
        skill.match.includes(tech.toLowerCase())
      );
      if (usesSkill) {
        projectNames.push(project.name);
      }
    }
  }

  return projectNames;
}

/**
 * 첫 회사 입사일부터 지금까지 몇 년인지 (소수점 버림)
 */
export function getCareerYears() {
  const firstDay = new Date('2019-09-16');
  const today = new Date();
  const years =
    (today.getTime() - firstDay.getTime()) / (365.25 * 24 * 60 * 60 * 1000);
  return Math.floor(years);
}

/**
 * 경력 프로젝트 전체 개수
 */
export function getProjectCount() {
  return CAREER.reduce((sum, company) => sum + company.projects.length, 0);
}
