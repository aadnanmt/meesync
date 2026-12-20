import type { GitHubGqlResponse } from '../types.ts'
import config from '../../config.json' with { type: 'json' }

const { repoLimit, includeForks, includePrivate } = config

/**
 * separate function so query string is built once per module load, not
 * per fetchData() call. Also make it testable in isolation if needed
 */
function buildQuery(): string {
  /**
   * OWNER = repos owned by authenticated user
   * ORGANIZATION_MEMBER = repos owned by orgs user is a member of.
   *
   * controlled by includePrivate config: when false, only personal repos (OWNER).
   */
  const affiliations = ['OWNER']
  if (includePrivate) affiliations.push('ORGANIZATION_MEMBER')
  const affiliationsStr = `[${affiliations.join(', ')}]`

  /**
   * repoLimit = max repos fetched per request.
   * name + updatedAt + primaryLanguage needed for spotlight projects.
   * languages(first: 10) = top 10 languages per repo by byte size.
   * contributionsCollection = last 52 weeks of contribution days (streak + bar).
   */
  return `
  query {
    viewer {
      login
      followers {
        totalCount
      }
      repositories(first: ${repoLimit}, ownerAffiliations: ${affiliationsStr}, isFork: ${includeForks}) {
        nodes {
          diskUsage
          name
          updatedAt
          primaryLanguage {
            name
          }
          licenseInfo {
            spdxId
          }
          owner {
            login
          }
          languages(first: 10, orderBy: {field: SIZE, direction: DESC}) {
            edges {
              size
              node {
                color
                name
              }
            }
          }
        }
      }
      contributionsCollection {
        contributionCalendar {
          totalContributions
          weeks {
            contributionDays {
              contributionCount
              date
            }
          }
        }
      }
    }
  }
  `
}

/**
 * Fetch Github GraphQL data using authenticated token
 *
 * query `viewer` (not `user(login:)`) because GH_TOKEN authenticate
 * session; no need to hardcode username.Token must have:
 *  - Contents (R/W), Workflows (R/W), Profile (R) for fine-grained
 *  - or classic: repo, workflow, read:user
 */
export async function fetchData(): Promise<GitHubGqlResponse> {
  const GITHUB_QUERY = buildQuery()
  const token = process.env.GH_TOKEN

  if (!token) {
    throw new Error(
      '[ ✖_✖ ] Damn, GH_TOKEN is missing. Check again your value GH_TOKEN on your .env',
    )
  }

  const response = await fetch('https://api.github.com/graphql', {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({ query: GITHUB_QUERY }),
  })

  const result = await response.json()
  /**
   * GraphQL returns 200 OK even with errors in `result.errors`.
   * log full error object (has message, locations, path) then throw
   * with same marker for consistent error handling upstream
   */
  if (result.errors) {
    console.error(result.errors)
    throw new Error('[ ✖_✖ ] Graphql error!')
  }
  return result.data
}
