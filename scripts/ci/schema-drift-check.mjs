#!/usr/bin/env node
import fs from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT_DIR = process.cwd();

function walkCodeFiles(dir) {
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
      /\.(ts|tsx)$/.test(entry.name) &&
      !entry.name.endsWith('.test.ts') &&
      !entry.name.endsWith('.test.tsx')
    ) {
      results.push(fullPath);
    }
  }
  return results;
}

function extractSetStrings(fileContent, exportName) {
  const re = new RegExp(`export\\s+const\\s+${exportName}\\s*[^=]*=\\s*new\\s+Set\\(\\[([\\s\\S]*?)\\]\\)`, 'm');
  const m = fileContent.match(re);
  if (!m) return new Set();
  return new Set([...m[1].matchAll(/['"]([a-z0-9_]+)['"]/g)].map((x) => x[1]));
}

function extractObjectKeysAndValues(fileContent, exportName) {
  const re = new RegExp(`export\\s+const\\s+${exportName}\\b[\\s\\S]*?=\\s*\\{([\\s\\S]*?)\\};`, 'm');
  const m = fileContent.match(re);
  if (!m) return {};
  const obj = {};
  for (const line of m[1].split('\n')) {
    const kv = line.match(/^\s*([a-z0-9_]+)\s*:\s*['"]([a-z0-9_]+)['"]/);
    if (kv) obj[kv[1]] = kv[2];
  }
  return obj;
}

function extractArrayTableNames(fileContent, varName) {
  const re = new RegExp(`(?:export\\s+)?const\\s+${varName}\\b[\\s\\S]*?=\\s*\\{([\\s\\S]*?)\\n\\};`, 'm');
  const m = fileContent.match(re);
  if (!m) return new Set();
  return new Set([...m[1].matchAll(/['"]([a-z0-9_]+)['"]/g)].map((x) => x[1]));
}

function extractMapNumberKeys(fileContent, varName) {
  const re = new RegExp(`(?:export\\s+)?const\\s+${varName}\\b[\\s\\S]*?=\\s*\\{([\\s\\S]*?)\\n\\};`, 'm');
  const m = fileContent.match(re);
  if (!m) return new Set();
  const keys = new Set();
  for (const kv of m[1].matchAll(/^\s*([a-z0-9_]+)\s*:\s*\d+/gm)) {
    keys.add(kv[1]);
  }
  return keys;
}

export function runSchemaDriftCheck(rootDir = ROOT_DIR) {
  const migrationsDir = path.join(rootDir, 'supabase', 'migrations');
  if (!fs.existsSync(migrationsDir)) {
    throw new Error(`Missing migrations directory: ${migrationsDir}`);
  }

  const sqlFiles = fs
    .readdirSync(migrationsDir)
    .filter((f) => f.endsWith('.sql'))
    .sort();
  if (sqlFiles.length === 0) {
    throw new Error('No SQL migration files found under supabase/migrations/');
  }

  const combinedSql = sqlFiles
    .map((f) => fs.readFileSync(path.join(migrationsDir, f), 'utf8'))
    .join('\n');

  // Parse all SQL CREATE TABLEs and dropped tables
  const sqlTables = new Set();
  for (const m of combinedSql.matchAll(/CREATE\s+TABLE\s+(?:IF\s+NOT\s+EXISTS\s+)?(?:public\.)?([a-z0-9_]+)\b/gi)) {
    sqlTables.add(m[1].toLowerCase());
  }
  const droppedTables = new Set();
  for (const m of combinedSql.matchAll(/DROP\s+TABLE\s+(?:IF\s+EXISTS\s+)?(?:public\.)?([a-z0-9_]+)\b/gi)) {
    droppedTables.add(m[1].toLowerCase());
  }
  const activeSqlTables = new Set([...sqlTables].filter((t) => !droppedTables.has(t)));

  // Parse all SQL RPC/function names
  const sqlFunctions = new Set();
  for (const m of combinedSql.matchAll(/CREATE\s+(?:OR\s+REPLACE\s+)?FUNCTION\s+(?:public\.)?([a-z0-9_]+)\s*\(/gi)) {
    sqlFunctions.add(m[1].toLowerCase());
  }

  // Parse registries & offline queue
  const featureFlagsTxt = fs.readFileSync(path.join(rootDir, 'src', 'config', 'featureFlags.ts'), 'utf8');
  const phase2_5Tables = extractSetStrings(featureFlagsTxt, 'PHASE2_5_TABLES');
  const tasksWebsitesTables = extractSetStrings(featureFlagsTxt, 'TASKS_AND_WEBSITES_TABLES');
  const rewardsTables = extractSetStrings(featureFlagsTxt, 'REWARDS_TABLES');
  const phase2_5Rpcs = extractSetStrings(featureFlagsTxt, 'PHASE2_5_RPCS');
  const rewardsRpcs = extractSetStrings(featureFlagsTxt, 'REWARDS_RPCS');

  const registryTxt = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'supabase', 'schemaRegistry.ts'), 'utf8');
  const legacyAliases = extractObjectKeysAndValues(registryTxt, 'LEGACY_QUEUE_TABLE_ALIASES');
  const documentedReserved = new Set([...registryTxt.matchAll(/table:\s*['"]([a-z0-9_]+)['"]/g)].map((m) => m[1]));

  const offlineQueueTxt = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'supabase', 'offlineQueue.ts'), 'utf8');
  const replayTables = extractMapNumberKeys(offlineQueueTxt, 'TABLE_REPLAY_PRIORITY');

  const syncCoordTxt = fs.readFileSync(path.join(rootDir, 'src', 'lib', 'supabase', 'syncCoordinator.ts'), 'utf8');
  const categoryMapTables = extractArrayTableNames(syncCoordTxt, 'CATEGORY_TABLE_MAP');

  // Scan code .from(), mutateOrQueue*, fetchListSafe, .rpc(), rpcOrQueue(), invokeRpcOrQueue()
  const codeFiles = [
    path.join(rootDir, 'server.ts'),
    ...walkCodeFiles(path.join(rootDir, 'src', 'server')),
    ...walkCodeFiles(path.join(rootDir, 'src', 'lib', 'supabase')),
  ].filter((f) => fs.existsSync(f));

  const codeTables = new Set();
  const codeRpcs = new Set();
  for (const file of codeFiles) {
    const txt = fs.readFileSync(file, 'utf8');
    for (const m of txt.matchAll(/\.from\(\s*['"]([a-z0-9_]+)['"]\s*\)/g)) {
      codeTables.add(m[1]);
    }
    for (const m of txt.matchAll(/(?:mutateOrQueueUpsert|mutateOrQueueInsert|mutateOrQueueDelete|fetchListSafe|enqueueMutation)\(\s*['"]([a-z0-9_]+)['"]/g)) {
      codeTables.add(m[1]);
    }
    for (const m of txt.matchAll(/(?:rpc|rpcOrQueue|invokeRpcOrQueue)(?:<[^>]+>)?\(\s*['"]([a-z0-9_]+)['"]/g)) {
      codeRpcs.add(m[1]);
    }
  }

  const errors = [];

  // 1. Every table queried in code must exist in active SQL tables
  for (const t of [...codeTables].sort()) {
    if (!activeSqlTables.has(t)) {
      errors.push(`Code-referenced table "${t}" is missing from active SQL migrations`);
    }
  }

  // 2. Every RPC called in code must exist in SQL functions
  for (const r of [...codeRpcs].sort()) {
    if (!sqlFunctions.has(r)) {
      errors.push(`Code-invoked RPC "${r}" is missing from SQL migrations`);
    }
  }

  // 3. Every registry table/RPC must resolve to active SQL (or documented alias)
  for (const t of [...phase2_5Tables, ...tasksWebsitesTables, ...rewardsTables, ...documentedReserved, ...categoryMapTables]) {
    if (!activeSqlTables.has(t) && !legacyAliases[t]) {
      errors.push(`Registry table "${t}" does not exist in active SQL migrations`);
    }
  }
  for (const t of replayTables) {
    if (!activeSqlTables.has(t) && !legacyAliases[t]) {
      errors.push(`Offline replay table "${t}" is missing from active SQL migrations and LEGACY_QUEUE_TABLE_ALIASES`);
    }
  }
  for (const r of [...phase2_5Rpcs, ...rewardsRpcs]) {
    if (!sqlFunctions.has(r)) {
      errors.push(`Quarantine/Rewards registry RPC "${r}" is missing from SQL migrations`);
    }
  }

  // 4. Every active SQL table must have RLS enabled
  for (const t of [...activeSqlTables].sort()) {
    const rlsEnabledRe = new RegExp(`ALTER\\s+TABLE\\s+(?:IF\\s+EXISTS\\s+)?(?:public\\.)?${t}\\s+ENABLE\\s+ROW\\s+LEVEL\\s+SECURITY`, 'i');
    if (!rlsEnabledRe.test(combinedSql)) {
      errors.push(`SQL table "${t}" does not have ENABLE ROW LEVEL SECURITY`);
    }
  }

  return {
    sqlFilesCount: sqlFiles.length,
    activeSqlTablesCount: activeSqlTables.size,
    sqlFunctionsCount: sqlFunctions.size,
    codeTablesCount: codeTables.size,
    codeRpcsCount: codeRpcs.size,
    errors,
  };
}

if (import.meta.url === pathToFileURL(process.argv[1]).href) {
  const result = runSchemaDriftCheck(ROOT_DIR);
  if (result.errors.length > 0) {
    console.error('[schema-drift-check] DRIFT DETECTED:');
    for (const err of result.errors) console.error(' -', err);
    process.exit(1);
  }
  console.log(
    `[schema-drift-check] PASS (${result.activeSqlTablesCount} SQL tables with RLS, ${result.sqlFunctionsCount} SQL functions, ${result.codeTablesCount} queried tables, ${result.codeRpcsCount} called RPCs — 0 drift)`
  );
}
