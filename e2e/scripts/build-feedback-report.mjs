import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';

const artifactDirectory = path.resolve('artifacts');
const findingsPath = path.join(artifactDirectory, 'ux-findings.json');
const reportPath = path.join(artifactDirectory, 'feedback.md');
const payload = fs.existsSync(findingsPath) ? JSON.parse(fs.readFileSync(findingsPath, 'utf8')) : { findings: [] };
const findings = Array.isArray(payload.findings) ? payload.findings : [];
const severityOrder = { high: 0, medium: 1, low: 2 };
findings.sort((a, b) => (severityOrder[a.severity] ?? 9) - (severityOrder[b.severity] ?? 9) || a.page.localeCompare(b.page));

const counts = findings.reduce((result, finding) => {
  result[finding.severity] = (result[finding.severity] ?? 0) + 1;
  return result;
}, {});

const lines = [
  '# Continuous production UX findings',
  '',
  `Targets: landing \`${payload.targets?.landingUrl ?? 'unknown'}\`, portal \`${payload.targets?.portalUrl ?? 'unknown'}\`, API \`${payload.targets?.apiUrl ?? 'unknown'}\`.`,
  '',
  `Current findings: **${findings.length}** (high: ${counts.high ?? 0}, medium: ${counts.medium ?? 0}, low: ${counts.low ?? 0}).`,
  '',
];

if (findings.length === 0) {
  lines.push('No high-confidence UX or accessibility improvements were detected by the automated audit.');
} else {
  lines.push('| Severity | Page | Viewport | Rule | Improvement |', '|---|---|---|---|---|');
  for (const finding of findings.slice(0, 50)) {
    const clean = String(finding.detail).replaceAll('|', '\\|').replaceAll('\n', ' ');
    lines.push(`| ${finding.severity} | \`${finding.page}\` | ${finding.viewport} | \`${finding.rule}\` | ${clean} |`);
  }
  if (findings.length > 50) lines.push('', `_${findings.length - 50} additional findings are available in the workflow artifact._`);
}

lines.push('', 'This issue is maintained automatically. Fixes should be delivered through reviewed pull requests and verified by the same production monitor.');
const report = `${lines.join('\n')}\n`;
fs.mkdirSync(artifactDirectory, { recursive: true });
fs.writeFileSync(reportPath, report);

const fingerprint = crypto.createHash('sha256').update(report).digest('hex').slice(0, 16);
if (process.env.GITHUB_OUTPUT) {
  fs.appendFileSync(process.env.GITHUB_OUTPUT, `has_findings=${findings.length > 0}\nfingerprint=${fingerprint}\nhigh_count=${counts.high ?? 0}\n`);
}
console.log(report);
