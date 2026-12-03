import { readFileSync, mkdirSync, openSync, closeSync, unlinkSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { DatabaseSync, backup } from "node:sqlite";

export function openDatabase() {
  const path = resolve(process.env.REVISAO_DB ?? "data/revisao.sqlite");
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const db = new DatabaseSync(path, { timeout: 5000 });
  db.exec("PRAGMA foreign_keys = ON; PRAGMA journal_mode = WAL;");
  const schema = readFileSync(new URL("../original/drizzle/0000_study_state.sql", import.meta.url), "utf8");
  db.exec(schema.replace("CREATE TABLE study_state", "CREATE TABLE IF NOT EXISTS study_state"));
  db.exec(readFileSync(new URL("./auth.sql", import.meta.url), "utf8"));
  return db;
}

export async function saveDatabaseCopy(db, target) {
  const path = resolve(target);
  closeSync(openSync(path, "wx", 0o600));
  try {
    await backup(db, path);
  } catch (error) {
    unlinkSync(path);
    throw error;
  }
}

export function workerDatabase(db) {
  return {
    prepare(query) {
      return {
        bind(...values) {
          const statement = db.prepare(query);
          return {
            async first() { return statement.get(...values) ?? null; },
            async run() { return { meta: statement.run(...values) }; }
          };
        }
      };
    }
  };
}
