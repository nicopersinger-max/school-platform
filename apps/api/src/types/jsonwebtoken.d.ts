// `jsonwebtoken` ships no bundled types and `@types/jsonwebtoken` is not in
// the locked dependency set (package.json). This declares only the surface
// this app actually calls: sign/verify/decode with the specific option
// shapes used in src/plugins/jwt.ts and src/routes/auth/oauth.ts.
declare module 'jsonwebtoken' {
  import type { KeyObject } from 'node:crypto';

  export interface SignOptions {
    expiresIn?: string | number;
  }

  export interface VerifyOptions {
    algorithms?: string[];
    audience?: string | string[];
    issuer?: string | string[];
  }

  export interface JwtHeader {
    alg: string;
    kid?: string;
    [key: string]: unknown;
  }

  export interface Jwt {
    header: JwtHeader;
    payload: unknown;
    signature: string;
  }

  export function sign(
    payload: string | object | Buffer,
    secretOrPrivateKey: string | Buffer | KeyObject,
    options?: SignOptions
  ): string;

  export function verify(
    token: string,
    secretOrPublicKey: string | Buffer | KeyObject,
    options?: VerifyOptions
  ): unknown;

  export function decode(token: string, options: { complete: true }): Jwt | null;
  export function decode(token: string): unknown;

  interface JsonWebTokenModule {
    sign: typeof sign;
    verify: typeof verify;
    decode: typeof decode;
  }

  const jwt: JsonWebTokenModule;
  export default jwt;
}
