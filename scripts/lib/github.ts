import { GitHubGqlResponse } from '../types.ts'
import config from '../../config.json' with { type: 'json' }

const { repoLimit, includeForks, includePrivate } = config

function buildQuery(): string {
  const affiliations = ['OWNER']
  if (includePrivate) affiliations.push('ORGANIZATION_MEMBER')
  const affiliationsStr = `[${affiliations.join(', ')}]`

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

// Fetch Github GraphQL data using authenticate token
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
  if (result.errors) {
    console.error(result.errors)
    throw new Error('[ ✖_✖ ] Graphql error!')
  }
  return result.data
}
