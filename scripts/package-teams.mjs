import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import archiver from 'archiver';
import { createWriteStream } from 'node:fs';

const root = process.cwd();
const teams = path.join(root, 'teams');
const manifestPath = path.join(teams, 'manifest.json');
const manifest = JSON.parse(await fs.readFile(manifestPath, 'utf8'));
const appUrl = process.env.CERTPREP_APP_URL;
if (!appUrl) {
  console.error('Teams package not generated: set CERTPREP_APP_URL to the deployed HTTPS Static Web Apps URL.');
  process.exitCode = 1;
} else {
  const parsedUrl = new URL(appUrl);
  if (parsedUrl.protocol !== 'https:') throw new Error('CERTPREP_APP_URL must use HTTPS.');
  const appId = process.env.CERTPREP_TEAMS_APP_ID ?? manifest.id;
  if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[1-8][0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i.test(appId)) throw new Error('CERTPREP_TEAMS_APP_ID must be a GUID.');
  manifest.id = appId;
  manifest.developer.websiteUrl = appUrl;
  manifest.developer.privacyUrl = `${appUrl.replace(/\/$/, '')}/privacy`;
  manifest.developer.termsOfUseUrl = `${appUrl.replace(/\/$/, '')}/terms`;
  manifest.staticTabs[0].contentUrl = appUrl;
  manifest.staticTabs[0].websiteUrl = appUrl;
  manifest.validDomains = [parsedUrl.host];
  const colorSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="192" height="192" viewBox="0 0 192 192"><rect width="192" height="192" rx="34" fill="#6558D3"/><path d="M96 32 148 62v68l-52 30-52-30V62z" fill="none" stroke="#fff" stroke-width="10" stroke-linejoin="round"/><path d="M68 97h56M96 69v56" stroke="#fff" stroke-width="12" stroke-linecap="round"/></svg>';
  const outlineSvg = '<svg xmlns="http://www.w3.org/2000/svg" width="32" height="32" viewBox="0 0 32 32"><path d="M16 3 28 10v12l-12 7L4 22V10z" fill="none" stroke="#6558D3" stroke-width="2.2" stroke-linejoin="round"/><path d="M10 16h12M16 10v12" stroke="#6558D3" stroke-width="2.5" stroke-linecap="round"/></svg>';
  await sharp(Buffer.from(colorSvg)).png().toFile(path.join(teams, 'color.png'));
  await sharp(Buffer.from(outlineSvg)).png().toFile(path.join(teams, 'outline.png'));
  const output = createWriteStream(path.join(root, 'certprep-ai-teams.zip'));
  const archive = archiver('zip', { zlib: { level: 9 } });
  archive.pipe(output);
  archive.append(JSON.stringify(manifest, null, 2), { name: 'manifest.json' });
  archive.file(path.join(teams, 'color.png'), { name: 'color.png' });
  archive.file(path.join(teams, 'outline.png'), { name: 'outline.png' });
  const closed = new Promise((resolve, reject) => { output.on('close', resolve); output.on('error', reject); });
  await archive.finalize();
  await closed;
  console.log('Created certprep-ai-teams.zip');
}
