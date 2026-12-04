export function notImplemented(method: string): never {
  throw new Error(`NotImplemented: ${method}`);
}
