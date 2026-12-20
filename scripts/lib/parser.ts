import type { ContributionWeek, GitHubUser, LangStat } from '../types.ts'
import config from '../../config.json' with { type: 'json' }

// Config for filtering repos and languages
const { allowedOwner, excludedLanguages, topLanguagesCount } = config

/**
 * owned-repo filter used by `parseCodebaseStats`, `parseLanguage`, `parseLanguage`.
 * ensures only repos user "owns" (per config) contribute to stats, so
 * forks and org repos you don't control are excluded.
 */
function isOwnRepo(repo: { owner?: { login?: string } | null } | null) {
  return (
    !!repo?.owner?.login &&
    allowedOwner.includes(repo.owner.login.toLowerCase())
  )
}

/** Language bytes across owned repos, filter excluded, sort by size
 *
 * use `LangStat` tuple `[name, size, color]` from types.ts; stable position
 * makes destructuring shorter in render.ts / json.ts. exclude config.languages
 * to drop not a language preference. then slices to top N for a readable bar chart
 */
export function parseLanguage(data: GitHubUser): LangStat[] {
  const langMap: Record<string, { size: number; color: string | null }> = {}

  data.repositories.nodes.filter(isOwnRepo).forEach((repo) => {
    repo.languages.edges.forEach((edge) => {
      const cur = langMap[edge.node.name] || { size: 0, color: null }
      cur.size += edge.size
      if (!cur.color) cur.color = edge.node.color
      langMap[edge.node.name] = cur
    })
  })

  return Object.entries(langMap)
    .filter(([name]) => !excludedLanguages.includes(name))
    .sort(([, a], [, b]) => b.size - a.size)
    .slice(0, topLanguagesCount)
    .map(([name, { size, color }]): LangStat => [name, size, color])
}

/**
 * Get last 7 days contribution data
 *
 * flatMap weeks -> days, then `slice(-7)` = last 7 days for commit
 * bar chart in the README. Full calendar has ~52 weeks; only need recent
 */
export function parseCommit(data: GitHubUser) {
  const calendar = data.contributionsCollection.contributionCalendar
  return calendar.weeks
    .flatMap((w: ContributionWeek) => w.contributionDays)
    .slice(-7)
}

/** Repo stats: count, total disk usage, most common license
 *
 * filter by isOwnRepo so only "owned" repos count per config.
 * `totalDiskUsage` sums bytes, `repoCount` tallies, `mainLicense` is most
 * common SPDX identifier (or 'No License' if none found).
 */
export function parseCodebaseStats(data: GitHubUser) {
  let totalDiskUsage = 0
  let repoCount = 0
  const licenseMap: Record<string, number> = {}

  data.repositories.nodes.filter(isOwnRepo).forEach((repo) => {
    totalDiskUsage += repo.diskUsage
    repoCount++
    if (repo.licenseInfo?.spdxId) {
      licenseMap[repo.licenseInfo.spdxId] = (licenseMap[repo.licenseInfo.spdxId] || 0) + 1
    }
  })

  const mainLicense = Object.entries(licenseMap).sort(([, a], [, b]) => b - a)[0]?.[0] ||
    'No License'

  return { repoCount, totalDiskUsage, mainLicense }
}

/**
 * Select repos explicit listed in config.spotlightRepos
 * user choose which repos to feature, instead of
 * auto-displaying popular or newest.
 * keep spotlight focused and intentional.
 */
function isSpotlightRepo(repo: { owner?: { login?: string }; name?: string | null } | null) {
  if (!repo) return false
  const owner = repo.owner?.login ?? ''
  const name = repo.name ?? ''
  return config.spotlightRepos.includes(`${owner}/${name}`)
}

/**
 * Project spotlight: name + primary language + last updated
 * spotlight show plain info per repo name, primaryLanguage,
 * updatedAt. kept minimal per user requset
 */
export function parseProjects(data: GitHubUser) {
  return data.repositories.nodes
    .filter(isSpotlightRepo)
    .map((repo) => ({
      owner: repo.owner?.login ?? '',
      name: repo.name,
      primaryLanguage: repo.primaryLanguage?.name ?? '',
      updatedAt: repo.updatedAt,
    }))
}

/**
 * Calculate current contribution streak (consecutive day with commits)
 *
 * iterate from last day backwards; stop at first day with 0 commits.
 * flatMap weeks -> days give all contribution days; look at the tail end
 * because contribution calendar are ordered oldest → newest.
 */
export function parseStreak(data: GitHubUser) {
  const days = data.contributionsCollection.contributionCalendar.weeks.flatMap(
    (w: ContributionWeek) => w.contributionDays,
  )
  let i = days.length - 1
  if (days[i]?.contributionCount === 0) i--
  let streak = 0
  for (; i >= 0; i--) {
    if (days[i].contributionCount > 0) streak++
    else break
  }
  return streak
}
