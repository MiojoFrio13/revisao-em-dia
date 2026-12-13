import { randomUUID } from "node:crypto";
import { loginPattern, newSecret, passwordHash } from "./credentials.mjs";
import { openDatabase, saveDatabaseCopy } from "./database.mjs";

process.umask(0o077);
const [action, argument] = process.argv.slice(2);
try {
  if (action === "backup" && argument) {
    const db = openDatabase();
    try { await saveDatabaseCopy(db, argument); }
    finally { db.close(); }
    console.log("Cópia SQLite criada.");
  } else {
    if (!["criar","redefinir"].includes(action) || !loginPattern.test(argument ?? "")) {
      throw new Error("Use npm run conta -- criar usuario, redefinir usuario ou backup caminho.sqlite.");
    }
    const db = openDatabase();
    try {
      const account = db.prepare("SELECT id FROM local_accounts WHERE login = ?").get(argument);
      if (action === "criar" && account) throw new Error("Já existe uma conta com este usuário.");
      if (action === "redefinir" && !account) throw new Error("Usuário não encontrado.");
      const password = newSecret();
      const salt = newSecret();
      const digest = (await passwordHash(password,salt)).toString("hex");
      if (action === "criar") {
        db.prepare("INSERT INTO local_accounts (id, login, salt, password_hash) VALUES (?, ?, ?, ?)")
          .run(randomUUID(),argument,salt,digest);
      } else {
        db.exec("BEGIN IMMEDIATE");
        try {
          db.prepare("UPDATE local_accounts SET salt = ?, password_hash = ? WHERE id = ?").run(salt,digest,account.id);
          db.prepare("DELETE FROM local_sessions WHERE account_id = ?").run(account.id);
          db.exec("COMMIT");
        } catch (error) {
          db.exec("ROLLBACK");
          throw error;
        }
      }
      console.log("Usuário: " + argument);
      console.log("Senha gerada: " + password);
      console.log("Guarde a senha. Ela só é exibida agora.");
    } finally { db.close(); }
  }
} catch (error) {
  console.error(error.message);
  process.exitCode = 1;
}
