#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT_DIR = process.cwd();

export function walkCodeFiles(dir) {
  const results = [];
  if (!fs.existsSync(dir)) return results;
  for (const entry of fs.readdirSync(dir, { withFileTypes: true })) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      if (
        entry.name === 'node_modules' ||
        entry.name === 'dist' ||
        entry.name === '.git' ||
        entry.name === '__tests__'
      ) {
        continue;
      }
      results.push(...walkCodeFiles(fullPath));
    } else if (
      entry.isFile() &&
      /\.(ts|tsx|js|mjs)$/.test(entry.name) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx') &&
      !entry.name.endsWith('.test.mjs')
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

export function loadRegisteredLocalStorageKeys(rootDir = ROOT_DIR) {
  const regPath = path.join(rootDir, 'src', 'config', 'localStorageRegistry.ts');
  if (!fs.existsSync(regPath)) return new Set();
  const content = fs.readFileSync(regPath, 'utf8');
  return new Set([...content.matchAll(/key:\s*['"]([^'"]+)['"]/g)].map((m) => m[1]));
}

export function scanSourceForPhase1Violations({
  content,
  relPath,
  registeredLocalStorageKeys,
}) {
  const violations = [];
  const isClientSrc = relPath.startsWith('src/') && !relPath.startsWith('src/server/');

  // 1. Check literal localStorage keys in src/
  if (relPath.startsWith('src/')) {
    const lsRegex = /\blocalStorage\.(?:getItem|setItem|removeItem)\(\s*['"]([^'"]+)['"]/g;
    for (const m of content.matchAll(lsRegex)) {
      const key = m[1];
      if (!registeredLocalStorageKeys.has(key)) {
        violations.push(`Unregistered localStorage key "${key}" in ${relPath}`);
      }
    }
  }

  // 2. Never leak service_role secrets or Brevo keys into client bundle
  if (isClientSrc) {
    if (/\bSUPABASE_SERVICE_ROLE_KEY\b/.test(content)) {
      violations.push(`Client source ${relPath} references SUPABASE_SERVICE_ROLE_KEY`);
    }
    if (/xkeysib-[A-Za-z0-9]{16,}/.test(content)) {
      violations.push(`Hardcoded Brevo key pattern detected in ${relPath}`);
    }
  }

  // 3. Guard against querying non-existent staff.user_id in Supabase PostgREST filters
  if (
    content.includes(".from('staff')") ||
    content.includes('.from("staff")')
  ) {
    if (/\.eq\(\s*['"]user_id['"]/.test(content) && !content.includes('auth_user_id')) {
      violations.push(`Invalid staff.user_id query (must use auth_user_id) in ${relPath}`);
    }
  }

  return violations;
}

export function runPhase1Guards(rootDir = ROOT_DIR) {
  const registeredKeys = loadRegisteredLocalStorageKeys(rootDir);
  const srcFiles = walkCodeFiles(path.join(rootDir, 'src'));
  const serverTs = path.join(rootDir, 'server.ts');
  const allFiles = fs.existsSync(serverTs) ? [serverTs, ...srcFiles] : srcFiles;

  const allViolations = [];
  for (const absPath of allFiles) {
    const relPath = path.relative(rootDir, absPath).split(path.sep).join('/');
    const content = fs.readFileSync(absPath, 'utf8');
    allViolations.push(
      ...scanSourceForPhase1Violations({
        content,
        relPath,
        registeredLocalStorageKeys: registeredKeys,
      })
    );
  }

  return {
    checkedFiles: allFiles.length,
    registeredKeysCount: registeredKeys.size,
    violations: allViolations,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runPhase1Guards(ROOT_DIR);
  if (result.violations.length > 0) {
    console.error('[phase1-guards] FAILED:');
    for (const v of result.violations) console.error(' -', v);
    process.exit(1);
  }
  console.log(
    `[phase1-guards] PASS (${result.checkedFiles} files scanned, ${result.registeredKeysCount} localStorage keys registered, 0 violations)`
  );
}
