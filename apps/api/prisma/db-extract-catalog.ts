import 'dotenv/config';
import { applyDatabaseProfile } from '../src/database-profile';
import { execFileSync } from 'node:child_process';
import { mkdtempSync, renameSync, rmSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { Prisma } from '@prisma/client';
import { Client } from 'pg';

const catalogTables = ['Category','Product','Inventory','ProductUnit','Combo','ComboItem','Promotion'] as const;
const models = Prisma.dmmf.datamodel.models;
const output = resolve('prisma/catalog-baseline.generated');
const quoteIdent = (s: string) => '"' + s.replaceAll('"','""') + '"';
const tableName = (name: string) => 'public.' + quoteIdent(name);
const jsonLiteral = (value: unknown) => "'" + JSON.stringify(value).replaceAll("'", "''") + "'";

async function main() {
  applyDatabaseProfile();
  const source = process.env.DATABASE_URL;
  if (!source) throw new Error('Use the catalog API DATABASE_URL on its host.');
  if (existsSync(output)) throw new Error('Archive the existing catalog-baseline.generated directory before exporting again.');
  const url = new URL(source);
  if (!['postgres:', 'postgresql:'].includes(url.protocol)
    || (url.searchParams.has('schema') && url.searchParams.get('schema')!=='public')
    || ['host','port','dbname','options'].some(k=>url.searchParams.has(k)))
    throw new Error('Expected the API PostgreSQL URL with public schema.');
  // Match the API connection. Only libpq/pg dump TLS settings are passed on (not Prisma-specific URL options).
  const pgNames:Record<string,string> = {sslmode:'PGSSLMODE',sslcert:'PGSSLCERT',sslkey:'PGSSLKEY',sslrootcert:'PGSSLROOTCERT'};
  const db = new Client({connectionString: source});
  await db.connect();
  const temp = mkdtempSync(resolve('prisma/.catalog-export-'));
  try {
    await db.query("BEGIN ISOLATION LEVEL REPEATABLE READ READ ONLY; SET LOCAL statement_timeout='60s'; SET LOCAL TIME ZONE 'UTC'");
    const {rows:[{snapshot}]}=await db.query('SELECT pg_export_snapshot() AS snapshot');
    const shellEnv = {...process.env, PGHOST:url.hostname.replace(/^\[|\]$/g,''), PGPORT:url.port||'5432',
      PGUSER:decodeURIComponent(url.username), PGPASSWORD:decodeURIComponent(url.password),
      PGDATABASE:decodeURIComponent(url.pathname.slice(1)), PGCLIENTENCODING:'UTF8', PGCONNECT_TIMEOUT:'10', PGOPTIONS:'-c default_transaction_read_only=on'};
    for (const [key,envName] of Object.entries(pgNames)) {
      const value=url.searchParams.get(key);
      if(value) Object.assign(shellEnv,{[envName]:value});
    }
    let ddl:string;
    try {
      ddl=execFileSync(process.env.PG_DUMP_PATH||'pg_dump', [
        '--schema-only','--strict-names','--no-owner','--no-acl','--no-comments','--no-security-labels','--no-tablespaces','--no-subscriptions','--no-publications',
        '--snapshot='+snapshot, ...models.map(model => '--table='+tableName(model.name)),
      ], {env:shellEnv,encoding:'utf8',timeout:90000,maxBuffer:16*1024*1024,stdio:['ignore','pipe','pipe']});
    } catch {
      throw new Error('Could not export schema. Check pg_dump/PG_DUMP_PATH, matching PostgreSQL version, and API database access.');
    }
    // Strip psql-only wrappers (newer pg_dump) and leave fully qualified DDL intact.
    ddl=ddl.replace(/^\\(?:un)?restrict\s+[^\n]+\n/gm,'');
    if (/^\\/m.test(ddl) || !ddl.includes('CREATE TABLE public."Product"')) throw new Error('Unexpected pg_dump output; export not saved.');
    const dml = ["-- Metadata and stock only, captured from the API DB in one read-only snapshot.",
      "-- No customers, staff, orders, passwords, tokens, stock ledgers or images are exported.",
      "SET LOCAL search_path TO public; SET LOCAL standard_conforming_strings TO on;"];
    const counts:Record<string,number>={};
    for (const name of catalogTables) {
      const model=models.find(m=>m.name===name)!;
      const fields=model.fields.filter(f=>f.kind==='scalar').map(f=>f.name);
      const cols=fields.map(quoteIdent).join(', ');
      const id=name==='Inventory'?'productId':'id';
      const {rows}=await db.query(`SELECT row_to_json(r) AS row FROM
        (SELECT ${cols} FROM ${tableName(name)} ORDER BY ${quoteIdent(id)}) r`);
      counts[name]=rows.length;
      // Orders are intentionally absent in the clone; their reservations and consumed combo quota cannot carry over.
      const records=rows.map(({row}) => name==='Inventory' ? {...row,reservedQuantity:0} :
        name==='Combo' ? {...row,quantitySold:0} : row);
      for (let i=0;i<records.length;i+=500) {
        dml.push(`INSERT INTO ${tableName(name)} (${cols}) SELECT ${cols}
          FROM json_populate_recordset(NULL::${tableName(name)}, ${jsonLiteral(records.slice(i,i+500))}::json);`);
      }
    }
    await db.query('COMMIT');
    writeFileSync(resolve(temp,'ddl.sql'),ddl,{mode:0o600});
    writeFileSync(resolve(temp,'dml-catalog.sql'),dml.join('\n')+'\n',{mode:0o600});
    renameSync(temp,output);
    console.log('Read-only catalog baseline exported to prisma/catalog-baseline.generated:',counts);
  } finally {
    await db.end();
    rmSync(temp,{recursive:true,force:true});
  }
}
main().catch(error=>{ console.error(error.message); process.exitCode=1; });
