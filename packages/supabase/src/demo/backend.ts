/**
 * The public demo's stand-in for Supabase (DEMO_MODE=true).
 *
 * It answers the same HTTP requests that supabase-js makes, from sample data
 * that ships with the website. There is no database, so there is nothing to
 * pause, pay for or break into, and every change is refused.
 *
 * It covers the parts of the PostgREST, Auth and Storage APIs that the app
 * uses. Anything else gets an error that names what is missing.
 */
import data from './data.json';

type Row = Record<string, unknown>;
type Test = (row: Row) => boolean;

const TABLES = data.tables as unknown as Record<string, Row[]>;
const FILES = data.files as Record<string, { type: string; base64: string }>;

export const DEMO_EMAIL = data.authUser.email;

/** Foreign keys that the app's nested selects follow: table → column → parent table. */
const PARENTS: Record<string, Record<string, string>> = {
  case_studies: { profile_id: 'profiles', voice_note_id: 'voice_notes', created_by_user_id: 'users' },
  case_study_items: {
    case_study_id: 'case_studies',
    document_id: 'documents',
    imaging_study_id: 'imaging_studies',
    medication_id: 'medications',
  },
  chat_messages: { conversation_id: 'conversations' },
  diagnoses: { document_id: 'documents', profile_id: 'profiles' },
  documents: { profile_id: 'profiles' },
  lab_results: { document_id: 'documents', profile_id: 'profiles' },
  medications: { source_document_id: 'documents', prescription_document_id: 'documents', profile_id: 'profiles' },
  profiles: { user_id: 'users' },
  shares: { case_study_id: 'case_studies' },
  vital_signs: { document_id: 'documents', profile_id: 'profiles' },
};

class DemoError extends Error {
  constructor(
    readonly status: number,
    message: string,
    readonly code = 'DEMO',
  ) {
    super(message);
  }
}

const json = (body: unknown, status = 200, headers: Record<string, string> = {}) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json', ...headers } });

// ── Filters ────────────────────────────────────────────────────────────

/** Split on commas that are not inside brackets or quotes. */
function splitList(text: string): string[] {
  const parts: string[] = [];
  let depth = 0;
  let quoted = false;
  let current = '';
  for (const char of text) {
    if (char === '"') quoted = !quoted;
    else if (!quoted && char === '(') depth++;
    else if (!quoted && char === ')') depth--;
    if (char === ',' && depth === 0 && !quoted) {
      parts.push(current);
      current = '';
    } else {
      current += char;
    }
  }
  if (current) parts.push(current);
  return parts.map((part) => part.trim());
}

const unquote = (text: string) => text.replace(/^"(.*)"$/s, '$1');

/** Order two values: numbers as numbers, timestamps as moments, the rest as text. */
function compare(a: unknown, b: unknown): number {
  if (typeof a === 'number') return a - Number(b);
  const [left, right] = [String(a), String(b)];
  if (left.includes('T') && right.includes('T')) {
    const difference = Date.parse(left) - Date.parse(right);
    if (!Number.isNaN(difference)) return difference;
  }
  return left < right ? -1 : left > right ? 1 : 0;
}

function parseTest(column: string, expression: string): Test {
  const dot = expression.indexOf('.');
  const operator = expression.slice(0, dot);
  const value = expression.slice(dot + 1);

  if (operator === 'not') {
    const inner = parseTest(column, value);
    return (row) => !inner(row);
  }

  const has = (row: Row) => row[column] !== null && row[column] !== undefined;
  const text = unquote(value);
  switch (operator) {
    case 'eq':
      return (row) => has(row) && String(row[column]) === text;
    case 'neq':
      return (row) => has(row) && String(row[column]) !== text;
    case 'is':
      return (row) => (text === 'null' ? !has(row) : String(row[column]) === text);
    case 'in': {
      const options = new Set(splitList(value.slice(1, -1)).map(unquote));
      return (row) => has(row) && options.has(String(row[column]));
    }
    case 'gt':
      return (row) => has(row) && compare(row[column], text) > 0;
    case 'gte':
      return (row) => has(row) && compare(row[column], text) >= 0;
    case 'lt':
      return (row) => has(row) && compare(row[column], text) < 0;
    case 'lte':
      return (row) => has(row) && compare(row[column], text) <= 0;
    case 'ilike': {
      const pattern = text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&').replace(/\\\*|%/g, '.*').replace(/_/g, '.');
      const matcher = new RegExp(`^${pattern}$`, 'is');
      return (row) => has(row) && matcher.test(String(row[column]));
    }
    case 'wfts': {
      const words = text.toLowerCase().split(/\s+/).filter(Boolean);
      return (row) => has(row) && words.every((word) => String(row[column]).toLowerCase().includes(word));
    }
    default:
      throw new DemoError(400, `The demo does not support the "${operator}" filter`);
  }
}

/** or=(a.eq.1,b.is.null) */
function parseGroup(kind: 'or' | 'and', expression: string): Test {
  const tests = splitList(expression.replace(/^\(|\)$/g, '')).map((part) => {
    const nested = part.match(/^(or|and)(\(.*\))$/s);
    if (nested) return parseGroup(nested[1] as 'or' | 'and', nested[2]!);
    const dot = part.indexOf('.');
    return parseTest(part.slice(0, dot), part.slice(dot + 1));
  });
  return (row) => (kind === 'or' ? tests.some((test) => test(row)) : tests.every((test) => test(row)));
}

// ── Nested selects ─────────────────────────────────────────────────────

/** Builds one result row, or null when an !inner relation has no match. */
function project(table: string, row: Row, select: string): Row | null {
  const result: Row = {};

  for (const item of splitList(select)) {
    const relation = item.match(/^(?:(\w+):)?(\w+)((?:!\w+)*)\((.*)\)$/s);
    if (!relation) {
      if (item === '*') Object.assign(result, row);
      else {
        const [alias, column = alias] = item.split(':') as [string, string?];
        result[alias] = row[column!] ?? null;
      }
      continue;
    }

    const [, alias, target, hintText, inner] = relation as unknown as [string, string | undefined, string, string, string];
    const hints = hintText.split('!').filter(Boolean);
    const isInner = hints.includes('inner');
    const foreignKey = hints.find((hint) => hint !== 'inner');
    const name = alias ?? target;

    // The row points at one parent…
    const column = Object.keys(PARENTS[table] ?? {}).find(
      (key) => PARENTS[table]![key] === target && (!foreignKey || foreignKey === `${table}_${key}_fkey`),
    );
    if (column) {
      const parent = TABLES[target]?.find((candidate) => candidate.id === row[column]);
      const value = parent ? project(target, parent, inner) : null;
      if (!value && isInner) return null;
      result[name] = value;
      continue;
    }

    // …or many children point at the row.
    const childColumn = Object.keys(PARENTS[target] ?? {}).find((key) => PARENTS[target]![key] === table);
    if (!childColumn) throw new DemoError(400, `The demo does not know how ${table} relates to ${target}`);
    const children = (TABLES[target] ?? []).filter((child) => child[childColumn] === row.id);
    if (isInner && children.length === 0) return null;
    result[name] =
      inner === 'count' ? [{ count: children.length }] : children.map((child) => project(target, child, inner));
  }

  return result;
}

// ── REST ───────────────────────────────────────────────────────────────

const NOT_FILTERS = new Set(['select', 'order', 'limit', 'offset', 'columns', 'on_conflict']);

function sortRows(rows: Row[], order: string): Row[] {
  const rules = order.split(',').map((rule) => {
    const [column, ...flags] = rule.split('.') as [string, ...string[]];
    const descending = flags.includes('desc');
    // Like PostgreSQL: empty values come last going up, and first going down.
    const nullsFirst = flags.includes('nullsfirst') || (descending && !flags.includes('nullslast'));
    return { column, descending, nullsFirst };
  });
  return [...rows].sort((a, b) => {
    for (const { column, descending, nullsFirst } of rules) {
      const [left, right] = [a[column] ?? null, b[column] ?? null];
      if (left === null && right === null) continue;
      if (left === null) return nullsFirst ? -1 : 1;
      if (right === null) return nullsFirst ? 1 : -1;
      const difference = compare(left, right);
      if (difference !== 0) return descending ? -difference : difference;
    }
    return 0;
  });
}

/** Database functions that only read. */
const FUNCTIONS: Record<string, unknown> = {
  check_profile_limit: true,
  check_storage_limit: true,
};

function rest(request: Request, url: URL, path: string): Response {
  const call = path.match(/^rpc\/(\w+)$/);
  if (call && call[1]! in FUNCTIONS) return json(FUNCTIONS[call[1]!]);
  if (request.method !== 'GET' && request.method !== 'HEAD') {
    throw new DemoError(403, 'This demo is read-only', '42501');
  }

  const tests: Test[] = [];
  for (const [key, value] of url.searchParams) {
    if (NOT_FILTERS.has(key)) continue;
    tests.push(key === 'or' || key === 'and' ? parseGroup(key, value) : parseTest(key, value));
  }

  const select = url.searchParams.get('select') ?? '*';
  const order = url.searchParams.get('order');
  let rows = (TABLES[path] ?? []).filter((row) => tests.every((test) => test(row)));
  if (order) rows = sortRows(rows, order);
  let results = rows.map((row) => project(path, row, select)).filter((row) => row !== null);

  const total = results.length;
  const offset = Number(url.searchParams.get('offset') ?? 0);
  const limit = url.searchParams.get('limit');
  results = results.slice(offset, limit === null ? undefined : offset + Number(limit));

  const range = results.length ? `${offset}-${offset + results.length - 1}` : '*';
  const counted = request.headers.get('prefer')?.includes('count=exact');
  const headers = { 'Content-Range': `${range}/${counted ? total : '*'}` };

  if (request.method === 'HEAD') return new Response(null, { status: 200, headers });
  if (request.headers.get('accept')?.includes('vnd.pgrst.object')) {
    if (results.length !== 1) {
      return json(
        { code: 'PGRST116', details: `The result contains ${results.length} rows`, hint: null, message: 'Cannot coerce the result to a single JSON object' },
        406,
      );
    }
    return json(results[0], 200, headers);
  }
  return json(results, 200, headers);
}

// ── Auth ───────────────────────────────────────────────────────────────

const base64url = (value: object) =>
  btoa(JSON.stringify(value)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');

const SESSION_SECONDS = 60 * 60 * 24 * 365;

/** Not a secret and not signed: it only opens the sample data, which is public. */
function createSession() {
  const expiresAt = Math.floor(Date.now() / 1000) + SESSION_SECONDS;
  const { id, aud, role, email } = data.authUser;
  const claims = { sub: id, aud, role, email, exp: expiresAt, session_id: 'demo' };
  return {
    access_token: `${base64url({ alg: 'none', typ: 'JWT' })}.${base64url(claims)}.demo`,
    refresh_token: 'demo',
    token_type: 'bearer',
    expires_in: SESSION_SECONDS,
    expires_at: expiresAt,
    user: data.authUser,
  };
}

async function auth(request: Request, path: string): Promise<Response> {
  if (path === 'user' && request.method === 'GET') {
    const signedIn = request.headers.get('authorization')?.endsWith('.demo');
    return signedIn ? json(data.authUser) : json({ code: 401, error_code: 'no_authorization', msg: 'Not signed in' }, 401);
  }
  if (path === 'token') {
    const body = (await request.json().catch(() => ({}))) as { email?: string; refresh_token?: string };
    if (body.email === DEMO_EMAIL || body.refresh_token === 'demo') return json(createSession());
    return json({ code: 400, error_code: 'invalid_credentials', msg: 'Invalid login credentials' }, 400);
  }
  if (path === 'logout') return new Response(null, { status: 204 });
  throw new DemoError(403, 'This demo is read-only');
}

// ── Storage ────────────────────────────────────────────────────────────

async function storage(request: Request, path: string): Promise<Response> {
  const [, signed, name] = path.match(/^object\/(?:(sign)\/|authenticated\/|public\/)?(.+)$/) ?? [];

  if (request.method === 'POST' && signed && name) {
    if (FILES[name]) return json({ signedURL: `/object/sign/${name}?token=demo` });
    // Several files of one bucket in one call.
    const { paths = [] } = (await request.json().catch(() => ({}))) as { paths?: string[] };
    return json(
      paths.map((file) => {
        const known = FILES[`${name}/${file}`];
        return { path: file, error: known ? null : 'Not found', signedURL: known ? `/object/sign/${name}/${file}?token=demo` : null };
      }),
    );
  }

  if (request.method === 'GET' && name) {
    const file = FILES[decodeURIComponent(name)];
    if (!file) return json({ statusCode: '404', error: 'not_found', message: 'Object not found' }, 404);
    const bytes = Uint8Array.from(atob(file.base64), (char) => char.charCodeAt(0));
    return new Response(bytes, { headers: { 'Content-Type': file.type, 'Cache-Control': 'public, max-age=3600' } });
  }

  throw new DemoError(403, 'This demo is read-only');
}

// ── Entry point ────────────────────────────────────────────────────────

/** Use as supabase-js's `fetch`, or to answer a request to /demo-api. */
export async function demoFetch(input: RequestInfo | URL, init?: RequestInit): Promise<Response> {
  const request = new Request(input, init);
  const url = new URL(request.url);
  const [, service, path] = url.pathname.match(/\/(auth|rest|storage)\/v1\/(.*)$/) ?? [];
  try {
    if (service === 'rest') return rest(request, url, path!);
    if (service === 'auth') return await auth(request, path!);
    if (service === 'storage') return await storage(request, path!);
    throw new DemoError(404, `The demo does not have ${url.pathname}`);
  } catch (error) {
    if (!(error instanceof DemoError)) throw error;
    return json({ message: error.message, msg: error.message, code: error.code, details: null, hint: null }, error.status);
  }
}
