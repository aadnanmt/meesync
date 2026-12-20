/**
 * Repository node with disk usage, license, owner, and languages
 *
 * mirrors GraphQL response shape request; only fields actually
 * use (diskUsage, license, owner login, language edge) to keep query small
 * and avoid over-fetching from GitHub API
 */
export interface RepositoryNode {
  diskUsage: number
  name: string
  updatedAt: string
  primaryLanguage: {
    name: string
  } | null
  licenseInfo: {
    spdxId: string
  } | null
  owner: {
    login: string
  }
  languages: {
    edges: {
      size: number
      node: {
        color: string | null
        name: string
      }
    }[]
  }
}

/**
 * Language aggregate: name, total byte, GitHub language color
 *
 * tuple `[name, size, color]` instead of object; stable position makes
 * sortin and destructuring shorter in parser.ts / render.ts / json.ts
 */
export type LangStat = [name: string, size: number, color: string | null]

/**
 * date is ISO 8601 string (from GitHub) so can parse with `Date()` for
 * weekday formatting in render.ts without extra libraries
 */
export interface ContributionDay {
  contributionCount: number
  date: string // to ISO 8601 date string
}

// Week contribution days
export interface ContributionWeek {
  contributionDays: ContributionDay[]
}

// Contribution calendar with total and weekly
export interface ContributionCalendar {
  totalContributions: number
  weeks: ContributionWeek[]
}

/**
 * Authenticated user / viewer with repos and contributions
 *
 * query `viewer` (authenticated user) instead of `user(login:)` because
 * GH_TOKEN authenticates session; no need to hardcode username
 */
export interface GitHubUser {
  login: string
  followers: {
    totalCount: number
  }
  repositories: {
    nodes: RepositoryNode[]
  }
  contributionsCollection: {
    contributionCalendar: ContributionCalendar
  }
}

/**
 * GraphQL response wrapper (viewer only, the query never selects user(login:))
 *
 * `data.errors` handle separate in github.ts; this type only describes
 * happy-path payload. viewer optional becausee GraphQL may return null on
 * partial failure without top-level errors
 */
export interface GitHubGqlResponse {
  // the authenticated user (used with the 'viewer' query)
  viewer?: GitHubUser
}
