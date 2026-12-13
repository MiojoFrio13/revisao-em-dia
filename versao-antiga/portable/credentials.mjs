import { randomBytes, scrypt, timingSafeEqual } from "node:crypto";
import { promisify } from "node:util";

export const loginPattern = /^[a-z0-9][a-z0-9._-]{2,39}$/;
export const newSecret = () => randomBytes(24).toString("base64url");
const derive = promisify(scrypt);

export function passwordHash(password, salt) {
  return derive(password, salt, 64, { N: 2 ** 17, r: 8, p: 1, maxmem: 160 * 1024 * 1024 });
}

export async function verifyPassword(password, account) {
  const computed = await passwordHash(password, account?.salt ?? "local-account-unavailable");
  return Boolean(account && timingSafeEqual(computed, Buffer.from(account.password_hash, "hex")));
}
