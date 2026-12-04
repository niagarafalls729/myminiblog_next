// =====================================================================
// GitHub 커밋 목록 API  (GET /api/github-commits)  ※ 서버에서만 실행된다.
//
// 왜 서버에서 가져오나?
//  - 예전에는 브라우저(Github.jsx)가 NEXT_PUBLIC_GITHUB_TOKEN 으로 GitHub API 를 직접 불렀다.
//  - NEXT_PUBLIC_ 으로 시작하는 환경변수는 빌드할 때 브라우저 JS 파일에 그대로 들어가서
//    방문자 누구나 개발자도구로 토큰을 볼 수 있었다.
//  - 이제 토큰은 서버 전용 환경변수 GITHUB_TOKEN 으로만 읽고, 브라우저에는 커밋 목록만 내려준다.
//
// 응답 형식: { commits: [{ sha, repo, message, date }] }  (최신 커밋이 앞)
// =====================================================================

// 커밋을 가져올 저장소 (이 목록에 없는 저장소는 조회하지 않는다)
const REPOSITORIES = ['myminiblog_next', 'node_api_blog'];

// 한 번에 가져오는 개수와 최대 페이지 수 (무한 반복 방지: 100개 x 10페이지 = 최대 1000개)
const PER_PAGE = 100;
const MAX_PAGES = 10;

// GitHub API 를 너무 자주 부르지 않도록 결과를 잠시 저장해 둔다.
const CACHE_TIME_MS = 10 * 60 * 1000; // 10분
let cachedCommits = null;
let cachedAt = 0;

// 저장소 하나의 커밋 목록을 모두 가져온다.
async function fetchRepositoryCommits(owner, repo, token) {
  const headers = {
    Accept: 'application/vnd.github+json',
    'User-Agent': 'niagarafalls729-blog',
  };
  if (token) {
    headers.Authorization = `Bearer ${token}`;
  }

  const commits = [];

  for (let page = 1; page <= MAX_PAGES; page++) {
    const url = `https://api.github.com/repos/${owner}/${repo}/commits?per_page=${PER_PAGE}&page=${page}`;
    const response = await fetch(url, { headers, cache: 'no-store' });

    if (!response.ok) {
      throw new Error(`${repo} 저장소 조회 실패 (HTTP ${response.status})`);
    }

    const pageCommits = await response.json();

    // 화면에 필요한 값만 골라서 담는다.
    for (const item of pageCommits) {
      commits.push({
        sha: item.sha,
        repo: repo,
        message: item.commit.message,
        date: item.commit.author.date,
      });
    }

    // 마지막 페이지면 더 요청하지 않는다.
    if (pageCommits.length < PER_PAGE) {
      break;
    }
  }

  return commits;
}

export async function GET() {
  // 저장해 둔 결과가 아직 유효하면 GitHub 를 다시 부르지 않는다.
  const isCacheValid =
    cachedCommits !== null && Date.now() - cachedAt < CACHE_TIME_MS;
  if (isCacheValid) {
    return Response.json({ commits: cachedCommits });
  }

  const owner = process.env.NEXT_PUBLIC_GITHUB || 'niagarafalls729';
  const token = process.env.GITHUB_TOKEN; // 서버 전용 (절대 NEXT_PUBLIC_ 을 붙이지 말 것)

  try {
    const allCommits = [];
    for (const repo of REPOSITORIES) {
      const repoCommits = await fetchRepositoryCommits(owner, repo, token);
      allCommits.push(...repoCommits);
    }

    // 최신 커밋이 앞에 오도록 정렬
    allCommits.sort((a, b) => new Date(b.date) - new Date(a.date));

    cachedCommits = allCommits;
    cachedAt = Date.now();

    return Response.json({ commits: allCommits });
  } catch (error) {
    console.error('GitHub 커밋 조회 실패:', error);
    return Response.json({ error: error.message }, { status: 502 });
  }
}
