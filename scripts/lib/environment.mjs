/** Require explicit credentials before a development command can contact a service. */
export function requireEnv(name) {
  const value = process.env[name];
  if (!value?.trim()) throw new Error(`${name} is required`);
  return value;
}
