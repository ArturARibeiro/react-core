import type {Token} from "./Token";

/** Read side of the container: what factories, boot hooks and components see. */
export interface ServiceResolver {
  resolve<T>(token: Token<T>): T;
  has(token: Token<unknown>): boolean;
}
