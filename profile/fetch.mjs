import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT_DIR = resolve(__dirname, '..');
const CONFIG_PATH = resolve(__dirname, 'config.json');
const OUTPUT_PATH = resolve(__dirname, 'data', 'github.json');
const GRAPHQL_ENDPOINT = 'https://api.github.com/graphql';

const USER_SUMMARY_QUERY = `
  query UserSummary($login: String!, $cursor: String) {
    user(login: $login) {
      login
      followers {
        totalCount
      }
      pullRequests {
        totalCount
      }
      issues {
        totalCount
      }
      contributionsCollection {
        totalCommitContributions
        restrictedContributionsCount
        totalPullRequestContributions
        totalIssueContributions
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              date
              contributionCount
              contributionLevel
            }
          }
        }
      }
      repositories(
        first: 100
        ownerAffiliations: OWNER
        isFork: false
        orderBy: { field: UPDATED_AT, direction: DESC }
        after: $cursor
      ) {
        totalCount
        pageInfo {
          hasNextPage
          endCursor
        }
        nodes {
          name
          stargazerCount
          isArchived
          languages(first: 10, orderBy: { field: SIZE, direction: DESC }) {
            edges {
              size
              node {
                name
                color
              }
            }
          }
        }
      }
    }
  }
`;

async function graphqlRequest(token, query, variables) {
  const response = await fetch(GRAPHQL_ENDPOINT, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
      'User-Agent': 'nitin864-profile-cards',
    },
    body: JSON.stringify({ query, variables }),
  });

  if (!response.ok) {
    const body = await response.text();
    throw new Error(`GitHub GraphQL HTTP ${response.status}: ${body}`);
  }

  const payload = await response.json();
  if (payload.errors?.length) {
    throw new Error(`GitHub GraphQL errors: ${JSON.stringify(payload.errors)}`);
  }

  return payload.data;
}

async function main() {
  const token = process.env.GITHUB_TOKEN?.trim();
  if (!token) {
    console.log('GITHUB_TOKEN is not set. Skipping GitHub API fetch (render will use sample data if github.json is absent).');
    process.exit(0);
  }

  const config = JSON.parse(await readFile(CONFIG_PATH, 'utf8'));
  const username = config.profile?.github_username;
  if (!username) {
    throw new Error('profile.github_username is missing in profile/config.json');
  }

  let cursor = null;
  let hasNextPage = true;
  let userMeta = null;
  const repoNodes = [];

  while (hasNextPage) {
    const data = await graphqlRequest(token, USER_SUMMARY_QUERY, {
      login: username,
      cursor,
    });

    const user = data?.user;
    if (!user) {
      throw new Error(`GitHub user "${username}" not found.`);
    }

    if (!userMeta) {
      userMeta = {
        login: user.login,
        followers: user.followers.totalCount,
        pullRequestsTotal: user.pullRequests.totalCount,
        issuesTotal: user.issues.totalCount,
        contributions: user.contributionsCollection,
        reposTotal: user.repositories.totalCount,
      };
    }

    repoNodes.push(...user.repositories.nodes);
    hasNextPage = user.repositories.pageInfo.hasNextPage;
    cursor = user.repositories.pageInfo.endCursor;
  }

  let stars = 0;
  const languageSizes = new Map();

  for (const repo of repoNodes) {
    stars += repo.stargazerCount ?? 0;
    for (const edge of repo.languages?.edges ?? []) {
      const langName = edge.node?.name;
      if (!langName) continue;
      const prev = languageSizes.get(langName) ?? { name: langName, size: 0, color: edge.node.color ?? null };
      prev.size += edge.size ?? 0;
      if (!prev.color && edge.node.color) prev.color = edge.node.color;
      languageSizes.set(langName, prev);
    }
  }

  const languages = [...languageSizes.values()].sort((a, b) => b.size - a.size);
  const totalLanguageBytes = languages.reduce((acc, item) => acc + item.size, 0);

  const calendar = userMeta.contributions.contributionCalendar;
  const days = calendar.weeks.flatMap((w) => w.contributionDays);

  const output = {
    fetchedAt: new Date().toISOString(),
    username: userMeta.login,
    stats: {
      commits:
        (userMeta.contributions.totalCommitContributions ?? 0) +
        (userMeta.contributions.restrictedContributionsCount ?? 0),
      prs: userMeta.pullRequestsTotal ?? userMeta.contributions.totalPullRequestContributions ?? 0,
      issues: userMeta.issuesTotal ?? userMeta.contributions.totalIssueContributions ?? 0,
      stars,
      repos: userMeta.reposTotal,
      followers: userMeta.followers,
    },
    calendar: {
      totalContributions: calendar.totalContributions,
      weeks: calendar.weeks,
      daysCount: days.length,
    },
    languages: languages.map((lang) => ({
      name: lang.name,
      size: lang.size,
      color: lang.color,
      percentage: totalLanguageBytes > 0 ? (lang.size / totalLanguageBytes) * 100 : 0,
    })),
    totalLanguageBytes,
  };

  await mkdir(dirname(OUTPUT_PATH), { recursive: true });
  await writeFile(OUTPUT_PATH, `${JSON.stringify(output, null, 2)}\n`, 'utf8');
  console.log(`Saved GitHub data for ${username} to ${OUTPUT_PATH}`);
}

main().catch((err) => {
  console.error(err.message || err);
  process.exit(1);
});

